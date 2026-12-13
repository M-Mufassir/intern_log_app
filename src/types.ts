export type DayType = 'work' | 'holiday' | 'leave' | 'sick' | 'exam' | 'other';

export interface Profile {
  name: string;
  studentId: string;
  internshipTitle: string;
  specialisation: string;
  supervisorName: string;
  /** ISO date (YYYY-MM-DD) of the first internship day */
  startDate: string;
  durationMonths: number;
  /** Optional scanned supervisor signature file:// URI stored locally */
  signatureUri?: string;
  /** Optional default toggle for placing scanned signature in PDF (OFF by default) */
  useSignature?: boolean;
}

export interface ProofImage {
  id: number;
  logId: number;
  /** file:// URI inside the app's private document folder */
  uri: string;
  caption: string;
  position: number;
}

export interface DailyLog {
  id: number;
  /** ISO date YYYY-MM-DD (unique per day) */
  date: string;
  dayType: DayType;
  /** Guided question 1: what did you work on? (rough notes) */
  qWork: string;
  /** Guided question 2: problems met and how they were solved */
  qProblems: string;
  /** Guided question 3: what did you learn / which tools or people were involved */
  qLearned: string;
  /** Final, proof-read text that goes into the form (editable) */
  finalText: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyLogWithImages extends DailyLog {
  images: ProofImage[];
}

export interface WeekMeta {
  weekNumber: number;
  supervisorComments: string;
  exportedAt: string | null;
  aiSummary: string;
  summaryHash: string;
  signatureDate: string;
}

export interface ReminderSettings {
  enabled: boolean;
  /** Local 24-hour clock hour (0-23), default 17 (5:00 PM) */
  hour: number;
  /** Minute (0-59), default 0 */
  minute: number;
  /** Skip Sri Lankan public/Poya holidays when scheduling daily reminders */
  skipHolidays: boolean;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  hour: 17,
  minute: 0,
  skipHolidays: true,
};

/** One proof photo embedded in the PDF form, with optional caption. */
export interface FormImage {
  uri: string;
  caption?: string;
}

/** One row of the weekly table, ready for the PDF generator. */
export interface FormRow {
  /** Display date such as "10 Aug 2026" */
  dateLabel: string;
  /** Paragraphs shown in the DETAILS cell */
  lines: string[];
  /** Base64 data URIs (or FormImage objects with captions) for proof photos */
  images: (string | FormImage)[];
}

/** Everything the PDF generator needs for one weekly form. */
export interface WeekFormData {
  name: string;
  studentId: string;
  internshipTitle: string;
  specialisation: string;
  supervisorName: string;
  rows: FormRow[];
  supervisorComments: string;
  /** Optional scanned supervisor signature data URI (opt-in only) */
  signatureDataUri?: string | null;
  /** Optional signature date text printed in the Date box (e.g. "21 Aug 2026") */
  signatureDate?: string;
}

export const DAY_TYPE_LABEL: Record<DayType, string> = {
  work: 'Work day',
  holiday: 'Public holiday',
  leave: 'Leave',
  sick: 'Sick leave',
  exam: 'Exam day',
  other: 'Other',
};

/** Default one-line text used when a day has no work to describe. */
export const DAY_TYPE_PRESET: Partial<Record<DayType, string>> = {
  holiday: 'Public holiday.',
  leave: 'On leave.',
  sick: 'Sick leave.',
  exam: 'University examination day.',
};
