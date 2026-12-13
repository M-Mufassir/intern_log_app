# Intern Diary (SLIIT Form I-3A)

An Android-first, offline-first mobile app for SLIIT Faculty of Computing interns.
Log each day (with proof photos), get grammar/spelling help from a **free AI**, and export each week as a PDF that
reproduces **SLIIT Form I-3A - Intern's Daily Diary** (logo, tables, labels, footer) ready for your supervisor to sign.

Stack: React Native + Expo (TypeScript), SQLite (all data stays on the phone), Gemini free tier for AI.

---------------------------------------------------------------------

## 1. Quick start

Requirements: Node 20+, an Android phone with the **Expo Go** app (fastest) or Android Studio / an APK build.

    npm install
    npm test              # 16 unit tests (dates, text, PDF pagination)
    npm run typecheck
    npm run preview:pdf   # renders the form to out/*.pdf on your laptop (needs Chrome, or set CHROME_PATH)
    npx expo start        # scan the QR code with Expo Go

Install an APK for your juniors (free EAS build):

    npm i -g eas-cli && eas login
    npm run build:apk     # downloads a shareable .apk when finished

## 2. How the app works

1. **First launch** - name, student ID, internship title, specialisation, supervisor (optional), start date, length in months.
2. **Dashboard** - progress card, a swipeable bar chart (one bar per working day, height = words written, colour = day type),
   weekly summary cards, and a **Log today** button.
3. **Daily log** - choose the day type (work / public holiday / leave / sick leave / exam / other), answer three guided
   questions, press **Write with AI** (or **Quick tidy** offline), edit the result, attach up to 5 proof photos.
4. **Week screen** - review the days, optionally add supervisor comments (normally left blank), then **Preview / Print**
   or **Export PDF** -> share, or save into a folder such as Downloads. One PDF per week, ready to sign.

Rules baked in: every photo is centre-cropped to 4:3 and compressed (so all photos are the same size in the table), rows
keep the template height of 1.9in and grow when text/photos need more room, long weeks flow onto extra pages, and the
supervisor-comments + signature block is always at the end.

## 3. Free AI: Gemini (recommended) vs Grok

| | Gemini (Google AI Studio) | Grok (xAI API) |
|---|---|---|
| Free access | Free tier with an API key, no credit card needed | API is generally credit/pay-per-use; check xAI's current offer |
| Fit for proof-reading | Strong at grammar, instruction following, JSON output | Capable, but no standing free tier to rely on |
| For many interns | Each intern creates their own free key -> each gets their own quota | Shared key would burn credits |

Recommendation: **Gemini with each intern's own key** (Settings -> AI helper -> paste key from aistudio.google.com/apikey).
Free-tier limits and model names change often - the app defaults to the alias `gemini-flash-latest` and automatically
falls back to other Flash models if one is retired. Provider code is isolated in `src/ai/aiClient.ts`, so adding Grok or
another OpenAI-compatible API means adding one function there.

Safety rules in `src/ai/prompts.ts`: the AI may only reword what you wrote, never invent facts, and must ask you a question
when detail is missing. The app also warns before sending text containing IP addresses, e-mails, phone numbers or passwords.
Note: free tiers may use prompts to improve the provider's products - do not type confidential company data.

### Optional: shared AI proxy
If you want juniors to use the AI without their own key, deploy `backend/ai-proxy` to Cloudflare Workers (free plan):

    cd backend/ai-proxy && npx wrangler secret put GEMINI_API_KEY && npx wrangler deploy

Then choose **Proxy URL** in Settings. The key never ships inside the APK. Add stronger rate-limiting before sharing widely.

## 4. Project layout

    App.tsx                      navigation + providers
    src/screens/                 Onboarding, Dashboard, LogEntry, WeekDetail, Settings
    src/components/              UI kit, chart, date field
    src/db/                      SQLite schema (versioned migrations) + repository functions
    src/pdf/formHtml.ts          THE FORM: pixel-measured HTML/CSS replica + pagination (edit here if SLIIT changes the form)
    src/pdf/report.ts            collects a week from SQLite, builds PDF, share / save-to-folder
    src/ai/                      Gemini client, prompts, encrypted settings
    src/utils/                   dates (week maths), text helpers, image crop/compress
    tools/                       build-assets.mjs, preview-pdf.ts, sampleData.ts
    tests/run.ts                 unit tests
    reference/                   the original template (.docx/.pdf) + example outputs
    backend/ai-proxy/            optional Cloudflare Worker
    docs/ARCHITECTURE.md         design notes and roadmap

## 5. Reference & example documents (reference/)

- `Form_I-3A_Template.docx` / `.pdf` - the official blank form your layout is measured from
- `examples/Example_Week_blank.pdf` - app output with no data (compare with the template PDF)
- `examples/Example_Week_filled.pdf` - a filled week with placeholder proof photos
- `examples/Example_Week_long_text_and_photos.pdf` - stress case (5 photos, long text, extra page)
- `examples/Example_Week2_filled_from_template.docx` - a week filled directly in Word

## 6. Known limitations

- Developed and unit-tested without a physical device here: the app bundles and type-checks cleanly, but run it on a phone
  and check photo picking, PDF share and save-to-folder before distributing.
- The form font is Source Sans 3 (bundled, open source) as a close stand-in for the template's font, so line breaks can differ by a word.
- PDF only for now. Word export is a roadmap item (docs/ARCHITECTURE.md).
- Backups: Settings -> text backup (JSON). Photos live only on the phone; weekly PDFs are your durable copy.

## 7. If SLIIT changes the form
Update the constants and HTML in `src/pdf/formHtml.ts`, replace `assets/brand/sliit-logo.jpeg`, run `npm run build:assets`,
then `npm run preview:pdf` and compare with the new template.
