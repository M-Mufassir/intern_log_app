# Intern Diary (SLIIT Form I-3A)

> **Unofficial Student Hobby Project:** Built independently by a student to solve real-world field-work logging friction. This app is **not** officially affiliated with or endorsed by SLIIT. Always verify submission and supervisor signature rules with your faculty before submitting.

An offline-first mobile app (Android-first, cross-platform ready) designed for SLIIT Faculty of Computing interns who work on-site or in the field and want to capture daily logs + proof photos in real time instead of trying to remember everything at night.

Export each week as a pixel-measured PDF matching **SLIIT Form I-3A — Intern's Daily Diary**, or bundle four weeks at once into a ready-to-upload `.zip` set.

**Stack:** React Native + Expo SDK 58 (TypeScript), local SQLite + file storage, optional Google Gemini free-tier AI.

---

## Download (Android APK)

Grab the latest pre-built Android APK from **[GitHub Releases](https://github.com/M-Mufassir/intern_log_app/releases/latest)** — no account, no cloud lock-in, works completely offline.

---

## Features

- **Real-time Field Logging & Proof Photos:** Choose the day type (`work`, `holiday`, `leave`, `sick`, `exam`, `other`), jot rough notes through 3 guided prompts, and attach up to **5 proof photos** per day (auto centre-cropped to 4:3, compressed, with **captions & reordering**).
- **Dashboard & Missed-Day Catch-Up:** Progress card, logging streak, interactive swipeable bar chart (tap any bar to jump to that day), and a **"You have X unlogged days"** banner with sequential catch-up mode.
- **Sri Lankan Holiday Presets:** Built-in offline calendar of official gazetted Sri Lankan Public & Full Moon Poya holidays (2025–2027, plus automatic fallback for 2028+) with **one-tap holiday logging**.
- **Smart Daily Reminders:** Optional local workday reminder (default **5:00 PM**, customizable) that automatically skips Sri Lankan holidays and cancels today's alert the moment today is logged.
- **Free AI Helper (Optional):** Uses each intern's own free Gemini API key (stored encrypted via `expo-secure-store`) for grammar/spelling proof-reading, missing-detail questions, confidentiality warnings (IPs/emails/phones/passwords), and **AI weekly summaries** cached on Dashboard cards — with instant offline cleanup & summary fallbacks.
- **Form I-3A PDF & 4-Week Bundle Export:** Pixel-measured `Source Sans 3` glyph-width pagination, CSS flow rows (no overlapping text), continuation-page borders, photo captions, optional opt-in scanned supervisor signature (OFF by default — confirm faculty policy first), Share / Android Save-to-Folder, and **4-Week Submission Set ZIP** export (4 PDFs in one archive).
- **Full ZIP Backup & Restore:** Export your entire diary (SQLite data, weekly summaries, proof photos, and optional signature) into a single `.zip` archive and restore cleanly on a new phone (also supports legacy `.json` backups).

---

## Quick Start (Developers)

Requirements: Node 20+, an Android phone with **Expo Go**, or EAS CLI to build an APK.

```bash
npm install
npm test              # 26 unit & integration tests (dates, holidays, reminders, ZIP backup, PDF metrics)
npm run typecheck     # TypeScript strict check
npm run preview:pdf   # renders sample HTML/PDFs to out/ on desktop (needs Chrome or CHROME_PATH)
npx expo start        # scan QR code with Expo Go
```

Build a shareable Android APK with Expo EAS:

```bash
npm i -g eas-cli && eas login
npm run build:apk
```

---

## Free AI Setup (Gemini)

Each intern creates their own free API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (no credit card required) and pastes it into **Settings → AI helper**. Keys are stored encrypted on-device and never shipped in the APK.

- Safety rules in [src/ai/prompts.ts](src/ai/prompts.ts) forbid inventing facts and ask follow-up questions if details are missing.
- Before sending text to Gemini, the app warns if it detects IP addresses, emails, Sri Lankan phone numbers, or passwords/tokens.
- Optional shared Cloudflare Worker proxy lives in `backend/ai-proxy/`.

---

## Project Layout

```text
App.tsx                   navigation, light theme, reminder tap routing
src/screens/              Onboarding, Dashboard, LogEntry, WeekDetail, Settings
src/components/           UI kit, LogFlowChart, cross-platform DateField & TimeField
src/db/                   SQLite schema (versioned migrations v1→v2) + repository
src/pdf/                  Form I-3A HTML/CSS generator, exact Source Sans 3 metrics, PDF & 4-week ZIP export
src/ai/                   Gemini / proxy client (25s timeout), prompts, encrypted settings
src/utils/                dates, text cleanup, SL holidays, reminders, image crop, ZIP backup & restore
tools/                    build-assets.mjs, preview-pdf.ts, sampleData.ts
tests/run.ts              26 automated unit & integration tests
reference/                official blank Form I-3A template + blank reference output
docs/ARCHITECTURE.md      architecture notes
```

---

## Updating If SLIIT Changes Form I-3A

Update layout geometry in [src/pdf/formHtml.ts](src/pdf/formHtml.ts), replace `assets/brand/sliit-logo.jpeg` if needed, run `npm run build:assets`, then `npm run preview:pdf` to verify against the updated template.
