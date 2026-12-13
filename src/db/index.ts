import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens (once) and migrates the local database. Everything is stored on the phone only. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('intern-diary.db');
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db);
      return db;
    })();
  }
  return dbPromise;
}

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    student_id TEXT NOT NULL,
    internship_title TEXT NOT NULL,
    specialisation TEXT NOT NULL,
    supervisor_name TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL,
    duration_months INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,
    day_type TEXT NOT NULL DEFAULT 'work',
    q_work TEXT NOT NULL DEFAULT '',
    q_problems TEXT NOT NULL DEFAULT '',
    q_learned TEXT NOT NULL DEFAULT '',
    final_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    log_id INTEGER NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
    uri TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_images_log ON images(log_id);
  CREATE TABLE IF NOT EXISTS week_meta (
    week_number INTEGER PRIMARY KEY,
    supervisor_comments TEXT NOT NULL DEFAULT '',
    exported_at TEXT
  );
  `,
  // v2 - week AI summaries, optional scanned signature, app preferences (reminders)
  `
  ALTER TABLE profile ADD COLUMN signature_uri TEXT NOT NULL DEFAULT '';
  ALTER TABLE profile ADD COLUMN use_signature INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE week_meta ADD COLUMN ai_summary TEXT NOT NULL DEFAULT '';
  ALTER TABLE week_meta ADD COLUMN summary_hash TEXT NOT NULL DEFAULT '';
  ALTER TABLE week_meta ADD COLUMN signature_date TEXT NOT NULL DEFAULT '';
  CREATE TABLE IF NOT EXISTS app_prefs (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
];

async function migrate(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
    version += 1;
  }
}
