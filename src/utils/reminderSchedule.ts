// Pure scheduling logic for daily reminders (no React Native imports) so it is unit-tested in tests/run.ts.

import type { Profile, ReminderSettings } from '../types';
import { addDays, internshipEnd, isWeekend, parseISO, todayISO } from './dates';
import { getSriLankanHoliday } from './holidays';

export interface ScheduledReminderItem {
  dateISO: string;
  fireAt: Date;
}

/**
 * Computes the exact future notification trigger timestamps for upcoming unlogged workdays
 * inside the internship window.
 *
 * Key behavior:
 * - If today is already logged, today is skipped (no annoying 5 pm alert!).
 * - If today's reminder time has already passed, starts from tomorrow.
 * - Skips weekends and (optionally) Sri Lankan public/Poya holidays.
 */
export function computeReminderSchedule(
  profile: Pick<Profile, 'startDate' | 'durationMonths'>,
  loggedDates: Set<string>,
  settings: ReminderSettings,
  now: Date = new Date(),
  horizonDays = 28,
  maxCount = 14,
): ScheduledReminderItem[] {
  if (!settings.enabled) return [];

  const today = todayISO(now);
  const end = internshipEnd(profile.startDate, profile.durationMonths);
  const start = today > profile.startDate ? today : profile.startDate;
  if (start > end) return [];

  const items: ScheduledReminderItem[] = [];
  for (let offset = 0; offset < horizonDays && items.length < maxCount; offset++) {
    const iso = addDays(start, offset);
    if (iso > end) break;
    if (isWeekend(iso)) continue;
    if (loggedDates.has(iso)) continue;
    if (settings.skipHolidays && getSriLankanHoliday(iso)) continue;

    const d = parseISO(iso);
    d.setHours(settings.hour, settings.minute, 0, 0);
    if (d.getTime() <= now.getTime() + 15_000) continue; // already passed (or within 15s)

    items.push({ dateISO: iso, fireAt: d });
  }
  return items;
}

export function formatReminderTime(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
}
