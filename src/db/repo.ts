import { getDb } from './index';
import {
  DEFAULT_REMINDER_SETTINGS,
  type DailyLog,
  type DailyLogWithImages,
  type DayType,
  type ProofImage,
  type Profile,
  type ReminderSettings,
  type WeekMeta,
} from '../types';

// ---------- profile ----------
export async function getProfile(): Promise<Profile | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<any>('SELECT * FROM profile WHERE id = 1');
  if (!r) return null;
  return {
    name: r.name,
    studentId: r.student_id,
    internshipTitle: r.internship_title,
    specialisation: r.specialisation,
    supervisorName: r.supervisor_name,
    startDate: r.start_date,
    durationMonths: r.duration_months,
    signatureUri: r.signature_uri ?? '',
    useSignature: Boolean(r.use_signature),
  };
}

export async function saveProfile(p: Profile): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<any>('SELECT signature_uri, use_signature FROM profile WHERE id = 1');
  const sigUri = p.signatureUri !== undefined ? p.signatureUri : (existing?.signature_uri ?? '');
  const useSig = p.useSignature !== undefined ? (p.useSignature ? 1 : 0) : (existing?.use_signature ?? 0);
  await db.runAsync(
    `INSERT INTO profile (id, name, student_id, internship_title, specialisation, supervisor_name, start_date, duration_months, signature_uri, use_signature)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, student_id=excluded.student_id,
       internship_title=excluded.internship_title, specialisation=excluded.specialisation,
       supervisor_name=excluded.supervisor_name, start_date=excluded.start_date,
       duration_months=excluded.duration_months, signature_uri=excluded.signature_uri,
       use_signature=excluded.use_signature`,
    [p.name, p.studentId, p.internshipTitle, p.specialisation, p.supervisorName, p.startDate, p.durationMonths, sigUri, useSig],
  );
}

export async function saveProfileSignature(signatureUri: string, useSignature: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE profile SET signature_uri = ?, use_signature = ? WHERE id = 1', [
    signatureUri,
    useSignature ? 1 : 0,
  ]);
}

// ---------- logs ----------
function mapLog(r: any): DailyLog {
  return {
    id: r.id,
    date: r.date,
    dayType: r.day_type as DayType,
    qWork: r.q_work,
    qProblems: r.q_problems,
    qLearned: r.q_learned,
    finalText: r.final_text,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapImage(r: any): ProofImage {
  return { id: r.id, logId: r.log_id, uri: r.uri, caption: r.caption ?? '', position: r.position ?? 0 };
}

function mapWeekMeta(r: any, weekNumber: number): WeekMeta {
  return {
    weekNumber,
    supervisorComments: r?.supervisor_comments ?? '',
    exportedAt: r?.exported_at ?? null,
    aiSummary: r?.ai_summary ?? '',
    summaryHash: r?.summary_hash ?? '',
    signatureDate: r?.signature_date ?? '',
  };
}

export async function getLogByDate(date: string): Promise<DailyLogWithImages | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<any>('SELECT * FROM logs WHERE date = ?', [date]);
  if (!r) return null;
  const imgs = await db.getAllAsync<any>('SELECT * FROM images WHERE log_id = ? ORDER BY position, id', [r.id]);
  return { ...mapLog(r), images: imgs.map(mapImage) };
}

export async function listLogsBetween(from: string, to: string): Promise<DailyLogWithImages[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM logs WHERE date >= ? AND date <= ? ORDER BY date', [from, to]);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const imgs = await db.getAllAsync<any>(
    `SELECT * FROM images WHERE log_id IN (${ids.map(() => '?').join(',')}) ORDER BY position, id`,
    ids,
  );
  return rows.map((r) => ({ ...mapLog(r), images: imgs.filter((i) => i.log_id === r.id).map(mapImage) }));
}

export async function listAllLogs(): Promise<DailyLog[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM logs ORDER BY date');
  return rows.map(mapLog);
}

export async function listAllLogsWithImages(): Promise<DailyLogWithImages[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM logs ORDER BY date');
  if (!rows.length) return [];
  const imgs = await db.getAllAsync<any>('SELECT * FROM images ORDER BY log_id, position, id');
  const byLog = new Map<number, ProofImage[]>();
  for (const i of imgs) {
    const list = byLog.get(i.log_id) ?? [];
    list.push(mapImage(i));
    byLog.set(i.log_id, list);
  }
  return rows.map((r) => ({ ...mapLog(r), images: byLog.get(r.id) ?? [] }));
}

export interface LogInput {
  date: string;
  dayType: DayType;
  qWork: string;
  qProblems: string;
  qLearned: string;
  finalText: string;
}

/** Creates or updates the log of a date and returns its id. */
export async function upsertLog(input: LogInput): Promise<number> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO logs (date, day_type, q_work, q_problems, q_learned, final_text, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET day_type=excluded.day_type, q_work=excluded.q_work,
       q_problems=excluded.q_problems, q_learned=excluded.q_learned, final_text=excluded.final_text,
       updated_at=excluded.updated_at`,
    [input.date, input.dayType, input.qWork, input.qProblems, input.qLearned, input.finalText, now, now],
  );
  const r = await db.getFirstAsync<{ id: number }>('SELECT id FROM logs WHERE date = ?', [input.date]);
  return r!.id;
}

export async function deleteLog(date: string): Promise<string[]> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ id: number }>('SELECT id FROM logs WHERE date = ?', [date]);
  if (!r) return [];
  const imgs = await db.getAllAsync<{ uri: string }>('SELECT uri FROM images WHERE log_id = ?', [r.id]);
  await db.runAsync('DELETE FROM logs WHERE id = ?', [r.id]); // images cascade
  return imgs.map((i) => i.uri); // caller deletes the files
}

// ---------- images ----------
export async function addImageRow(logId: number, uri: string, position: number, caption = ''): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync('INSERT INTO images (log_id, uri, caption, position) VALUES (?, ?, ?, ?)', [
    logId,
    uri,
    caption,
    position,
  ]);
  return res.lastInsertRowId;
}

export async function removeImageRow(imageId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM images WHERE id = ?', [imageId]);
}

export async function updateImageMeta(imageId: number, caption: string, position: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE images SET caption = ?, position = ? WHERE id = ?', [caption, position, imageId]);
}

/** Transactionally syncs removed, new, reordered, and captioned proof photos for a log. */
export async function syncLogImages(
  logId: number,
  images: { id?: number; uri: string; caption: string }[],
  removedIds: number[],
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const id of removedIds) {
      await db.runAsync('DELETE FROM images WHERE id = ?', [id]);
    }
    for (let pos = 0; pos < images.length; pos++) {
      const img = images[pos];
      if (img.id) {
        await db.runAsync('UPDATE images SET caption = ?, position = ? WHERE id = ?', [img.caption.trim(), pos, img.id]);
      } else {
        await db.runAsync('INSERT INTO images (log_id, uri, caption, position) VALUES (?, ?, ?, ?)', [
          logId,
          img.uri,
          img.caption.trim(),
          pos,
        ]);
      }
    }
  });
}

// ---------- week meta ----------
export async function getWeekMeta(weekNumber: number): Promise<WeekMeta> {
  const db = await getDb();
  const r = await db.getFirstAsync<any>('SELECT * FROM week_meta WHERE week_number = ?', [weekNumber]);
  return mapWeekMeta(r, weekNumber);
}

export async function listAllWeekMeta(): Promise<WeekMeta[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT * FROM week_meta ORDER BY week_number');
  return rows.map((r) => mapWeekMeta(r, r.week_number));
}

export async function saveWeekComments(weekNumber: number, comments: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO week_meta (week_number, supervisor_comments) VALUES (?, ?)
     ON CONFLICT(week_number) DO UPDATE SET supervisor_comments = excluded.supervisor_comments`,
    [weekNumber, comments],
  );
}

export async function markWeekExported(weekNumber: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO week_meta (week_number, exported_at) VALUES (?, ?)
     ON CONFLICT(week_number) DO UPDATE SET exported_at = excluded.exported_at`,
    [weekNumber, new Date().toISOString()],
  );
}

export async function saveWeekSummary(weekNumber: number, aiSummary: string, summaryHash: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO week_meta (week_number, ai_summary, summary_hash) VALUES (?, ?, ?)
     ON CONFLICT(week_number) DO UPDATE SET ai_summary = excluded.ai_summary, summary_hash = excluded.summary_hash`,
    [weekNumber, aiSummary, summaryHash],
  );
}

export async function saveWeekSignatureDate(weekNumber: number, signatureDate: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO week_meta (week_number, signature_date) VALUES (?, ?)
     ON CONFLICT(week_number) DO UPDATE SET signature_date = excluded.signature_date`,
    [weekNumber, signatureDate],
  );
}

// ---------- app preferences ----------
export async function getPref(key: string): Promise<string | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_prefs WHERE key = ?', [key]);
  return r?.value ?? null;
}

export async function setPref(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO app_prefs (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}

export async function getAllPrefs(): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_prefs');
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

const REMINDER_PREF_KEY = 'reminder_settings_v1';

export async function getReminderSettings(): Promise<ReminderSettings> {
  const raw = await getPref(REMINDER_PREF_KEY);
  if (!raw) return DEFAULT_REMINDER_SETTINGS;
  try {
    return { ...DEFAULT_REMINDER_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_REMINDER_SETTINGS;
  }
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await setPref(REMINDER_PREF_KEY, JSON.stringify(settings));
}

// ---------- atomic backup restore ----------
export interface RestorePayload {
  profile: Profile | null;
  logs: {
    date: string;
    dayType: DayType;
    qWork: string;
    qProblems: string;
    qLearned: string;
    finalText: string;
    createdAt: string;
    updatedAt: string;
    images: { uri: string; caption: string; position: number }[];
  }[];
  weekMeta: WeekMeta[];
  prefs: Record<string, string>;
}

/**
 * Replaces the entire SQLite database atomically from a validated backup payload.
 * Returns previously stored image & signature URIs so the caller can delete obsolete files.
 */
export async function replaceAllDataFromRestore(payload: RestorePayload): Promise<string[]> {
  const db = await getDb();
  const oldImgs = await db.getAllAsync<{ uri: string }>('SELECT uri FROM images');
  const oldProf = await db.getFirstAsync<{ signature_uri: string }>('SELECT signature_uri FROM profile WHERE id = 1');
  const oldUris = oldImgs.map((i) => i.uri);
  if (oldProf?.signature_uri) oldUris.push(oldProf.signature_uri);

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM images');
    await db.runAsync('DELETE FROM logs');
    await db.runAsync('DELETE FROM week_meta');
    await db.runAsync('DELETE FROM app_prefs');
    await db.runAsync('DELETE FROM profile');

    if (payload.profile) {
      const p = payload.profile;
      await db.runAsync(
        `INSERT INTO profile (id, name, student_id, internship_title, specialisation, supervisor_name, start_date, duration_months, signature_uri, use_signature)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.name,
          p.studentId,
          p.internshipTitle,
          p.specialisation,
          p.supervisorName ?? '',
          p.startDate,
          p.durationMonths,
          p.signatureUri ?? '',
          p.useSignature ? 1 : 0,
        ],
      );
    }

    for (const log of payload.logs) {
      const res = await db.runAsync(
        `INSERT INTO logs (date, day_type, q_work, q_problems, q_learned, final_text, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [log.date, log.dayType, log.qWork, log.qProblems, log.qLearned, log.finalText, log.createdAt, log.updatedAt],
      );
      const logId = res.lastInsertRowId;
      for (let i = 0; i < log.images.length; i++) {
        const img = log.images[i];
        await db.runAsync('INSERT INTO images (log_id, uri, caption, position) VALUES (?, ?, ?, ?)', [
          logId,
          img.uri,
          img.caption ?? '',
          img.position ?? i,
        ]);
      }
    }

    for (const wm of payload.weekMeta) {
      await db.runAsync(
        `INSERT INTO week_meta (week_number, supervisor_comments, exported_at, ai_summary, summary_hash, signature_date)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          wm.weekNumber,
          wm.supervisorComments ?? '',
          wm.exportedAt ?? null,
          wm.aiSummary ?? '',
          wm.summaryHash ?? '',
          wm.signatureDate ?? '',
        ],
      );
    }

    for (const [key, value] of Object.entries(payload.prefs)) {
      await db.runAsync('INSERT INTO app_prefs (key, value) VALUES (?, ?)', [key, String(value)]);
    }
  });

  return oldUris;
}
