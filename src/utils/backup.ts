import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  getAllPrefs,
  getProfile,
  listAllLogsWithImages,
  listAllWeekMeta,
  replaceAllDataFromRestore,
  type RestorePayload,
} from '../db/repo';
import { saveFileToFolder, shareZip } from '../pdf/report';
import { todayISO } from './dates';
import { deleteImageFile, proofsDir, signaturesDir } from './images';
import {
  BACKUP_VERSION,
  buildBackupZipBase64,
  parseBackupManifest,
  parseBackupZipBase64,
  type BackupImageEntry,
  type BackupManifest,
  type ParsedBackup,
} from './backupFormat';

export interface BackupExportResult {
  uri: string;
  fileName: string;
  logCount: number;
  photoCount: number;
}

async function ensureDir(dir: string) {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
}

function safeExt(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return '.png';
  return '.jpg';
}

/** Creates a complete ZIP backup containing SQLite diary data + all proof photos + optional signature. */
export async function createFullBackupZip(): Promise<BackupExportResult> {
  const [profile, logs, weekMeta, prefs] = await Promise.all([
    getProfile(),
    listAllLogsWithImages(),
    listAllWeekMeta(),
    getAllPrefs(),
  ]);

  const mediaBase64: Record<string, string> = {};
  let photoCounter = 0;

  let profileOut: BackupManifest['profile'] = null;
  if (profile) {
    let signatureArchivePath: string | undefined;
    if (profile.signatureUri) {
      try {
        const b64 = await FileSystem.readAsStringAsync(profile.signatureUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        signatureArchivePath = `signature/supervisor-signature${safeExt(profile.signatureUri)}`;
        mediaBase64[signatureArchivePath] = b64;
      } catch {
        /* signature file missing on disk - skip cleanly */
      }
    }
    const { signatureUri: _omit, ...rest } = profile;
    profileOut = { ...rest, signatureArchivePath };
  }

  const logsOut = [];
  for (const log of logs) {
    const imgsOut: BackupImageEntry[] = [];
    for (let i = 0; i < log.images.length; i++) {
      const img = log.images[i];
      try {
        const b64 = await FileSystem.readAsStringAsync(img.uri, { encoding: FileSystem.EncodingType.Base64 });
        photoCounter++;
        const archivePath = `proofs/${log.date}_${String(i + 1).padStart(2, '0')}_${photoCounter}${safeExt(img.uri)}`;
        mediaBase64[archivePath] = b64;
        imgsOut.push({ archivePath, caption: img.caption ?? '', position: img.position ?? i });
      } catch {
        /* photo file missing on disk - skip cleanly so backup still succeeds */
      }
    }
    logsOut.push({
      date: log.date,
      dayType: log.dayType,
      qWork: log.qWork,
      qProblems: log.qProblems,
      qLearned: log.qLearned,
      finalText: log.finalText,
      createdAt: log.createdAt,
      updatedAt: log.updatedAt,
      images: imgsOut,
    });
  }

  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    app: 'intern-diary',
    exportedAt: new Date().toISOString(),
    profile: profileOut,
    logs: logsOut,
    weekMeta,
    prefs,
  };

  const zipBase64 = await buildBackupZipBase64(manifest, mediaBase64);
  const safeId = (profile?.studentId ?? 'intern').replace(/[^A-Za-z0-9_-]/g, '') || 'intern';
  const fileName = `${safeId}_intern-diary-backup_${todayISO()}.zip`;
  const dir = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}backups/`;
  await ensureDir(dir);
  const uri = dir + fileName;
  await FileSystem.deleteAsync(uri, { idempotent: true });
  await FileSystem.writeAsStringAsync(uri, zipBase64, { encoding: FileSystem.EncodingType.Base64 });

  return { uri, fileName, logCount: logsOut.length, photoCount: photoCounter };
}

export async function shareBackupZip(uri: string): Promise<void> {
  await shareZip(uri, 'Save Intern Diary backup (.zip)');
}

export async function saveBackupZipToFolder(uri: string, fileName: string): Promise<string | null> {
  return saveFileToFolder(uri, fileName, 'application/zip');
}

/**
 * Lets the user pick a `.zip` backup (or legacy `.json` text backup) and parses + validates it
 * without modifying existing app data yet, so the UI can show a confirmation preview first.
 */
export async function pickAndParseBackup(): Promise<ParsedBackup | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'application/x-zip-compressed', 'application/json', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const nameLower = (asset.name ?? '').toLowerCase();

  // Detect ZIP by extension or PK header; also gracefully accept legacy JSON text backups
  if (nameLower.endsWith('.json')) {
    const text = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
    return parseBackupManifest(JSON.parse(text), {}, 'json-v1');
  }

  const b64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
  // ZIP magic bytes "PK" -> base64 starts with "UEs"
  if (b64.startsWith('UEs')) {
    return parseBackupZipBase64(b64);
  }

  // Fallback: try reading as JSON (e.g. renamed JSON file)
  try {
    const text = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
    return parseBackupManifest(JSON.parse(text), {}, 'json-v1');
  } catch {
    throw new Error('Selected file is neither a valid Intern Diary .zip archive nor a .json backup.');
  }
}

/**
 * Extracts photos/signature from a validated `ParsedBackup` into the app's local storage,
 * atomically replaces all SQLite rows, and deletes obsolete old media files.
 */
export async function applyParsedBackup(parsed: ParsedBackup): Promise<{ restoredLogs: number; restoredPhotos: number }> {
  const pDir = proofsDir();
  const sDir = signaturesDir();
  await ensureDir(pDir);
  await ensureDir(sDir);

  const writtenUris: string[] = [];
  let restoredPhotos = 0;

  try {
    let signatureUri = '';
    if (parsed.profile?.signatureArchivePath && parsed.mediaBase64[parsed.profile.signatureArchivePath]) {
      const sigDest = `${sDir}sig-restored-${Date.now()}${safeExt(parsed.profile.signatureArchivePath)}`;
      await FileSystem.writeAsStringAsync(sigDest, parsed.mediaBase64[parsed.profile.signatureArchivePath], {
        encoding: FileSystem.EncodingType.Base64,
      });
      writtenUris.push(sigDest);
      signatureUri = sigDest;
    }

    const restoreLogs: RestorePayload['logs'] = [];
    const stamp = Date.now();
    for (const log of parsed.logs) {
      const restoredImgs: { uri: string; caption: string; position: number }[] = [];
      for (let i = 0; i < log.images.length; i++) {
        const img = log.images[i];
        const b64 = parsed.mediaBase64[img.archivePath];
        if (!b64) continue;
        restoredPhotos++;
        const dest = `${pDir}proof-restored-${stamp}-${restoredPhotos}${safeExt(img.archivePath)}`;
        await FileSystem.writeAsStringAsync(dest, b64, { encoding: FileSystem.EncodingType.Base64 });
        writtenUris.push(dest);
        restoredImgs.push({ uri: dest, caption: img.caption, position: img.position });
      }
      restoreLogs.push({
        date: log.date,
        dayType: log.dayType,
        qWork: log.qWork,
        qProblems: log.qProblems,
        qLearned: log.qLearned,
        finalText: log.finalText,
        createdAt: log.createdAt,
        updatedAt: log.updatedAt,
        images: restoredImgs,
      });
    }

    const payload: RestorePayload = {
      profile: parsed.profile
        ? {
            name: parsed.profile.name,
            studentId: parsed.profile.studentId,
            internshipTitle: parsed.profile.internshipTitle,
            specialisation: parsed.profile.specialisation,
            supervisorName: parsed.profile.supervisorName,
            startDate: parsed.profile.startDate,
            durationMonths: parsed.profile.durationMonths,
            signatureUri,
            useSignature: Boolean(parsed.profile.useSignature && signatureUri),
          }
        : null,
      logs: restoreLogs,
      weekMeta: parsed.weekMeta,
      prefs: parsed.prefs,
    };

    const oldUris = await replaceAllDataFromRestore(payload);
    // Clean up obsolete media files after the DB transaction succeeded (never delete newly written files)
    const writtenSet = new Set(writtenUris);
    await Promise.all(oldUris.filter((u) => !writtenSet.has(u)).map(deleteImageFile));
    return { restoredLogs: restoreLogs.length, restoredPhotos };
  } catch (e) {
    // Roll back any newly extracted files if restore failed
    await Promise.all(writtenUris.map(deleteImageFile));
    throw e;
  }
}
