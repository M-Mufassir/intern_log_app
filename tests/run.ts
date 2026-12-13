// Minimal dependency-free tests:  npm test
import assert from 'node:assert/strict';
import { addMonths, allWeeks, formatFormDate, internshipEnd, isValidISO, mondayOf, totalWeeks, weekNumberFor, weekRange } from '../src/utils/dates';
import { basicCleanup, composeFromAnswers, confidentialityWarnings, toParagraphs, wordCount } from '../src/utils/text';
import { buildFormHtml, estimateRowHeight, paginate } from '../src/pdf/formHtml';
import { blankWeek, sampleWeek, stressWeek } from '../tools/sampleData';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log('  ok  ', name);
  } catch (e) {
    console.error('  FAIL', name, '\n', e);
    process.exitCode = 1;
  }
}

// ---- dates ----
test('formatFormDate', () => assert.equal(formatFormDate('2026-08-10'), '10 Aug 2026'));
test('mondayOf handles Sunday and midweek', () => {
  assert.equal(mondayOf('2026-08-10'), '2026-08-10'); // Monday
  assert.equal(mondayOf('2026-08-12'), '2026-08-10'); // Wednesday
  assert.equal(mondayOf('2026-08-16'), '2026-08-10'); // Sunday belongs to the previous Monday
});
test('week numbers match the real internship (start Mon 10 Aug 2026)', () => {
  assert.equal(weekNumberFor('2026-08-10', '2026-08-14'), 1);
  assert.equal(weekNumberFor('2026-08-10', '2026-08-17'), 2);
  assert.equal(weekNumberFor('2026-08-10', '2026-09-04'), 4);
  assert.equal(weekNumberFor('2026-08-10', '2026-09-07'), 5);
});
test('mid-week start only lists days from the start date', () => {
  const w = weekRange('2026-08-12', 1, 1); // starts Wednesday
  assert.deepEqual(w.workdays, ['2026-08-12', '2026-08-13', '2026-08-14']);
});
test('addMonths clamps month ends', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(internshipEnd('2026-08-10', 6), '2027-02-09');
});
test('allWeeks length equals totalWeeks', () => {
  assert.equal(allWeeks('2026-08-10', 6).length, totalWeeks('2026-08-10', 6));
});
test('isValidISO', () => {
  assert.ok(isValidISO('2026-02-28'));
  assert.ok(!isValidISO('2026-02-30'));
  assert.ok(!isValidISO('10/08/2026'));
});

// ---- text ----
test('basicCleanup capitalises and punctuates', () => {
  assert.equal(basicCleanup('attended a meeting  today ,then left'), 'Attended a meeting today, then left.');
});
test('composeFromAnswers skips empty answers', () => {
  assert.equal(composeFromAnswers({ qWork: 'fixed router', qProblems: '', qLearned: 'learned L3 switching' }), 'Fixed router.\nLearned L3 switching.');
});
test('toParagraphs / wordCount', () => {
  assert.deepEqual(toParagraphs('a\n\n b \n'), ['a', 'b']);
  assert.equal(wordCount('  one two  three '), 3);
});
test('confidentialityWarnings', () => {
  assert.deepEqual(confidentialityWarnings('Configured router 192.168.1.1 password admin'), ['an IP address', 'a password / key / token']);
  assert.deepEqual(confidentialityWarnings('Attended a meeting'), []);
});

// ---- pdf layout ----
test('blank week = 2 pages like the SLIIT template', () => {
  const { pages, commentsOnOwnPage } = paginate(blankWeek.rows);
  assert.equal(pages.length, 2);
  assert.equal(commentsOnOwnPage, false);
  assert.equal(pages[0].rows.length, 2);
  assert.equal(pages[1].rows.length, 3);
});
test('empty rows keep the 1.9in template height', () => {
  assert.equal(estimateRowHeight({ dateLabel: '', lines: [], images: [] }), 1.9);
});
test('sample week fits 2 pages, stress week grows', () => {
  assert.equal(paginate(sampleWeek.rows).pages.length, 2);
  assert.ok(paginate(stressWeek.rows).pages.length >= 2);
});
test('HTML contains logo, labels and all dates', () => {
  const html = buildFormHtml(sampleWeek);
  for (const needle of ['data:image/jpeg;base64', 'Faculty of Computing', 'Form I – 3A', 'INTERN’S DAILY DIARY', '17 Aug 2026', '21 Aug 2026', 'SUPERVISOR COMMENTS FOR THE WEEK']) {
    assert.ok(html.includes(needle), `missing ${needle}`);
  }
});
test('HTML escapes user text', () => {
  const html = buildFormHtml({ ...blankWeek, rows: [{ dateLabel: '1 Sep 2026', lines: ['<script>alert(1)</script> & more'], images: [] }] });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
});

console.log(`\n${passed} tests passed${process.exitCode ? ' (some FAILED)' : ''}`);
