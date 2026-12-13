// Offline Sri Lankan Public, Bank & Full Moon Poya Holiday presets (pure TypeScript, unit-tested).
// 2025, 2026 & 2027 dates follow official Government of Sri Lanka Gazette / Central Bank calendars
// (including 2026's extra Adhi Poson Poya & Vesak/May Day overlap, and 2027 Gazette No. 2493/05).
// Years outside 2025-2027 fall back to fixed national holidays + astronomical full-moon Poya estimation.

import { addDays, parseISO } from './dates';

export interface SriLankanHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  isPoya: boolean;
  /** True when estimated astronomically (for years not yet officially gazetted). */
  approximate?: boolean;
}

type RawEntry = [name: string, isPoya: boolean];

const GAZETTED_HOLIDAYS: Record<string, RawEntry> = {
  // ---------------- 2025 (Official Central Bank / Gazette) ----------------
  '2025-01-13': ['Duruthu Full Moon Poya Day', true],
  '2025-01-14': ['Tamil Thai Pongal Day', false],
  '2025-02-04': ['Independence Day', false],
  '2025-02-12': ['Navam Full Moon Poya Day', true],
  '2025-02-26': ['Maha Sivarathri Day', false],
  '2025-03-13': ['Medin Full Moon Poya Day', true],
  '2025-03-31': ['Id-Ul-Fitr (Ramazan Festival Day)', false],
  '2025-04-12': ['Bak Full Moon Poya Day', true],
  '2025-04-13': ['Day prior to Sinhala & Tamil New Year Day', false],
  '2025-04-14': ['Sinhala & Tamil New Year Day', false],
  '2025-04-18': ['Good Friday', false],
  '2025-05-01': ['May Day (International Workers’ Day)', false],
  '2025-05-12': ['Vesak Full Moon Poya Day', true],
  '2025-05-13': ['Day following Vesak Full Moon Poya Day', false],
  '2025-06-07': ['Id-Ul-Alha (Hadji Festival Day)', false],
  '2025-06-10': ['Poson Full Moon Poya Day', true],
  '2025-07-10': ['Esala Full Moon Poya Day', true],
  '2025-08-08': ['Nikini Full Moon Poya Day', true],
  '2025-09-05': ['Milad-Un-Nabi (Holy Prophet’s Birthday)', false],
  '2025-09-07': ['Binara Full Moon Poya Day', true],
  '2025-10-06': ['Vap Full Moon Poya Day', true],
  '2025-10-20': ['Deepavali Festival Day', false],
  '2025-11-05': ['Il Full Moon Poya Day', true],
  '2025-12-04': ['Unduvap Full Moon Poya Day', true],
  '2025-12-25': ['Christmas Day', false],

  // ---------------- 2026 (Official Gazette — 13 Poya days incl. Adhi Poson) ----------------
  '2026-01-03': ['Duruthu Full Moon Poya Day', true],
  '2026-01-15': ['Tamil Thai Pongal Day', false],
  '2026-02-01': ['Navam Full Moon Poya Day', true],
  '2026-02-04': ['Independence Day', false],
  '2026-02-15': ['Maha Sivarathri Day', false],
  '2026-03-02': ['Medin Full Moon Poya Day', true],
  '2026-03-21': ['Id-Ul-Fitr (Ramazan Festival Day)', false],
  '2026-04-01': ['Bak Full Moon Poya Day', true],
  '2026-04-03': ['Good Friday', false],
  '2026-04-13': ['Day prior to Sinhala & Tamil New Year Day', false],
  '2026-04-14': ['Sinhala & Tamil New Year Day', false],
  '2026-05-01': ['Vesak Full Moon Poya Day & May Day', true],
  '2026-05-02': ['Day following Vesak Full Moon Poya Day', false],
  '2026-05-28': ['Id-Ul-Alha (Hadji Festival Day)', false],
  '2026-05-30': ['Adhi Poson Full Moon Poya Day', true],
  '2026-06-29': ['Poson Full Moon Poya Day', true],
  '2026-07-29': ['Esala Full Moon Poya Day', true],
  '2026-08-26': ['Milad-Un-Nabi (Holy Prophet’s Birthday)', false],
  '2026-08-27': ['Nikini Full Moon Poya Day', true],
  '2026-09-26': ['Binara Full Moon Poya Day', true],
  '2026-10-25': ['Vap Full Moon Poya Day', true],
  '2026-11-08': ['Deepavali Festival Day', false],
  '2026-11-24': ['Il Full Moon Poya Day', true],
  '2026-12-23': ['Unduvap Full Moon Poya Day', true],
  '2026-12-25': ['Christmas Day', false],

  // ---------------- 2027 (Official Gazette Extraordinary No. 2493/05) ----------------
  '2027-01-15': ['Tamil Thai Pongal Day', false],
  '2027-01-22': ['Duruthu Full Moon Poya Day', true],
  '2027-02-04': ['Independence Day', false],
  '2027-02-20': ['Navam Full Moon Poya Day', true],
  '2027-03-06': ['Maha Sivarathri Day', false],
  '2027-03-10': ['Id-Ul-Fitr (Ramazan Festival Day)', false],
  '2027-03-22': ['Medin Full Moon Poya Day', true],
  '2027-03-26': ['Good Friday', false],
  '2027-04-13': ['Day prior to Sinhala & Tamil New Year Day', false],
  '2027-04-14': ['Sinhala & Tamil New Year Day', false],
  '2027-04-20': ['Bak Full Moon Poya Day', true],
  '2027-05-01': ['May Day (International Workers’ Day)', false],
  '2027-05-17': ['Id-Ul-Alha (Hadji Festival Day)', false],
  '2027-05-19': ['Vesak Full Moon Poya Day', true],
  '2027-05-20': ['Day following Vesak Full Moon Poya Day', false],
  '2027-06-18': ['Poson Full Moon Poya Day', true],
  '2027-07-18': ['Esala Full Moon Poya Day', true],
  '2027-08-15': ['Milad-Un-Nabi (Holy Prophet’s Birthday)', false],
  '2027-08-16': ['Nikini Full Moon Poya Day', true],
  '2027-09-15': ['Binara Full Moon Poya Day', true],
  '2027-10-15': ['Vap Full Moon Poya Day', true],
  '2027-10-28': ['Deepavali Festival Day', false],
  '2027-11-13': ['Il Full Moon Poya Day', true],
  '2027-12-13': ['Unduvap Full Moon Poya Day', true],
  '2027-12-25': ['Christmas Day', false],
};

const GAZETTED_YEARS = new Set([2025, 2026, 2027]);

const FIXED_ANNUAL: Record<string, string> = {
  '01-14': 'Tamil Thai Pongal Day',
  '02-04': 'Independence Day',
  '04-13': 'Day prior to Sinhala & Tamil New Year Day',
  '04-14': 'Sinhala & Tamil New Year Day',
  '05-01': 'May Day (International Workers’ Day)',
  '12-25': 'Christmas Day',
};

const POYA_NAMES = [
  'Duruthu Full Moon Poya Day',
  'Navam Full Moon Poya Day',
  'Medin Full Moon Poya Day',
  'Bak Full Moon Poya Day',
  'Vesak Full Moon Poya Day',
  'Poson Full Moon Poya Day',
  'Esala Full Moon Poya Day',
  'Nikini Full Moon Poya Day',
  'Binara Full Moon Poya Day',
  'Vap Full Moon Poya Day',
  'Il Full Moon Poya Day',
  'Unduvap Full Moon Poya Day',
];

// Reference full moon epoch: 2026-01-03 10:03 UTC (~15:33 IST) and mean synodic month (days)
const FULL_MOON_REF_UTC_MS = Date.UTC(2026, 0, 3, 10, 3, 0);
const SYNODIC_MONTH_MS = 29.530588853 * 86400000;
const IST_OFFSET_MS = 5.5 * 3600000;

function estimateApproxPoya(iso: string): SriLankanHoliday | null {
  const [y, m, d] = iso.split('-').map(Number);
  // Check noon IST on the candidate date against nearest mean full moon
  const noonUtcMs = Date.UTC(y, m - 1, d, 12, 0, 0) - IST_OFFSET_MS;
  const cycles = Math.round((noonUtcMs - FULL_MOON_REF_UTC_MS) / SYNODIC_MONTH_MS);
  const fullMoonIst = new Date(FULL_MOON_REF_UTC_MS + cycles * SYNODIC_MONTH_MS + IST_OFFSET_MS);
  const fmIso = `${fullMoonIst.getUTCFullYear()}-${String(fullMoonIst.getUTCMonth() + 1).padStart(2, '0')}-${String(fullMoonIst.getUTCDate()).padStart(2, '0')}`;
  if (fmIso !== iso) return null;
  const name = POYA_NAMES[(m - 1) % 12] ?? 'Full Moon Poya Day';
  return { date: iso, name, isPoya: true, approximate: true };
}

/** Returns the Sri Lankan public or Full Moon Poya holiday for `iso` (YYYY-MM-DD), or null if none. */
export function getSriLankanHoliday(iso: string): SriLankanHoliday | null {
  const exact = GAZETTED_HOLIDAYS[iso];
  if (exact) {
    return { date: iso, name: exact[0], isPoya: exact[1] };
  }
  const year = parseISO(iso).getFullYear();
  if (GAZETTED_YEARS.has(year)) return null;

  // Fallback for 2028+ / earlier years
  const mmdd = iso.slice(5);
  const fixed = FIXED_ANNUAL[mmdd];
  const poya = estimateApproxPoya(iso);
  if (fixed && poya) {
    return { date: iso, name: `${poya.name} & ${fixed}`, isPoya: true, approximate: true };
  }
  if (fixed) return { date: iso, name: fixed, isPoya: false };
  if (poya) return poya;
  return null;
}

/** Formats a clean, formal diary entry line for Form I-3A when logging a Sri Lankan holiday. */
export function formatHolidayDiaryText(holiday: SriLankanHoliday): string {
  return `Public holiday — ${holiday.name}.`;
}

/** Lists all Sri Lankan holidays in [fromISO, toISO] inclusive. */
export function listHolidaysInRange(fromISO: string, toISO: string): SriLankanHoliday[] {
  const out: SriLankanHoliday[] = [];
  for (let d = fromISO; d <= toISO; d = addDays(d, 1)) {
    const h = getSriLankanHoliday(d);
    if (h) out.push(h);
  }
  return out;
}
