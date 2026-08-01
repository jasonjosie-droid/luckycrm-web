// Structured output schemas cho new pipeline. Gemini dùng OpenAPI Type enum (UPPERCASE), OpenAI dùng JSON Schema (lowercase).

// RSA assets (bulk campaign generator P7).
export const GEMINI_RSA_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headlines: { type: 'ARRAY', items: { type: 'STRING' } },
    descriptions: { type: 'ARRAY', items: { type: 'STRING' } },
    callouts: { type: 'ARRAY', items: { type: 'STRING' } },
    sitelinkDescriptions: { type: 'ARRAY', items: { type: 'OBJECT', properties: { url: { type: 'STRING' }, desc1: { type: 'STRING' }, desc2: { type: 'STRING' } } } },
    keywords: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['headlines', 'descriptions', 'callouts'],
} as const;

export const OPENAI_RSA_SCHEMA = {
  type: 'object',
  properties: {
    headlines: { type: 'array', items: { type: 'string' } },
    descriptions: { type: 'array', items: { type: 'string' } },
    callouts: { type: 'array', items: { type: 'string' } },
    sitelinkDescriptions: { type: 'array', items: { type: 'object', properties: { url: { type: 'string' }, desc1: { type: 'string' }, desc2: { type: 'string' } } } },
    keywords: { type: 'array', items: { type: 'string' } },
  },
  required: ['headlines', 'descriptions', 'callouts'],
  additionalProperties: true,
} as const;

// Affiliate policy extract (P3 LLM fallback).
export const GEMINI_POLICY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    netPayout: { type: 'STRING' },
    minPay: { type: 'STRING' },
    commissionType: { type: 'STRING' },
    recurringMonths: { type: 'INTEGER', nullable: true },
    commissionRate: { type: 'STRING' },
  },
} as const;
