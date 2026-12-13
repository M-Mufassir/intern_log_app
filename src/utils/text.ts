// Pure text helpers (no React Native imports) - unit-tested in tests/run.ts
import type { DayType } from '../types';

/** Joins the three guided answers into one editable draft (used when AI is not available). */
export function composeFromAnswers(a: { qWork: string; qProblems: string; qLearned: string }): string {
  return [a.qWork, a.qProblems, a.qLearned]
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => basicCleanup(s))
    .join('\n');
}

/**
 * Offline "poor man's proof-read": tidies spaces, capitalises sentences and ends with a full stop.
 * Preserves URLs, decimals, version numbers, abbreviations (e.g., i.e.) and tech names (Node.js, app.json).
 * It does NOT fix spelling or grammar - that needs the AI helper.
 */
export function basicCleanup(input: string): string {
  // Temporarily protect URLs, emails, and dotted identifiers like Node.js / v1.2 / e.g. / 192.168.1.1
  const tokens: string[] = [];
  const hold = (match: string) => {
    const id = `\u0000T${tokens.length}\u0000`;
    tokens.push(match);
    return id;
  };

  let s = input
    .replace(/https?:\/\/[^\s]+/gi, hold)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, hold)
    .replace(/\b(?:e\.g\.|i\.e\.|etc\.|vs\.)/gi, hold)
    .replace(/\b[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+\b/g, (m) => {
      // Keep technical tokens like Node.js, React.tsx, v1.2.3, 192.168.1.1, app.json,
      // while still allowing sentence joins like "today.Then" (Capitalized word after period with >3 lowercase chars before)
      const parts = m.split('.');
      if (parts.length > 2) return hold(m); // IP, domain, semver
      const [left, right] = parts;
      if (/\d/.test(left) || /\d/.test(right)) return hold(m);
      if (/^(js|ts|tsx|jsx|py|rb|go|rs|java|kt|cs|cpp|c|h|php|html|css|scss|json|xml|yaml|yml|md|sql|sh|apk|pdf|zip|png|jpg|jpeg|svg|csv|docx|xlsx|env|io|com|lk|org|net|dev|app|ai|edu)$/i.test(right)) {
        return hold(m);
      }
      return m;
    });

  s = s
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;!?])(?=[A-Za-z])/g, '$1 ')
    .replace(/\.(?=[A-Za-z])/g, '. ')
    .replace(/:(?=[A-Za-z])/g, ': ');

  s = s
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (!t) return '';
      const sentences = t.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase());
      return /[.!?)]$/.test(sentences) ? sentences : sentences + '.';
    })
    .join('\n');

  s = s.replace(/\u0000T(\d+)\u0000/g, (_m, idx: string) => tokens[Number(idx)] ?? '');
  return s.trim();
}

/** Splits text into paragraphs for the PDF DETAILS cell. */
export function toParagraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Deterministic lightweight fingerprint for detecting when a week's logs changed since its AI summary was generated. */
export function hashWeekLogs(entries: { date: string; text: string }[]): string {
  const canonical = entries
    .map((e) => `${e.date}:${e.text.trim()}`)
    .sort()
    .join('\n');
  let h = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    h ^= canonical.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/**
 * Offline extractive fallback summary for Dashboard week cards when AI is unconfigured or offline.
 * Never invents facts — extracts the opening sentence(s) of logged work days and mentions holidays/leave.
 */
export function offlineWeekSummary(entries: { date: string; dayType: DayType; text: string }[]): string {
  if (!entries.length) return '';
  const workSnippets: string[] = [];
  let nonWorkCount = 0;
  for (const e of entries) {
    const trimmed = e.text.trim();
    if (!trimmed) continue;
    if (e.dayType === 'work') {
      const firstSentence = trimmed.split(/(?<=[.!?])\s+|\n+/)[0]?.trim() ?? '';
      if (firstSentence) workSnippets.push(firstSentence);
    } else {
      nonWorkCount++;
    }
  }
  if (!workSnippets.length) {
    return entries
      .map((e) => e.text.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' ');
  }
  const picked = workSnippets.slice(0, 2).join(' ');
  const clipped = picked.length > 220 ? picked.slice(0, 217).trimEnd() + '…' : picked;
  if (nonWorkCount > 0) {
    return `${clipped} (${nonWorkCount} non-working/leave day${nonWorkCount > 1 ? 's' : ''}.)`;
  }
  return clipped;
}

/**
 * Looks for things interns should NOT send to a free cloud AI (free tiers may use prompts to improve the
 * provider's products). Returns human-readable warnings; empty array = nothing suspicious found.
 */
export function confidentialityWarnings(text: string): string[] {
  const out: string[] = [];
  if (/\b\d{1,3}(\.\d{1,3}){3}\b/.test(text)) out.push('an IP address');
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(text)) out.push('an email address');
  if (/\b(\+?94|0)\d{9}\b/.test(text.replace(/[\s-]/g, ''))) out.push('a phone number');
  if (/\b(password|passwd|pwd|secret|token|api[-_ ]?key)\b/i.test(text)) out.push('a password / key / token');
  return out;
}
