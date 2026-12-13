# Architecture

## Data (SQLite, on-device)
- `profile` (1 row): student & internship metadata, plus optional `signature_uri` and `use_signature` (off by default).
- `logs` (`date` UNIQUE, `day_type`, `q_work`, `q_problems`, `q_learned`, `final_text`, timestamps).
- `images` (`log_id` FK cascade, `uri`, `caption`, `position`).
- `week_meta` (`week_number`, `supervisor_comments`, `exported_at`, `ai_summary`, `summary_hash`, `signature_date`).
- `app_prefs` (`key`, `value`): local preferences such as daily reminder settings.

Migrations are append-only in `src/db/index.ts` (`PRAGMA user_version`, currently v2).
Photos live in `documentDirectory/proofs/`; optional scanned supervisor signature lives in `documentDirectory/signatures/`.

## Weeks, Holidays & Bundles
- Week 1 = the Mon–Sun week containing `startDate`. Each form lists Mon–Fri inside the internship period plus any logged weekend day.
- Four-week upload sets (`fourWeekBundles`) group Weeks 1–4, 5–8, etc. for one-tap 4-week ZIP export (`Set-01_Weeks-01-04.zip`).
- Sri Lankan public & Full Moon Poya holidays live offline in `src/utils/holidays.ts` (official 2025–2027 Gazette calendars + fixed national & astronomical Poya fallback for 2028+).
- Missed-day catch-up (`missedWorkdays`) drives the Dashboard catch-up banner and sequential `LogEntry` catch-up queue.

## PDF Pipeline
- `tools/build-assets.mjs` embeds the SLIIT logo, Source Sans 3 WOFF2 fonts, and exact OpenType `hmtx` glyph advance widths (`src/pdf/fontMetrics.ts`).
- `logs` -> `buildWeekFormData` (4:3 photos with captions + optional scanned signature) -> `buildFormHtml` (exact glyph-width word-wrapping pagination + CSS flow rows + continuation page top border + US Letter 8.5×11in layout) -> `expo-print` (`textZoom: 100`) -> share sheet, Android SAF folder save, or 4-week ZIP bundle (`JSZip`).

## Backup, Restore & Reminders
- Full ZIP backup (`src/utils/backup.ts` + `src/utils/backupFormat.ts`) packages `backup.json` (v2 manifest) + all `proofs/*` + `signature/*`. Restore validates the archive (or legacy v1 JSON), previews counts to the user, extracts media, and replaces SQLite atomically in one transaction.
- Daily reminders (`src/utils/reminders.ts` + `src/utils/reminderSchedule.ts`) schedule local notifications via `expo-notifications` for the next 14 upcoming unlogged workdays at the chosen time (default 5:00 PM) and automatically re-sync when logs are saved/deleted so logging today cancels today's alert immediately.

## AI Pipeline
- Three guided answers -> prompt -> Gemini (`JSON {text, questions}`) with 25s timeout & model fallback -> editable final text. Offline fallback: `basicCleanup` + `composeFromAnswers`.
- Weekly summaries (`summariseWeek`) are cached in `week_meta` with a content hash (`hashWeekLogs`) and surfaced on Dashboard cards & `WeekDetailScreen`, with an instant offline extractive fallback (`offlineWeekSummary`).
- Provider layer: `callGemini` / `callProxy` in `src/ai/aiClient.ts`.
