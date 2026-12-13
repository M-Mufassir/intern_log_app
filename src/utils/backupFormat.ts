// Pure TypeScript backup archive builder & parser (no React Native imports) so it is unit-tested in tests/run.ts.
// Supports v2 ZIP backups (manifest JSON + proof photos + optional scanned signature)
// as well as restoring legacy v1 JSON-only backups.

import JSZip from 'jszip';
import type { DayType, Profile, WeekMeta } from '../types';
import { isValidISO } from './dates';

export const BACKUP_VERSION = 2;

export interface BackupImageEntry {
  /** Path inside the ZIP archive, e.g. "proofs/proof-123.jpg" */
  archivePath: string;
  caption: string;
  position: number;
}

export interface BackupLogEntry {
  date: string;
  dayType: DayType;
  qWork: string;
  qProblems: string;
  qLearned: string;
  finalText: string;
  createdAt: string;
  updatedAt: string;
  images: BackupImageEntry[];
}

export interface BackupManifest {
  version: number;
  app: 'intern-diary';
  exportedAt: string;
  profile: (Omit<Profile, 'signatureUri'> & { signatureArchivePath?: string }) | null;
  logs: BackupLogEntry[];
  weekMeta: WeekMeta[];
  prefs: Record<string, string>;
}

export interface ParsedBackup {
  format: 'zip-v2' | 'json-v1';
  exportedAt: string;
  profile: (Omit<Profile, 'signatureUri'> & { signatureArchivePath?: string }) | null;
  logs: BackupLogEntry[];
  weekMeta: WeekMeta[];
  prefs: Record<string, string>;
  /** Binary media entries keyed by archivePath -> base64 content */
  mediaBase64: Record<string, string>;
  photoCount: number;
  hasSignature: boolean;
}

const VALID_DAY_TYPES = new Set<string>(['work', 'holiday', 'leave', 'sick', 'exam', 'other']);

function normalizeDayType(v: unknown): DayType {
  return typeof v === 'string' && VALID_DAY_TYPES.has(v) ? (v as DayType) : 'work';
}

/** Builds a v2 ZIP backup returning its base64 bytes. */
export async function buildBackupZipBase64(
  manifest: BackupManifest,
  mediaBase64: Record<string, string>,
): Promise<string> {
  const zip = new JSZip();
  zip.file('backup.json', JSON.stringify(manifest, null, 2));
  for (const [archivePath, b64] of Object.entries(mediaBase64)) {
    if (b64) zip.file(archivePath, b64, { base64: true });
  }
  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/** Validates and normalizes a raw parsed JSON object (either v2 backup.json or legacy v1 JSON export). */
export function parseBackupManifest(raw: any, mediaBase64: Record<string, string> = {}, format: 'zip-v2' | 'json-v1' = 'json-v1'): ParsedBackup {
  if (!raw || typeof raw !== 'object') {
    throw new Error('This file is not a valid Intern Diary backup.');
  }
  if (!Array.isArray(raw.logs) && !raw.profile) {
    throw new Error('Backup file is missing profile and log data.');
  }

  let profile: ParsedBackup['profile'] = null;
  if (raw.profile && typeof raw.profile === 'object') {
    const p = raw.profile;
    if (typeof p.name !== 'string' || typeof p.studentId !== 'string' || !isValidISO(String(p.startDate ?? ''))) {
      throw new Error('Backup contains an invalid profile or start date.');
    }
    const months = Number(p.durationMonths);
    profile = {
      name: p.name.trim(),
      studentId: p.studentId.trim(),
      internshipTitle: String(p.internshipTitle ?? '').trim(),
      specialisation: String(p.specialisation ?? '').trim(),
      supervisorName: String(p.supervisorName ?? '').trim(),
      startDate: p.startDate,
      durationMonths: Number.isFinite(months) && months >= 1 && months <= 36 ? Math.round(months) : 6,
      useSignature: Boolean(p.useSignature),
      signatureArchivePath: typeof p.signatureArchivePath === 'string' ? p.signatureArchivePath : undefined,
    };
  }

  const now = new Date().toISOString();
  const seenDates = new Set<string>();
  const logs: BackupLogEntry[] = [];
  if (Array.isArray(raw.logs)) {
    for (const item of raw.logs) {
      if (!item || typeof item !== 'object' || !isValidISO(String(item.date ?? ''))) continue;
      if (seenDates.has(item.date)) continue;
      seenDates.add(item.date);
      const imgs: BackupImageEntry[] = Array.isArray(item.images)
        ? item.images
            .filter((im: any) => im && typeof im.archivePath === 'string' && mediaBase64[im.archivePath])
            .map((im: any, idx: number) => ({
              archivePath: im.archivePath,
              caption: String(im.caption ?? ''),
              position: typeof im.position === 'number' ? im.position : idx,
            }))
        : [];
      logs.push({
        date: item.date,
        dayType: normalizeDayType(item.dayType),
        qWork: String(item.qWork ?? ''),
        qProblems: String(item.qProblems ?? ''),
        qLearned: String(item.qLearned ?? ''),
        finalText: String(item.finalText ?? ''),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
        images: imgs,
      });
    }
  }

  const weekMeta: WeekMeta[] = Array.isArray(raw.weekMeta)
    ? raw.weekMeta
        .filter((w: any) => w && typeof w.weekNumber === 'number' && w.weekNumber >= 1)
        .map((w: any) => ({
          weekNumber: Math.round(w.weekNumber),
          supervisorComments: String(w.supervisorComments ?? ''),
          exportedAt: typeof w.exportedAt === 'string' ? w.exportedAt : null,
          aiSummary: String(w.aiSummary ?? ''),
          summaryHash: String(w.summaryHash ?? ''),
          signatureDate: String(w.signatureDate ?? ''),
        }))
    : [];

  const prefs: Record<string, string> = {};
  if (raw.prefs && typeof raw.prefs === 'object') {
    for (const [k, v] of Object.entries(raw.prefs)) {
      if (typeof k === 'string' && typeof v === 'string') prefs[k] = v;
    }
  }

  const photoCount = logs.reduce((sum, l) => sum + l.images.length, 0);
  const hasSignature = Boolean(profile?.signatureArchivePath && mediaBase64[profile.signatureArchivePath]);

  return {
    format,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : now,
    profile,
    logs,
    weekMeta,
    prefs,
    mediaBase64,
    photoCount,
    hasSignature,
  };
}

/** Parses a v2 ZIP backup from its base64 bytes. */
export async function parseBackupZipBase64(zipBase64: string): Promise<ParsedBackup> {
  const zip = await JSZip.loadAsync(zipBase64, { base64: true });
  const manifestFile = zip.file('backup.json');
  if (!manifestFile) {
    throw new Error('ZIP file does not contain backup.json. Select an Intern Diary backup ZIP.');
  }
  const manifestText = await manifestFile.async('string');
  let raw: any;
  try {
    raw = JSON.parse(manifestText);
  } catch {
    throw new Error('backup.json inside the ZIP is corrupted.');
  }

  const mediaBase64: Record<string, string> = {};
  const entries = Object.values(zip.files);
  for (const file of entries) {
    if (file.dir) continue;
    if (file.name.startsWith('proofs/') || file.name.startsWith('signature/')) {
      // Guard against zip-slip paths
      if (file.name.includes('..')) continue;
      mediaBase64[file.name] = await file.async('base64');
    }
  }

  return parseBackupManifest(raw, mediaBase64, 'zip-v2');
}
