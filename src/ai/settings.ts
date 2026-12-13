import * as SecureStore from 'expo-secure-store';

export type AiProvider = 'gemini' | 'proxy';

export interface AiSettings {
  provider: AiProvider;
  /** The intern's OWN free Google AI Studio key (stored encrypted on the phone) */
  apiKey: string;
  /** Model alias; "gemini-flash-latest" always points at Google's current Flash model */
  model: string;
  /** Optional: URL of the Cloudflare Worker in backend/ai-proxy (provider = 'proxy') */
  proxyUrl: string;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-flash-latest',
  proxyUrl: '',
};

const KEY = 'ai-settings-v1';

export async function loadAiSettings(): Promise<AiSettings> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    return { ...DEFAULT_AI_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export async function saveAiSettings(s: AiSettings): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(s));
}

export function isAiConfigured(s: AiSettings): boolean {
  return s.provider === 'proxy' ? !!s.proxyUrl.trim() : !!s.apiKey.trim();
}
