import { composePrompt, polishPrompt, SUMMARY_SYSTEM_PROMPT, SYSTEM_PROMPT, weekSummaryPrompt } from './prompts';
import type { AiSettings } from './settings';

export interface AiResult {
  text: string;
  questions: string[];
}

export class AiError extends Error {
  constructor(message: string, public readonly kind: 'config' | 'network' | 'quota' | 'bad-response' = 'network') {
    super(message);
  }
}

// If the chosen model name is retired (HTTP 404) these are tried in order.
const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest'];
const REQUEST_TIMEOUT_MS = 25_000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new AiError('AI request timed out. Check your internet connection or use Quick tidy offline.', 'network');
    }
    throw new AiError('No internet connection. You can still write and save your log offline.', 'network');
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(settings: AiSettings, prompt: string, json: boolean, system: string): Promise<string> {
  if (!settings.apiKey.trim()) throw new AiError('Add your free Gemini API key in Settings first.', 'config');
  const models = [settings.model, ...FALLBACK_MODELS.filter((m) => m !== settings.model)];
  let lastErr: AiError | null = null;

  for (const model of models) {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey.trim() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 1024,
            ...(json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      },
    );
    if (res.status === 404) {
      lastErr = new AiError(`Model "${model}" is not available.`, 'bad-response');
      continue; // try next model
    }
    if (res.status === 429) throw new AiError('Free AI limit reached for now. Wait a minute (or until tomorrow) and try again.', 'quota');
    if (res.status === 400 || res.status === 403) {
      throw new AiError('Gemini rejected the request. Check that your API key is correct and active.', 'config');
    }
    if (!res.ok) throw new AiError(`AI service error (${res.status}). Try again later.`, 'network');

    let data: any;
    try {
      data = await res.json();
    } catch {
      throw new AiError('The AI returned an unreadable response. Try again.', 'bad-response');
    }
    const candidate = data?.candidates?.[0];
    const text: string | undefined = candidate?.content?.parts?.map((p: any) => p.text ?? '').join('');
    if (!text) {
      const reason = candidate?.finishReason;
      if (reason === 'SAFETY') {
        throw new AiError('The AI safety filter blocked this entry. Rephrase any sensitive wording and try again.', 'bad-response');
      }
      throw new AiError('The AI returned an empty answer. Try again.', 'bad-response');
    }
    return text;
  }
  throw lastErr ?? new AiError('No Gemini model could be reached.', 'bad-response');
}

async function callProxy(settings: AiSettings, prompt: string, json: boolean, system: string): Promise<string> {
  if (!settings.proxyUrl.trim()) throw new AiError('Set the AI proxy URL in Settings.', 'config');
  const res = await fetchWithTimeout(settings.proxyUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, prompt, json }),
  });
  if (res.status === 429) throw new AiError('Daily AI limit reached. Try again tomorrow.', 'quota');
  if (!res.ok) throw new AiError(`AI proxy error (${res.status}).`, 'network');
  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new AiError('The AI proxy returned an unreadable answer.', 'bad-response');
  }
  if (typeof data?.text !== 'string') throw new AiError('The AI proxy returned an unexpected answer.', 'bad-response');
  return data.text;
}

async function call(settings: AiSettings, prompt: string, json: boolean, system: string = SYSTEM_PROMPT): Promise<string> {
  return settings.provider === 'proxy' ? callProxy(settings, prompt, json, system) : callGemini(settings, prompt, json, system);
}

function parseResult(raw: string): AiResult {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    const obj = JSON.parse(cleaned);
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    const questions = Array.isArray(obj.questions) ? obj.questions.filter((q: unknown) => typeof q === 'string') : [];
    if (text) return { text, questions };
  } catch {
    /* fall through - model answered with plain text */
  }
  return { text: cleaned, questions: [] };
}

/** Builds a full diary entry from the three guided answers. */
export async function composeEntry(
  settings: AiSettings,
  a: { date: string; qWork: string; qProblems: string; qLearned: string },
): Promise<AiResult> {
  return parseResult(await call(settings, composePrompt(a), true));
}

/** Proof-reads / improves text the intern has already written. */
export async function polishText(settings: AiSettings, text: string): Promise<AiResult> {
  return parseResult(await call(settings, polishPrompt(text), true));
}

export async function summariseWeek(settings: AiSettings, entries: { date: string; text: string }[]): Promise<string> {
  const raw = await call(settings, weekSummaryPrompt(entries), false, SUMMARY_SYSTEM_PROMPT);
  return raw.trim();
}
