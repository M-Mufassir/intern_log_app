// Pure date helpers (no React Native imports) so they can be unit-tested with `npm test`.
// All dates are handled as ISO strings "YYYY-MM-DD" in LOCAL time to avoid timezone shifts.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO(now: Date = new Date()): string {
  return toISO(now);
}

export function addDays(iso: string, days: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** "10 Aug 2026" - the format used inside the DATE column of Form I-3A. */
export function formatFormDate(iso: string): string {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Mon, 10 Aug" - used in the app UI. */
export function formatShort(iso: string): string {
  const d = parseISO(iso);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** 0 = Sunday ... 6 = Saturday */
export function weekdayIndex(iso: string): number {
  return parseISO(iso).getDay();
}

export function isWeekend(iso: string): boolean {
  const w = weekdayIndex(iso);
  return w === 0 || w === 6;
}

/** Monday of the week that contains `iso`. */
export function mondayOf(iso: string): string {
  const w = weekdayIndex(iso); // 0..6
  const diff = w === 0 ? -6 : 1 - w;
  return addDays(iso, diff);
}

/** Add whole calendar months (clamped to month length). */
export function addMonths(iso: string, months: number): string {
  const d = parseISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

/** Last day of the internship (inclusive). */
export function internshipEnd(startISO: string, durationMonths: number): string {
  return addDays(addMonths(startISO, durationMonths), -1);
}

/** Week number (1-based). Week 1 is the Mon-Sun week containing the start date. */
export function weekNumberFor(startISO: string, dateISO: string): number {
  const first = parseISO(mondayOf(startISO)).getTime();
  const cur = parseISO(mondayOf(dateISO)).getTime();
  return Math.floor(Math.round((cur - first) / 86400000) / 7) + 1;
}

export function totalWeeks(startISO: string, durationMonths: number): number {
  return weekNumberFor(startISO, internshipEnd(startISO, durationMonths));
}

export interface WeekRange {
  weekNumber: number;
  monday: string;
  friday: string;
  /** Mon-Fri days that fall inside the internship period */
  workdays: string[];
  label: string; // "10 Aug - 14 Aug 2026"
}

export function weekRange(startISO: string, durationMonths: number, weekNumber: number): WeekRange {
  const monday = addDays(mondayOf(startISO), (weekNumber - 1) * 7);
  const end = internshipEnd(startISO, durationMonths);
  const workdays: string[] = [];
  for (let i = 0; i < 5; i++) {
    const day = addDays(monday, i);
    if (day >= startISO && day <= end) workdays.push(day);
  }
  const friday = addDays(monday, 4);
  const a = parseISO(monday);
  const b = parseISO(friday);
  const label = `${a.getDate()} ${MONTHS[a.getMonth()]} - ${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
  return { weekNumber, monday, friday, workdays, label };
}

export function allWeeks(startISO: string, durationMonths: number): WeekRange[] {
  const n = totalWeeks(startISO, durationMonths);
  return Array.from({ length: n }, (_, i) => weekRange(startISO, durationMonths, i + 1));
}

/** Validates "YYYY-MM-DD" and that it is a real calendar date. */
export function isValidISO(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return toISO(parseISO(iso)) === iso;
}
