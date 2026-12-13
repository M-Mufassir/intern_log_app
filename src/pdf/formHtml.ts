// Builds the HTML that is printed to PDF: a pixel-faithful copy of SLIIT "Form I-3A - Intern's Daily Diary".
// Pure TypeScript (no React Native imports) so it can be previewed on a laptop with `npm run preview:pdf`.
//
// Geometry below was measured from reference/Form_I-3A_Template.pdf (US Letter, 8.5in x 11in).
// All numbers are inches. If SLIIT changes the form, this is the ONLY file you need to touch.

import { SLIIT_LOGO_DATA_URI } from '../assets/logoBase64';
import { FORM_FONT_CSS } from './fontsBase64';
import type { FormRow, WeekFormData } from '../types';

// ---------- layout constants (measured from the template) ----------
const L = {
  pageW: 8.5,
  pageH: 11,
  // table geometry shared by the weekly table
  tableLeft: 0.43,
  tableRight: 8.05,
  dateColRight: 1.62,
  // page 1
  p1RowsTop: 5.63, // where the first data row starts on page 1
  p1RowsLimit: 9.6, // data rows may not extend below this on page 1
  // pages 2+
  pnRowsTop: 0.96,
  pnRowsLimit: 9.75,
  rowMinHeight: 1.9, // each day row in the template is 1.9in tall
  // supervisor block (comments + signature) height measured from the template
  gapBeforeComments: 0.24,
  commentsHeaderH: 0.3,
  commentsBodyH: 1.77,
  gapBeforeSignature: 0.15,
  signatureH: 0.51,
};
const COMMENTS_BLOCK_H =
  L.gapBeforeComments + L.commentsHeaderH + L.commentsBodyH + L.gapBeforeSignature + L.signatureH;

// ---------- content size estimation (used for pagination) ----------
const DETAILS_W = L.tableRight - L.dateColRight; // 6.43in
const CHARS_PER_LINE = 96; // conservative for 9pt Source Sans in 6.28in
const LINE_H = 0.158;
const PARA_GAP = 0.04;
const CELL_PAD_V = 0.14; // top + bottom padding
export const IMG_W = 1.2;
export const IMG_H = 0.9; // 4:3 - every proof photo is cropped to this ratio
const IMG_GAP = 0.06;
const IMGS_PER_LINE = Math.max(1, Math.floor((DETAILS_W - 0.16 + IMG_GAP) / (IMG_W + IMG_GAP))); // = 5 per line
export const MAX_IMAGES_PER_DAY = 5;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textHeight(lines: string[]): number {
  let h = 0;
  for (const p of lines) {
    const n = Math.max(1, Math.ceil(p.length / CHARS_PER_LINE));
    h += n * LINE_H + PARA_GAP;
  }
  return h;
}

function imagesHeight(count: number): number {
  if (count <= 0) return 0;
  const rows = Math.ceil(count / IMGS_PER_LINE);
  return rows * IMG_H + (rows - 1) * IMG_GAP + 0.08;
}

export function estimateRowHeight(row: FormRow): number {
  const h = CELL_PAD_V + textHeight(row.lines) + imagesHeight(row.images.length);
  return Math.max(L.rowMinHeight, Math.round(h * 100) / 100);
}

// ---------- pagination ----------
interface PageRows {
  rows: { row: FormRow; h: number }[];
}

/** Splits very long text across pages (rare). Images stay with the last chunk. */
function splitTallRow(row: FormRow, maxH: number): FormRow[] {
  if (estimateRowHeight(row) <= maxH) return [row];
  const chunks: FormRow[] = [];
  let cur: string[] = [];
  const budget = maxH - CELL_PAD_V - imagesHeight(row.images.length) - 0.1;
  let used = 0;
  for (const p of row.lines) {
    const ph = Math.max(1, Math.ceil(p.length / CHARS_PER_LINE)) * LINE_H + PARA_GAP;
    if (used + ph > budget && cur.length) {
      chunks.push({ dateLabel: chunks.length ? '(cont.)' : row.dateLabel, lines: cur, images: [] });
      cur = [];
      used = 0;
    }
    cur.push(p);
    used += ph;
  }
  chunks.push({ dateLabel: chunks.length ? '(cont.)' : row.dateLabel, lines: cur, images: row.images });
  return chunks;
}

export function paginate(rowsIn: FormRow[]): { pages: PageRows[]; commentsOnOwnPage: boolean } {
  // The template always shows 5 rows - pad short weeks with empty rows.
  const rows = [...rowsIn];
  while (rows.length < 5) rows.push({ dateLabel: '', lines: [], images: [] });

  const pages: PageRows[] = [{ rows: [] }];
  let y = L.p1RowsTop;
  let limit = L.p1RowsLimit;
  const maxChunk = L.pnRowsLimit - L.pnRowsTop - 0.1;

  for (const original of rows) {
    for (const row of splitTallRow(original, maxChunk)) {
      const h = estimateRowHeight(row);
      if (y + h > limit && pages[pages.length - 1].rows.length > 0) {
        pages.push({ rows: [] });
        y = L.pnRowsTop;
        limit = L.pnRowsLimit;
      }
      pages[pages.length - 1].rows.push({ row, h });
      y += h;
    }
  }
  // If the supervisor block does not fit under the last row, it moves to its own page.
  const commentsOnOwnPage = y + COMMENTS_BLOCK_H > L.pnRowsLimit;
  return { pages, commentsOnOwnPage };
}

// ---------- HTML pieces ----------
const css = `
${FORM_FONT_CSS}
@page { size: 8.5in 11in; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff; }
body { font-family: 'FormSans', 'Myriad Pro', 'Segoe UI', Roboto, Arial, sans-serif; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; width: 8.5in; height: 11in; overflow: hidden; page-break-after: always; break-after: page; background: #fff; }
.page:last-child { page-break-after: auto; break-after: auto; }
.abs { position: absolute; }
.hdr-title { left: 1.0in; top: 0.455in; font-size: 16pt; line-height: 0.35in; white-space: nowrap; }
.logo { left: 6.36in; top: 0.4in; width: 1.64in; height: 0.69in; }
.form-no { left: 1.0in; top: 0.93in; font-size: 22pt; font-weight: 700; line-height: 0.44in; white-space: nowrap; }
.diary { left: 0; width: 9.0in; top: 1.3in; text-align: center; font-size: 16pt; font-weight: 700; line-height: 0.32in; }
.note { left: 1.0in; top: 1.85in; font-size: 9pt; font-style: italic; line-height: 0.2in; white-space: nowrap; }
.h2 { left: 1.0in; font-size: 12pt; font-weight: 700; line-height: 0.24in; white-space: nowrap; }
.lbl { font-size: 11pt; line-height: 0.18in; text-align: right; }
.box { border: 0.5pt solid #000; padding: 0.04in 0.08in; font-size: 9pt; line-height: 0.17in; overflow: hidden; }
.tbl { position: absolute; border: 0.5pt solid #000; }
.gray { background: #d9d9d9; }
.th-main { font-size: 14pt; font-weight: 700; line-height: 0.41in; padding-left: 0.07in; white-space: nowrap; }
.th-main span { font-size: 12pt; font-weight: 400; margin-left: 0.07in; }
.th-date { font-size: 10pt; font-weight: 700; text-align: center; }
.th-det { font-size: 9pt; font-weight: 700; line-height: 0.16in; padding-left: 0.07in; padding-right: 0.07in; text-transform: uppercase; }
.vc { display: flex; align-items: center; }
.row { position: absolute; left: ${L.tableLeft}in; width: ${L.tableRight - L.tableLeft}in; display: flex; border-left: 0.5pt solid #000; border-right: 0.5pt solid #000; border-bottom: 0.5pt solid #000; }
.cell-date { width: ${L.dateColRight - L.tableLeft}in; border-right: 0.5pt solid #000; padding: 0.05in 0.07in; font-size: 9pt; line-height: 0.17in; }
.cell-det { flex: 1; padding: 0.07in 0.08in; font-size: 9pt; line-height: ${LINE_H}in; }
.cell-det p { margin: 0 0 ${PARA_GAP}in 0; overflow-wrap: anywhere; }
.imgs { display: flex; flex-wrap: wrap; gap: ${IMG_GAP}in; margin-top: 0.08in; }
.imgs img { width: ${IMG_W}in; height: ${IMG_H}in; object-fit: cover; border: 0.5pt solid #777; display: block; }
.sig-lbl { font-size: 11pt; font-weight: 700; line-height: 0.18in; text-align: right; }
.footer { left: 1.0in; font-size: 11pt; line-height: 0.2in; font-weight: 700; white-space: nowrap; }
.footer .g { color: #7f7f7f; }
.footer .pg { color: #7f7f7f; letter-spacing: 0.07in; }
`;

function runningHeader(): string {
  return `
<div class="abs hdr-title">Faculty of Computing</div>
<img class="abs logo" src="${SLIIT_LOGO_DATA_URI}" alt="SLIIT" />`;
}

function footer(pageNo: number): string {
  return `<div class="abs footer" style="top:10.12in"><span>${pageNo}</span> <span class="g">| </span><span class="pg">Page</span></div>`;
}

function page1Top(d: WeekFormData): string {
  const val = (s: string) => esc(s);
  return `
<div class="abs form-no">Form I – 3A</div>
<div class="abs diary">INTERN’S DAILY DIARY</div>
<div class="abs note">(To be filled by the Intern- Please ensure to upload duly filled set of forms at end of four weeks to the provided folder)</div>

<div class="abs h2" style="top:2.09in">Intern’s Information</div>
<div class="abs lbl" style="left:0.925in;width:1.07in;top:2.40in">Intern’s<br>Name</div>
<div class="abs box" style="left:2.065in;width:2.875in;top:2.40in;height:0.38in">${val(d.name)}</div>
<div class="abs lbl" style="left:4.94in;width:0.99in;top:2.40in">Student ID</div>
<div class="abs box" style="left:6.0in;width:1.99in;top:2.40in;height:0.38in">${val(d.studentId)}</div>

<div class="abs h2" style="top:2.94in">Internship Information</div>
<div class="abs lbl" style="left:0.925in;width:1.19in;top:3.29in">Internship Title</div>
<div class="abs box" style="left:2.18in;width:2.76in;top:3.29in;height:0.38in">${val(d.internshipTitle)}</div>
<div class="abs lbl" style="left:4.94in;width:0.98in;top:3.29in">Specialisati<br>on</div>
<div class="abs box" style="left:5.98in;width:2.07in;top:3.29in;height:0.38in">${val(d.specialisation)}</div>
<div class="abs lbl" style="left:0.925in;width:1.19in;top:3.85in">Supervisor<br>Name</div>
<div class="abs box" style="left:2.18in;width:5.87in;top:3.86in;height:0.38in">${val(d.supervisorName)}</div>

<div class="tbl gray" style="left:${L.tableLeft}in;width:${L.tableRight - L.tableLeft}in;top:4.62in;height:0.41in">
  <div class="th-main">Training Information For the Week <span>(to be filled by the intern)</span></div>
</div>
${tableHeader(5.03, 0.6)}`;
}

function tableHeader(top: number, h: number): string {
  return `
<div class="tbl gray vc" style="left:${L.tableLeft}in;width:${L.dateColRight - L.tableLeft}in;top:${top}in;height:${h}in;justify-content:center"><div class="th-date">DATE</div></div>
<div class="tbl gray vc" style="left:${L.dateColRight}in;width:${L.tableRight - L.dateColRight}in;top:${top}in;height:${h}in;border-left:0"><div class="th-det">Details and notes of work carried out, problems encountered and how solved etc., sketches and dimensions to be given wherever possible.</div></div>`;
}

function rowHtml(row: FormRow, top: number, h: number): string {
  const paras = row.lines.map((p) => `<p>${esc(p)}</p>`).join('');
  const imgs = row.images.length
    ? `<div class="imgs">${row.images.map((src) => `<img src="${src}" alt="proof" />`).join('')}</div>`
    : '';
  return `<div class="row" style="top:${top}in;height:${h}in"><div class="cell-date">${esc(row.dateLabel)}</div><div class="cell-det">${paras}${imgs}</div></div>`;
}

function commentsBlock(top: number, comments: string): string {
  const t0 = top + L.gapBeforeComments;
  const bodyTop = t0 + L.commentsHeaderH;
  const sigTop = bodyTop + L.commentsBodyH + L.gapBeforeSignature;
  return `
<div class="tbl gray" style="left:0.42in;width:7.69in;top:${t0}in;height:${L.commentsHeaderH}in"><div style="font-size:11pt;font-weight:700;line-height:0.28in;padding-left:0.08in">SUPERVISOR COMMENTS FOR THE WEEK</div></div>
<div class="tbl" style="left:0.42in;width:7.69in;top:${bodyTop}in;height:${L.commentsBodyH}in;padding:0.06in 0.08in;font-size:9pt;line-height:0.16in;white-space:pre-wrap;overflow:hidden">${esc(comments)}</div>
<div class="abs sig-lbl" style="left:0.55in;width:0.95in;top:${sigTop + 0.1}in">Supervisor’s<br>Signature</div>
<div class="tbl" style="left:1.55in;width:3.9in;top:${sigTop}in;height:${L.signatureH}in"></div>
<div class="abs sig-lbl" style="left:5.45in;width:0.53in;top:${sigTop + 0.1}in">Date</div>
<div class="tbl" style="left:6.06in;width:1.99in;top:${sigTop}in;height:${L.signatureH}in"></div>`;
}

export function buildFormHtml(data: WeekFormData): string {
  const { pages, commentsOnOwnPage } = paginate(data.rows);
  const out: string[] = [];

  pages.forEach((pg, idx) => {
    const first = idx === 0;
    let y = first ? L.p1RowsTop : L.pnRowsTop;
    let body = runningHeader();
    if (first) body += page1Top(data);
    for (const { row, h } of pg.rows) {
      body += rowHtml(row, y, h);
      y += h;
    }
    const isLast = idx === pages.length - 1;
    if (isLast && !commentsOnOwnPage) body += commentsBlock(y, data.supervisorComments);
    body += footer(idx + 1);
    out.push(`<div class="page">${body}</div>`);
  });

  if (commentsOnOwnPage) {
    out.push(
      `<div class="page">${runningHeader()}${commentsBlock(L.pnRowsTop - L.gapBeforeComments, data.supervisorComments)}${footer(pages.length + 1)}</div>`,
    );
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=816"><title>Form I-3A</title><style>${css}</style></head><body>${out.join('')}</body></html>`;
}
