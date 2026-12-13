// OPTIONAL free AI proxy (Cloudflare Workers free plan). Lets a whole batch of interns share ONE Gemini key
// without anyone typing a key into the app.  Deploy:  see README "Optional: shared AI proxy".
//   wrangler secret put GEMINI_API_KEY
//   wrangler deploy
// The app sends { system, prompt, json } and receives { text }.
const MODEL = 'gemini-flash-latest';
const DAILY_LIMIT_PER_IP = 60; // simple per-IP guard (in-memory, resets when the worker restarts)
const hits = new Map();

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('Intern Diary AI proxy', { status: 200 });
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const day = new Date().toISOString().slice(0, 10);
    const key = `${day}:${ip}`;
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > DAILY_LIMIT_PER_IP) return new Response('limit', { status: 429 });

    let body;
    try { body = await request.json(); } catch { return new Response('bad json', { status: 400 }); }
    const { system, prompt, json } = body || {};
    if (typeof prompt !== 'string' || prompt.length > 8000) return new Response('bad request', { status: 400 });

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: String(system || '').slice(0, 4000) }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1024, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }),
    });
    if (!res.ok) return new Response('upstream ' + res.status, { status: res.status === 429 ? 429 : 502 });
    const data = await res.json();
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    return new Response(JSON.stringify({ text }), { headers: { 'Content-Type': 'application/json' } });
  },
};
