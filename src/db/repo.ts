import { getDb } from './index';
import type { DailyLog, DailyLogWithImages, DayType, ProofImage, Profile, WeekMeta } from '../types';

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
  };
}

export async function saveProfile(p: Profile): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO profile (id, name, student_id, internship_title, specialisation, supervisor_name, start_date, duration_months)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, student_id=excluded.student_id,
       internship_title=excluded.internship_title, specialisation=excluded.specialisation,
       supervisor_name=excluded.supervisor_name, start_date=excluded.start_date,
       duration_months=excluded.duration_months`,
    [p.name, p.studentId, p.internshipTitle, p.specialisation, p.supervisorName, p.startDate, p.durationMonths],
  );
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
  return { id: r.id, logId: r.log_id, uri: r.uri, caption: r.caption, position: r.position };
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
export async function addImageRow(logId: number, uri: string, position: number): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync('INSERT INTO images (log_id, uri, position) VALUES (?, ?, ?)', [logId, uri, position]);
  return res.lastInsertRowId;
}

export async function removeImageRow(imageId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM images WHERE id = ?', [imageId]);
}

// ---------- week meta ----------
export async function getWeekMeta(weekNumber: number): Promise<WeekMeta> {
  const db = await getDb();
  const r = await db.getFirstAsync<any>('SELECT * FROM week_meta WHERE week_number = ?', [weekNumber]);
  return {
    weekNumber,
    supervisorComments: r?.supervisor_comments ?? '',
    exportedAt: r?.exported_at ?? null,
  };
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
