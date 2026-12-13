// Laptop preview of the weekly PDF - no phone needed.
//   npm run preview:pdf            -> out/preview-sample.pdf, out/preview-blank.pdf, out/preview-stress.pdf
// Uses a locally installed Chrome/Chromium through playwright-core (set CHROME_PATH if needed).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { buildFormHtml } from '../src/pdf/formHtml';
import { blankWeek, sampleWeek, stressWeek } from './sampleData';

const outDir = path.resolve(__dirname, '../out');
fs.mkdirSync(outDir, { recursive: true });

const chromePath =
  process.env.CHROME_PATH ||
  ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));

async function main() {
  if (!chromePath) throw new Error('Chrome not found. Set CHROME_PATH to your Chrome/Chromium executable.');
  const browser = await chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  const jobs: [string, typeof sampleWeek][] = [
    ['sample', sampleWeek],
    ['blank', blankWeek],
    ['stress', stressWeek],
  ];
  for (const [name, data] of jobs) {
    const html = buildFormHtml(data);
    fs.writeFileSync(path.join(outDir, `preview-${name}.html`), html);
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.pdf({ path: path.join(outDir, `preview-${name}.pdf`), width: '8.5in', height: '11in', printBackground: true, preferCSSPageSize: true });
    await page.close();
    console.log('wrote', `out/preview-${name}.pdf`);
  }
  await browser.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
