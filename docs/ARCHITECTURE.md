# Architecture

## Data (SQLite, on-device)
profile(1 row) - logs(date UNIQUE, day_type, q_work, q_problems, q_learned, final_text) - images(log_id, uri, position) - week_meta(week_number, supervisor_comments, exported_at).
Migrations are append-only in `src/db/index.ts` (PRAGMA user_version). Photos are files in `documentDirectory/proofs/`; the DB stores paths.

## Weeks
Week 1 = the Mon-Sun week containing the start date. Each form lists Mon-Fri inside the internship period, plus any weekend
day that has a log. Week maths is pure TypeScript in `src/utils/dates.ts` (unit-tested).

## PDF pipeline
logs -> `buildWeekFormData` (photos -> base64) -> `buildFormHtml` (absolute-positioned page 1 header, flowing rows, pagination)
-> `expo-print` printToFileAsync (US Letter) -> share sheet or Storage Access Framework folder save.
`npm run preview:pdf` runs the identical HTML through desktop Chrome so layout work needs no phone.

## AI pipeline
Three guided answers -> prompt -> Gemini (JSON {text, questions}) -> editable final text. Offline fallback: `basicCleanup`.
Provider layer: `callGemini` / `callProxy` in `src/ai/aiClient.ts`; add providers there.

## Roadmap
1. Word export: fill the original .docx via JSZip (edit word/document.xml; photos need media + relationships) or a small server.
2. Cloud backup of photos (Drive) and restore from JSON.
3. Week AI summary on the dashboard (`summariseWeek` already exists, not wired to UI).
4. Reminders: daily notification at 5 pm if today is not logged (expo-notifications).
5. Per-faculty templates: make `formHtml.ts` configurable for other forms.
6. iOS build (code is cross-platform except the Android date picker and folder save).
