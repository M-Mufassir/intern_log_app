import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import JSZip from 'jszip';
import { Platform } from 'react-native';
import { getWeekMeta, listLogsBetween, markWeekExported } from '../db/repo';
import { DAY_TYPE_PRESET, type FormImage, type FormRow, type Profile, type WeekFormData } from '../types';
import { addDays, formatFormDate, fourWeekBundles, weekRange } from '../utils/dates';
import { imageToDataUri } from '../utils/images';
import { toParagraphs } from '../utils/text';
import { buildFormHtml, MAX_IMAGES_PER_DAY } from './formHtml';

export interface ExportOptions {
  includePhotos: boolean;
  /** Printed text in "Supervisor comments". Normally blank - the supervisor writes by hand. */
  supervisorComments: string;
  /** Optional opt-in scanned supervisor signature (OFF by default; confirm with faculty first). */
  includeSignature?: boolean;
  /** Optional signature date printed in the Date box (e.g. "21 Aug 2026"). */
  signatureDate?: string;
}

function exportsDir(): string {
  const base = FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
  return `${base}exports/`;
}

async function ensureDir(dir: string) {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
}

/** Collects one week of logs from SQLite and turns them into the rows of Form I-3A. */
export async function buildWeekFormData(profile: Profile, weekNumber: number, opts: ExportOptions): Promise<WeekFormData> {
  const wk = weekRange(profile.startDate, profile.durationMonths, weekNumber);
  // Include Saturday/Sunday only if the intern logged something on them
  const logs = await listLogsBetween(wk.monday, addDays(wk.monday, 6));
  const dates = new Set<string>(wk.workdays);
  for (const l of logs) dates.add(l.date);

  const rows: FormRow[] = [];
  for (const date of [...dates].sort()) {
    const log = logs.find((l) => l.date === date);
    let text = log?.finalText.trim() ?? '';
    if (!text && log) text = DAY_TYPE_PRESET[log.dayType] ?? '';
    const images: FormImage[] = [];
    if (opts.includePhotos && log) {
      for (const img of log.images.slice(0, MAX_IMAGES_PER_DAY)) {
        const uri = await imageToDataUri(img.uri);
        if (uri) images.push({ uri, caption: img.caption });
      }
    }
    rows.push({ dateLabel: formatFormDate(date), lines: toParagraphs(text), images });
  }

  let signatureDataUri: string | null = null;
  if (opts.includeSignature && profile.signatureUri) {
    signatureDataUri = await imageToDataUri(profile.signatureUri);
  }

  return {
    name: profile.name,
    studentId: profile.studentId,
    internshipTitle: profile.internshipTitle,
    specialisation: profile.specialisation,
    supervisorName: profile.supervisorName,
    rows,
    supervisorComments: opts.supervisorComments,
    signatureDataUri,
    signatureDate: opts.includeSignature ? (opts.signatureDate ?? '') : '',
  };
}

export function weekFileName(profile: Profile, weekNumber: number): string {
  const safeId = profile.studentId.replace(/[^A-Za-z0-9_-]/g, '') || 'Intern';
  return `${safeId}_Form-I-3A_Week-${String(weekNumber).padStart(2, '0')}.pdf`;
}

export function bundleZipFileName(profile: Profile, setNumber: number, startWeek: number, endWeek: number): string {
  const safeId = profile.studentId.replace(/[^A-Za-z0-9_-]/g, '') || 'Intern';
  const s = String(setNumber).padStart(2, '0');
  const w1 = String(startWeek).padStart(2, '0');
  const w2 = String(endWeek).padStart(2, '0');
  return `${safeId}_Form-I-3A_Set-${s}_Weeks-${w1}-${w2}.zip`;
}

/**
 * Opens the system print preview using the exact 8.5x11 US Letter rendered PDF
 * (avoids A4 re-layout differences in Sri Lanka Android locale).
 */
export async function previewWeek(profile: Profile, weekNumber: number, opts: ExportOptions): Promise<void> {
  const html = buildFormHtml(await buildWeekFormData(profile, weekNumber, opts));
  const { uri } = await Print.printToFileAsync({ html, width: 612, height: 792, textZoom: 100 });
  const previewPath = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}preview-week-${weekNumber}.pdf`;
  await FileSystem.deleteAsync(previewPath, { idempotent: true });
  await FileSystem.copyAsync({ from: uri, to: previewPath });
  await FileSystem.deleteAsync(uri, { idempotent: true });
  await Print.printAsync({ uri: previewPath });
}

/** Creates the PDF file inside the app's export folder and returns its URI. */
export async function exportWeekPdf(profile: Profile, weekNumber: number, opts: ExportOptions): Promise<string> {
  const html = buildFormHtml(await buildWeekFormData(profile, weekNumber, opts));
  const { uri } = await Print.printToFileAsync({ html, width: 612, height: 792, textZoom: 100 });
  const dir = exportsDir();
  await ensureDir(dir);
  const dest = dir + weekFileName(profile, weekNumber);
  await FileSystem.deleteAsync(dest, { idempotent: true });
  await FileSystem.copyAsync({ from: uri, to: dest });
  await FileSystem.deleteAsync(uri, { idempotent: true });
  await markWeekExported(weekNumber);
  return dest;
}

export interface BundleExportResult {
  uri: string;
  fileName: string;
  weekNumbers: number[];
}

/**
 * Exports a 4-week submission set (Form I-3A monthly upload set) as a ZIP archive containing
 * one Form I-3A PDF per week in the set.
 */
export async function exportFourWeekBundleZip(
  profile: Profile,
  setNumber: number,
  opts: { includePhotos: boolean; includeSignature: boolean },
  onProgress?: (current: number, total: number, weekNumber: number) => void,
): Promise<BundleExportResult> {
  const bundles = fourWeekBundles(profile.startDate, profile.durationMonths);
  const bundle = bundles.find((b) => b.setNumber === setNumber);
  if (!bundle) throw new Error(`4-week set #${setNumber} was not found.`);

  const zip = new JSZip();
  const total = bundle.weekNumbers.length;

  for (let i = 0; i < total; i++) {
    const wkNum = bundle.weekNumbers[i];
    onProgress?.(i + 1, total, wkNum);
    const meta = await getWeekMeta(wkNum);
    const formData = await buildWeekFormData(profile, wkNum, {
      includePhotos: opts.includePhotos,
      supervisorComments: meta.supervisorComments,
      includeSignature: opts.includeSignature,
      signatureDate: meta.signatureDate,
    });
    const html = buildFormHtml(formData);
    const { uri } = await Print.printToFileAsync({ html, width: 612, height: 792, textZoom: 100 });
    try {
      const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      zip.file(weekFileName(profile, wkNum), b64, { base64: true });
      await markWeekExported(wkNum);
    } finally {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  }

  const zipBase64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const dir = exportsDir();
  await ensureDir(dir);
  const fileName = bundleZipFileName(profile, bundle.setNumber, bundle.startWeek, bundle.endWeek);
  const dest = dir + fileName;
  await FileSystem.deleteAsync(dest, { idempotent: true });
  await FileSystem.writeAsStringAsync(dest, zipBase64, { encoding: FileSystem.EncodingType.Base64 });
  return { uri: dest, fileName, weekNumbers: bundle.weekNumbers };
}

/** Share sheet for any exported file (PDF or ZIP). */
export async function shareFile(uri: string, mimeType: string, dialogTitle: string, uti?: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle, ...(uti ? { UTI: uti } : {}) });
}

/** Share sheet: Drive, WhatsApp, Email, "Save to Downloads"... */
export async function sharePdf(uri: string): Promise<void> {
  return shareFile(uri, 'application/pdf', 'Save or share Form I-3A', 'com.adobe.pdf');
}

export async function shareZip(uri: string, dialogTitle = 'Save or share archive'): Promise<void> {
  return shareFile(uri, 'application/zip', dialogTitle, 'public.zip-archive');
}

/**
 * Android: lets the user pick a folder via Storage Access Framework (e.g. Downloads) and writes the file directly.
 * iOS: opens the native Share / "Save to Files" sheet.
 */
export async function saveFileToFolder(uri: string, fileName: string, mimeType: string): Promise<string | null> {
  if (Platform.OS !== 'android') {
    await shareFile(uri, mimeType, `Save ${fileName}`);
    return null;
  }
  const SAF = FileSystem.StorageAccessFramework;
  const perm = await SAF.requestDirectoryPermissionsAsync();
  if (!perm.granted) return null;
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  // Android SAF appends extension automatically for well-known MIME types when omitted
  const baseName = fileName.replace(/\.(pdf|zip|json)$/i, '');
  const target = await SAF.createFileAsync(perm.directoryUri, baseName, mimeType);
  await FileSystem.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
  return target;
}

/** Android only: lets the user pick a folder (e.g. Downloads) and writes the PDF there directly. */
export async function savePdfToFolder(uri: string, fileName: string): Promise<string | null> {
  return saveFileToFolder(uri, fileName, 'application/pdf');
}

export { getWeekMeta };
