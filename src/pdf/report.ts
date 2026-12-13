import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { getWeekMeta, listLogsBetween, markWeekExported } from '../db/repo';
import { DAY_TYPE_PRESET, type FormRow, type Profile, type WeekFormData } from '../types';
import { addDays, formatFormDate, weekRange } from '../utils/dates';
import { imageToDataUri } from '../utils/images';
import { toParagraphs } from '../utils/text';
import { buildFormHtml, MAX_IMAGES_PER_DAY } from './formHtml';

export interface ExportOptions {
  includePhotos: boolean;
  /** Printed text in "Supervisor comments". Normally blank - the supervisor writes by hand. */
  supervisorComments: string;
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
    const images: string[] = [];
    if (opts.includePhotos && log) {
      for (const img of log.images.slice(0, MAX_IMAGES_PER_DAY)) {
        const uri = await imageToDataUri(img.uri);
        if (uri) images.push(uri);
      }
    }
    rows.push({ dateLabel: formatFormDate(date), lines: toParagraphs(text), images });
  }

  return {
    name: profile.name,
    studentId: profile.studentId,
    internshipTitle: profile.internshipTitle,
    specialisation: profile.specialisation,
    supervisorName: profile.supervisorName,
    rows,
    supervisorComments: opts.supervisorComments,
  };
}

export function weekFileName(profile: Profile, weekNumber: number): string {
  const safeId = profile.studentId.replace(/[^A-Za-z0-9_-]/g, '');
  return `${safeId}_Form-I-3A_Week-${String(weekNumber).padStart(2, '0')}.pdf`;
}

/** Opens the system print preview (pages can be inspected, printed or saved from there). */
export async function previewWeek(profile: Profile, weekNumber: number, opts: ExportOptions): Promise<void> {
  const html = buildFormHtml(await buildWeekFormData(profile, weekNumber, opts));
  await Print.printAsync({ html });
}

/** Creates the PDF file inside the app's export folder and returns its URI. */
export async function exportWeekPdf(profile: Profile, weekNumber: number, opts: ExportOptions): Promise<string> {
  const html = buildFormHtml(await buildWeekFormData(profile, weekNumber, opts));
  const { uri } = await Print.printToFileAsync({ html, width: 612, height: 792 });
  const dir = `${FileSystem.documentDirectory}exports/`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const dest = dir + weekFileName(profile, weekNumber);
  await FileSystem.deleteAsync(dest, { idempotent: true });
  await FileSystem.copyAsync({ from: uri, to: dest });
  await markWeekExported(weekNumber);
  return dest;
}

/** Share sheet: Drive, WhatsApp, Email, "Save to Downloads"... */
export async function sharePdf(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Save or share Form I-3A', UTI: 'com.adobe.pdf' });
}

/** Android only: lets the user pick a folder (e.g. Downloads) and writes the PDF there directly. */
export async function savePdfToFolder(uri: string, fileName: string): Promise<string | null> {
  if (Platform.OS !== 'android') {
    await sharePdf(uri);
    return null;
  }
  const SAF = FileSystem.StorageAccessFramework;
  const perm = await SAF.requestDirectoryPermissionsAsync();
  if (!perm.granted) return null;
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const target = await SAF.createFileAsync(perm.directoryUri, fileName.replace(/\.pdf$/i, ''), 'application/pdf');
  await FileSystem.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
  return target;
}

export { getWeekMeta };
