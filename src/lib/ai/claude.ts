import Anthropic from '@anthropic-ai/sdk';
import { INSIGHT_SCHEMA, type InsightKind, systemPrompt, userPrompt, type AccountContext } from './prompts';

const DEFAULT_MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-8';

export type InsightResult = {
  title: string;
  summary: string;
  details: string;
  recommendation: string | null;
  severity: 'INFO' | 'WATCH' | 'ACTION' | 'URGENT';
};

export type AiCallMeta = {
  provider: 'claude' | 'gemini';
  model: string;
  tokensIn: number;
  tokensOut: number;
};

export async function generateInsightWithClaude(
  kind: InsightKind,
  ctx: AccountContext,
  apiKey?: string,
): Promise<{ insight: InsightResult; meta: AiCallMeta }> {
  const key = apiKey || process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('no-anthropic-key');
  const client = new Anthropic({ apiKey: key });
  // output_config: extension field not in Anthropic SDK type; use `as any`-esque
  // cast on params only, keep response type inferred as Message (non-stream).
  const params = {
    model: DEFAULT_MODEL,
    max_tokens: 4096,
    system: systemPrompt(kind),
    output_config: {
      format: {
        type: 'json_schema',
        schema: INSIGHT_SCHEMA as Record<string, unknown>,
      },
    },
    messages: [{ role: 'user', content: userPrompt(kind, ctx) }],
  };
  const response = await client.messages.create(params as Parameters<typeof client.messages.create>[0] & { stream?: false });

  const text = response.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new Error('claude-empty');

  let parsed: Partial<InsightResult>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('claude-bad-json: ' + text.slice(0, 200));
  }

  const insight = normalize(parsed);
  return {
    insight,
    meta: {
      provider: 'claude',
      model: response.model,
      tokensIn: response.usage.input_tokens,
      tokensOut: response.usage.output_tokens,
    },
  };
}

function normalize(p: Partial<InsightResult>): InsightResult {
  return {
    title: String(p.title || 'Untitled').slice(0, 80),
    summary: String(p.summary || '').slice(0, 200),
    details: String(p.details || '').slice(0, 1500),
    recommendation: p.recommendation ? String(p.recommendation).slice(0, 600) : null,
    severity:
      (p.severity && ['INFO', 'WATCH', 'ACTION', 'URGENT'].includes(p.severity)
        ? p.severity
        : 'INFO') as InsightResult['severity'],
  };
}
