import { INSIGHT_SCHEMA, type InsightKind, systemPrompt, userPrompt, type AccountContext } from './prompts';
import type { AiCallMeta, InsightResult } from './claude';

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export async function generateInsightWithGemini(
  kind: InsightKind,
  ctx: AccountContext,
  overrideKey?: string,
): Promise<{ insight: InsightResult; meta: AiCallMeta }> {
  const apiKey = overrideKey || process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('no-gemini-key');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent?key=${apiKey}`;
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(kind) }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt(kind, ctx) }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: stripDefaultsForGemini(INSIGHT_SCHEMA),
      maxOutputTokens: 2048,
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`gemini-http-${res.status}: ${errBody.slice(0, 200)}`);
  }
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
  if (!text) throw new Error('gemini-empty');

  let parsed: Partial<InsightResult>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('gemini-bad-json: ' + text.slice(0, 200));
  }

  return {
    insight: {
      title: String(parsed.title || 'Untitled').slice(0, 80),
      summary: String(parsed.summary || '').slice(0, 200),
      details: String(parsed.details || '').slice(0, 1500),
      recommendation: parsed.recommendation ? String(parsed.recommendation).slice(0, 600) : null,
      severity:
        (parsed.severity && ['INFO', 'WATCH', 'ACTION', 'URGENT'].includes(parsed.severity)
          ? parsed.severity
          : 'INFO') as InsightResult['severity'],
    },
    meta: {
      provider: 'gemini',
      model: DEFAULT_MODEL,
      tokensIn: json?.usageMetadata?.promptTokenCount || 0,
      tokensOut: json?.usageMetadata?.candidatesTokenCount || 0,
    },
  };
}

function stripDefaultsForGemini(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(stripDefaultsForGemini);
  if (s && typeof s === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
      if (k === 'additionalProperties') continue;
      out[k] = stripDefaultsForGemini(v);
    }
    return out;
  }
  return s;
}
