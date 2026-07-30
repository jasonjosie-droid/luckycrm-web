import OpenAI from 'openai';
import { INSIGHT_SCHEMA, type InsightKind, systemPrompt, userPrompt, type AccountContext } from './prompts';
import type { AiCallMeta, InsightResult } from './claude';

const DEFAULT_MODEL = process.env.OPENAI_MODEL || 'gpt-4o';

export async function generateInsightWithOpenAI(
  kind: InsightKind,
  ctx: AccountContext,
  apiKey?: string,
): Promise<{ insight: InsightResult; meta: AiCallMeta }> {
  const key = apiKey || process.env.OPENAI_API_KEY;
  if (!key) throw new Error('no-openai-key');

  const client = new OpenAI({ apiKey: key });
  const response = await client.chat.completions.create({
    model: DEFAULT_MODEL,
    max_tokens: 2048,
    messages: [
      { role: 'system', content: systemPrompt(kind) },
      { role: 'user', content: userPrompt(kind, ctx) },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'InsightSchema',
        schema: INSIGHT_SCHEMA as Record<string, unknown>,
        strict: false,
      },
    },
  });

  const text = response.choices[0]?.message?.content?.trim() || '';
  if (!text) throw new Error('openai-empty');

  let parsed: Partial<InsightResult>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('openai-bad-json: ' + text.slice(0, 200));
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
      provider: 'openai' as unknown as AiCallMeta['provider'],
      model: response.model,
      tokensIn: response.usage?.prompt_tokens || 0,
      tokensOut: response.usage?.completion_tokens || 0,
    },
  };
}
