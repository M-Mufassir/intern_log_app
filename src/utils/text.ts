// Pure text helpers (no React Native imports) - unit-tested in tests/run.ts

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
 * It does NOT fix spelling or grammar - that needs the AI helper.
 */
export function basicCleanup(input: string): string {
  let s = input.replace(/[ \t]+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/([,.;:!?])(?=[A-Za-z])/g, '$1 ');
  s = s
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (!t) return '';
      const sentences = t.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase());
      return /[.!?)]$/.test(sentences) ? sentences : sentences + '.';
    })
    .join('\n');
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
