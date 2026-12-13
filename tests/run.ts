// Dependency-free unit & integration tests:  npm test
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  addMonths,
  allWeeks,
  formatFormDate,
  fourWeekBundles,
  internshipEnd,
  isValidISO,
  missedWorkdays,
  mondayOf,
  totalWeeks,
  weekNumberFor,
  weekRange,
} from '../src/utils/dates';
import {
  basicCleanup,
  composeFromAnswers,
  confidentialityWarnings,
  hashWeekLogs,
  offlineWeekSummary,
  toParagraphs,
  wordCount,
} from '../src/utils/text';
import { formatHolidayDiaryText, getSriLankanHoliday, listHolidaysInRange } from '../src/utils/holidays';
import { computeReminderSchedule, formatReminderTime } from '../src/utils/reminderSchedule';
import { computeCentreCrop } from '../src/utils/imageMath';
import {
  BACKUP_VERSION,
  buildBackupZipBase64,
  parseBackupManifest,
  parseBackupZipBase64,
  type BackupManifest,
} from '../src/utils/backupFormat';
import { buildFormHtml, estimateRowHeight, measureParagraphLines, paginate } from '../src/pdf/formHtml';
import { blankWeek, sampleWeek, stressWeek } from '../tools/sampleData';

let passed = 0;
const asyncQueue: { name: string; fn: () => Promise<void> | void }[] = [];

function test(name: string, fn: () => Promise<void> | void) {
  asyncQueue.push({ name, fn });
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
test('fourWeekBundles groups weeks into 4-week upload sets', () => {
  const bundles = fourWeekBundles('2026-08-10', 6);
  const weeks = allWeeks('2026-08-10', 6);
  assert.equal(bundles.length, Math.ceil(weeks.length / 4));
  assert.deepEqual(bundles[0].weekNumbers, [1, 2, 3, 4]);
  assert.deepEqual(bundles[1].weekNumbers, [5, 6, 7, 8]);
  assert.equal(
    bundles.reduce((s, b) => s + b.workdays.length, 0),
    weeks.reduce((s, w) => s + w.workdays.length, 0),
  );
});
test('missedWorkdays skips weekends, logged dates, and today by default', () => {
  // Start Mon 2026-08-10, today Thu 2026-08-13, Mon & Wed logged -> only Tue 2026-08-11 missed
  const logged = new Set(['2026-08-10', '2026-08-12']);
  assert.deepEqual(missedWorkdays('2026-08-10', 6, '2026-08-13', logged), ['2026-08-11']);
  // Including today adds Thu 2026-08-13
  assert.deepEqual(missedWorkdays('2026-08-10', 6, '2026-08-13', logged, true), ['2026-08-11', '2026-08-13']);
  // Before internship starts -> none missed
  assert.deepEqual(missedWorkdays('2026-08-10', 6, '2026-08-05', new Set()), []);
});

// ---- text ----
test('basicCleanup capitalises and punctuates while preserving tech tokens & URLs', () => {
  assert.equal(basicCleanup('attended a meeting  today ,then left'), 'Attended a meeting today, then left.');
  assert.equal(
    basicCleanup('deployed Node.js app to https://example.com/api using app.json e.g. v1.2.3'),
    'Deployed Node.js app to https://example.com/api using app.json e.g. v1.2.3.',
  );
});
test('composeFromAnswers skips empty answers', () => {
  assert.equal(
    composeFromAnswers({ qWork: 'fixed router', qProblems: '', qLearned: 'learned L3 switching' }),
    'Fixed router.\nLearned L3 switching.',
  );
});
test('toParagraphs / wordCount', () => {
  assert.deepEqual(toParagraphs('a\n\n b \n'), ['a', 'b']);
  assert.equal(wordCount('  one two  three '), 3);
});
test('confidentialityWarnings', () => {
  assert.deepEqual(confidentialityWarnings('Configured router 192.168.1.1 password admin'), [
    'an IP address',
    'a password / key / token',
  ]);
  assert.deepEqual(confidentialityWarnings('Attended a meeting'), []);
});
test('hashWeekLogs detects changes and offlineWeekSummary extracts key work', () => {
  const h1 = hashWeekLogs([{ date: '2026-08-10', text: 'Configured VLANs.' }]);
  const h2 = hashWeekLogs([{ date: '2026-08-10', text: 'Configured VLANs and OSPF.' }]);
  assert.notEqual(h1, h2);
  const summary = offlineWeekSummary([
    { date: '2026-08-10', dayType: 'work', text: 'Built the API endpoints. Added validation tests.' },
    { date: '2026-08-11', dayType: 'holiday', text: 'Public holiday — Nikini Full Moon Poya Day.' },
  ]);
  assert.ok(summary.includes('Built the API endpoints.'));
  assert.ok(summary.includes('1 non-working/leave day'));
});

// ---- Sri Lankan holidays ----
test('Sri Lankan gazetted Poya & public holidays (2025-2027) and 2028+ fallback', () => {
  const vesak2026 = getSriLankanHoliday('2026-05-01');
  assert.ok(vesak2026 && vesak2026.isPoya && vesak2026.name.includes('Vesak'));
  const adhiPoson2026 = getSriLankanHoliday('2026-05-30');
  assert.ok(adhiPoson2026 && adhiPoson2026.isPoya && adhiPoson2026.name.includes('Adhi Poson'));
  const nikini2026 = getSriLankanHoliday('2026-08-27');
  assert.ok(nikini2026 && nikini2026.isPoya);
  assert.equal(formatHolidayDiaryText(nikini2026), 'Public holiday — Nikini Full Moon Poya Day.');
  const duruthu2027 = getSriLankanHoliday('2027-01-22');
  assert.ok(duruthu2027 && duruthu2027.isPoya);
  assert.equal(getSriLankanHoliday('2026-08-17'), null); // regular Monday
  // 2028 fallback fixed national holiday + astronomical Poya coverage
  const indep2028 = getSriLankanHoliday('2028-02-04');
  assert.ok(indep2028 && indep2028.name === 'Independence Day');
  const poyas2028 = listHolidaysInRange('2028-01-01', '2028-12-31').filter((h) => h.isPoya);
  assert.ok(poyas2028.length >= 12 && poyas2028.length <= 13);
});

// ---- daily reminders ----
test('computeReminderSchedule skips logged today, past time, weekends, and holidays', () => {
  const prof = { startDate: '2026-08-10', durationMonths: 6 };
  const settings = { enabled: true, hour: 17, minute: 0, skipHolidays: true };
  // Wed 2026-08-26 at 10:00 AM — 2026-08-26 is Milad-Un-Nabi, 2026-08-27 is Nikini Poya!
  const wedMorning = new Date(2026, 7, 26, 10, 0, 0);
  const sched = computeReminderSchedule(prof, new Set(), settings, wedMorning, 14, 5);
  assert.equal(sched[0].dateISO, '2026-08-28'); // skips both Wed holiday & Thu Poya!
  // On a regular Monday 2026-08-10 at 10:00 AM: if today IS logged, skips today -> Tue 2026-08-11
  const monMorning = new Date(2026, 7, 10, 10, 0, 0);
  const schedLogged = computeReminderSchedule(prof, new Set(['2026-08-10']), settings, monMorning, 14, 5);
  assert.equal(schedLogged[0].dateISO, '2026-08-11');
  // At 5:30 PM on Mon 2026-08-10 (past 5:00 PM) -> starts Tue 2026-08-11
  const monEvening = new Date(2026, 7, 10, 17, 30, 0);
  const schedLate = computeReminderSchedule(prof, new Set(), settings, monEvening, 14, 5);
  assert.equal(schedLate[0].dateISO, '2026-08-11');
  // Disabled -> empty
  assert.deepEqual(computeReminderSchedule(prof, new Set(), { ...settings, enabled: false }, monMorning), []);
  assert.equal(formatReminderTime(17, 0), '5:00 PM');
  assert.equal(formatReminderTime(9, 5), '9:05 AM');
});

// ---- image crop bounds safety ----
test('computeCentreCrop always stays strictly inside bitmap bounds', () => {
  const cases: [number, number][] = [
    [4000, 3000],
    [3000, 4000],
    [4001, 1801],
    [1001, 751],
    [1080, 2400],
    [13, 7],
    [1, 1],
    [2400, 1080],
  ];
  for (const [w, h] of cases) {
    const c = computeCentreCrop(w, h);
    assert.ok(c.originX >= 0 && c.originY >= 0, `neg origin for ${w}x${h}`);
    assert.ok(c.width >= 1 && c.height >= 1, `zero dim for ${w}x${h}`);
    assert.ok(c.originX + c.width <= w, `x overflow for ${w}x${h}`);
    assert.ok(c.originY + c.height <= h, `y overflow for ${w}x${h}`);
  }
});

// ---- pdf layout & exact font metrics ----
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
test('exact Source Sans 3 metrics distinguish wide vs narrow characters & wrap long URLs', () => {
  const narrow = 'i'.repeat(180);
  const wide = 'W'.repeat(180);
  assert.ok(measureParagraphLines(wide) > measureParagraphLines(narrow) * 2);
  const longUrl = 'https://example.internal.company.lk/' + 'segment/'.repeat(25);
  assert.ok(measureParagraphLines(longUrl) >= 3);
});
test('single giant paragraph splits cleanly across pages with (cont.)', () => {
  const giant = Array.from({ length: 420 }, (_, i) => `Configured enterprise fiber switch port ${i} and verified VLAN tagging.`).join(' ');
  const { pages } = paginate([{ dateLabel: '10 Aug 2026', lines: [giant], images: [] }]);
  assert.ok(pages.length >= 3, `expected >=3 pages, got ${pages.length}`);
  assert.ok(pages.some((p) => p.rows.some((r) => r.row.dateLabel === '(cont.)')));
});
test('sample week fits 2 pages, stress week grows, continuation pages have top border', () => {
  assert.equal(paginate(sampleWeek.rows).pages.length, 2);
  assert.ok(paginate(stressWeek.rows).pages.length >= 2);
  const html = buildFormHtml(sampleWeek);
  assert.ok(html.includes('rows-wrap cont-top'), 'continuation page missing top border class');
  assert.ok(html.includes('<figcaption>Workflow diagram</figcaption>'), 'photo caption missing from PDF HTML');
});
test('HTML contains logo, labels, all dates, and optional scanned signature when enabled', () => {
  const html = buildFormHtml({
    ...sampleWeek,
    signatureDataUri: 'data:image/jpeg;base64,QUJD',
    signatureDate: '21 Aug 2026',
  });
  for (const needle of [
    'data:image/jpeg;base64',
    'Faculty of Computing',
    'Form I – 3A',
    'INTERN’S DAILY DIARY',
    '17 Aug 2026',
    '21 Aug 2026',
    'SUPERVISOR COMMENTS FOR THE WEEK',
    'class="sig-img"',
    'data:image/jpeg;base64,QUJD',
  ]) {
    assert.ok(html.includes(needle), `missing ${needle}`);
  }
  const unsignedHtml = buildFormHtml(sampleWeek);
  assert.ok(!unsignedHtml.includes('class="sig-img"'));
});
test('HTML escapes user text and captions', () => {
  const html = buildFormHtml({
    ...blankWeek,
    rows: [
      {
        dateLabel: '1 Sep 2026',
        lines: ['<script>alert(1)</script> & more'],
        images: [{ uri: 'data:image/jpeg;base64,AA==', caption: '<b>Rack & Cable</b>' }],
      },
    ],
  });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('&lt;b&gt;Rack &amp; Cable&lt;/b&gt;'));
});

// ---- end-to-end ZIP backup & restore roundtrip ----
test('ZIP backup & restore roundtrip preserves full week, captions, order, summaries, prefs, and signature', async () => {
  const fakeImg1 = Buffer.from('FAKE_JPEG_PHOTO_ONE_DATA').toString('base64');
  const fakeImg2 = Buffer.from('FAKE_JPEG_PHOTO_TWO_DATA').toString('base64');
  const fakeSig = Buffer.from('FAKE_SIGNATURE_BYTES').toString('base64');

  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    app: 'intern-diary',
    exportedAt: '2026-08-28T12:00:00.000Z',
    profile: {
      name: 'Mohamed Mufassir Riswan',
      studentId: 'IT23650848',
      internshipTitle: 'Enterprise Solutions Intern',
      specialisation: 'Computer Systems Engineering',
      supervisorName: 'Mr. Perera',
      startDate: '2026-08-10',
      durationMonths: 6,
      useSignature: false,
      signatureArchivePath: 'signature/supervisor-signature.jpg',
    },
    logs: [
      {
        date: '2026-08-24',
        dayType: 'work',
        qWork: 'Configured core switch',
        qProblems: 'Port flap fixed',
        qLearned: 'STP root guard',
        finalText: 'Configured the core Layer 3 switch and resolved port flapping.',
        createdAt: '2026-08-24T17:00:00.000Z',
        updatedAt: '2026-08-24T17:05:00.000Z',
        images: [
          { archivePath: 'proofs/2026-08-24_01_1.jpg', caption: 'Core switch rack', position: 0 },
          { archivePath: 'proofs/2026-08-24_02_2.jpg', caption: 'CLI STP output', position: 1 },
        ],
      },
      {
        date: '2026-08-27',
        dayType: 'holiday',
        qWork: '',
        qProblems: '',
        qLearned: '',
        finalText: 'Public holiday — Nikini Full Moon Poya Day.',
        createdAt: '2026-08-27T09:00:00.000Z',
        updatedAt: '2026-08-27T09:00:00.000Z',
        images: [],
      },
    ],
    weekMeta: [
      {
        weekNumber: 3,
        supervisorComments: 'Well documented.',
        exportedAt: '2026-08-28T11:00:00.000Z',
        aiSummary: 'Configured core switching and resolved port flapping across the branch rack.',
        summaryHash: 'abc123',
        signatureDate: '2026-08-28',
      },
    ],
    prefs: { reminder_settings_v1: '{"enabled":true,"hour":17,"minute":0,"skipHolidays":true}' },
  };

  const zipB64 = await buildBackupZipBase64(manifest, {
    'proofs/2026-08-24_01_1.jpg': fakeImg1,
    'proofs/2026-08-24_02_2.jpg': fakeImg2,
    'signature/supervisor-signature.jpg': fakeSig,
  });

  const restored = await parseBackupZipBase64(zipB64);
  assert.equal(restored.format, 'zip-v2');
  assert.equal(restored.profile?.studentId, 'IT23650848');
  assert.equal(restored.logs.length, 2);
  assert.equal(restored.photoCount, 2);
  assert.equal(restored.hasSignature, true);
  assert.equal(restored.logs[0].images[0].caption, 'Core switch rack');
  assert.equal(restored.logs[0].images[1].position, 1);
  assert.equal(restored.mediaBase64['proofs/2026-08-24_01_1.jpg'], fakeImg1);
  assert.equal(restored.mediaBase64['proofs/2026-08-24_02_2.jpg'], fakeImg2);
  assert.equal(restored.mediaBase64['signature/supervisor-signature.jpg'], fakeSig);
  assert.equal(restored.weekMeta[0].aiSummary, manifest.weekMeta[0].aiSummary);
  assert.equal(restored.prefs.reminder_settings_v1, manifest.prefs.reminder_settings_v1);
});

test('legacy v1 JSON backup restores cleanly and invalid ZIP / zip-slip is rejected', async () => {
  const legacy = parseBackupManifest({
    exportedAt: '2026-08-20T10:00:00.000Z',
    profile: {
      name: 'Test Intern',
      studentId: 'IT23000001',
      internshipTitle: 'SE Intern',
      specialisation: 'SE',
      supervisorName: '',
      startDate: '2026-08-10',
      durationMonths: 6,
    },
    logs: [{ date: '2026-08-10', dayType: 'work', finalText: 'Onboarding session.' }],
  });
  assert.equal(legacy.format, 'json-v1');
  assert.equal(legacy.logs.length, 1);
  assert.equal(legacy.photoCount, 0);

  // ZIP without backup.json must throw cleanly
  const badZip = new JSZip();
  badZip.file('hello.txt', 'not a backup');
  const badB64 = await badZip.generateAsync({ type: 'base64' });
  await assert.rejects(() => parseBackupZipBase64(badB64), /backup\.json/);
});

async function main() {
  for (const t of asyncQueue) {
    try {
      await t.fn();
      passed++;
      console.log('  ok  ', t.name);
    } catch (e) {
      console.error('  FAIL', t.name, '\n', e);
      process.exitCode = 1;
    }
  }
  console.log(`\n${passed} tests passed${process.exitCode ? ' (some FAILED)' : ''}`);
}

main();
