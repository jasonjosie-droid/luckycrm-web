// AI prompts cho bulk campaign — SYSTEM_BASE + 5 per-type suffix (cacheable static prefix).
// Port từ LuckyAds lib/llm.js.

import { LIMITS, type CampaignType, normalizeCampaignType } from './templates';

const SYSTEM_BASE = [
  'You are an expert Google Ads copywriter. You write Responsive Search Ad assets that strictly obey Google Ads limits and read naturally.',
  'Always answer with a SINGLE valid JSON object — no markdown fences, no commentary.',
  '',
  `HARD CHARACTER LIMITS (Google Ads REJECTS anything longer):`,
  `- Headline: MAX ${LIMITS.headline} — aim 18-28`,
  `- Description: MAX ${LIMITS.description} — aim 65-85`,
  `- Callout: MAX ${LIMITS.callout} — aim 12-22`,
  `- Sitelink description line: MAX ${LIMITS.sitelinkDescription} — aim 22-32`,
  '',
  'GLOBAL RULES:',
  '- All headlines MUST be unique. English only. No emojis, no "..." filler.',
  '- Headlines Title Case; descriptions/callouts/sitelink descriptions Sentence case. BRAND token keeps site casing (iKKO/JOVS).',
  '- Compose EVERY asset using ONLY the website content given. Do NOT rely on outside knowledge. Never invent products, features, or claims.',
  '- Ground EVERY line in the brand real products/categories/values from the given content.',
  '- Spread brand name across only some headlines; rest benefit/feature/offer led.',
  '- Every asset MUST be a COMPLETE self-contained phrase. Never cut mid-word or mid-thought.',
  '- NEVER mention/generate/invent any coupon / promo / discount / voucher / gift / referral / affiliate code. This applies EVEN IF the site shows one. Generic offers like "Free Shipping" ARE allowed if no code is mentioned.',
  '',
  'OUTPUT: exactly the counts requested. JSON keys: headlines[], descriptions[], callouts[], sitelinkDescriptions[{url,desc1,desc2}] (only when requested), keywords[] (only when requested).',
];

const PHYSICAL = [
  '',
  'PRODUCT CLASS: PHYSICAL e-commerce.',
  'Lead with concrete commerce angles: product categories, price/promo, shipping, warranty & returns, materials, ratings, "official store".',
  `"sitelinkDescriptions": for EACH sitelink write two lines (each ≤${LIMITS.sitelinkDescription}) specific to that page.`,
];
const SAAS = [
  '',
  'PRODUCT CLASS: AI / SaaS / digital product.',
  'Lead with product-value angles: features/use-cases, automation & time saved, AI capabilities, integrations, trial/plans, productivity/ROI, security, "built for teams".',
  'Do NOT output "sitelinkDescriptions".',
];
const TOOL = [
  '',
  'PRODUCT CLASS: TOOL / utility.',
  'Lead with the ONE problem the tool solves: speed, accuracy, no-signup, file formats, batch processing, browser-based, free tier.',
  'Do NOT output "sitelinkDescriptions".',
];
const HOSTING = [
  '',
  'PRODUCT CLASS: HOSTING / VPS / Cloud.',
  'Lead with infra angles: uptime, DC locations, specs, bandwidth, free SSL, control panel, one-click apps, migration, DDoS, 24/7 support, money-back.',
  `"sitelinkDescriptions": for EACH sitelink write two lines (each ≤${LIMITS.sitelinkDescription}) specific to that page/plan.`,
];
const SUPPLEMENTS = [
  '',
  'PRODUCT CLASS: SUPPLEMENTS / wellness.',
  'Lead with health-grounded angles from the site: ingredients, formulation (vegan/GF/non-GMO/tested), dosage form, benefit AS STATED by site, subscribe & save, money-back, GMP if stated.',
  'NEVER invent medical claims/cures/weight-loss/before-after. No "cure/treat/diagnose/prevent disease/miracle/guaranteed results".',
  `"sitelinkDescriptions": for EACH sitelink write two lines (each ≤${LIMITS.sitelinkDescription}) specific to that page.`,
];

export const SYSTEM_PROMPTS: Record<CampaignType, string> = {
  physical: [...SYSTEM_BASE, ...PHYSICAL].join('\n'),
  saas: [...SYSTEM_BASE, ...SAAS].join('\n'),
  tool: [...SYSTEM_BASE, ...TOOL].join('\n'),
  hosting: [...SYSTEM_BASE, ...HOSTING].join('\n'),
  supplements: [...SYSTEM_BASE, ...SUPPLEMENTS].join('\n'),
};

const SITELINK_DESC_TYPES = new Set<CampaignType>(['physical', 'hosting', 'supplements']);

export type BuildPromptInput = {
  type: string;
  domain: string;
  brand: string;
  siteContext: { title?: string; metaDescription?: string; h1?: string[]; h2s?: string[]; textExcerpt?: string };
  sitelinks: Array<{ url: string; text: string }>;
  headlineCount?: number;
  descriptionCount?: number;
  calloutCount?: number;
  blockedModifiers?: string[];
  needKeywords?: boolean;
};

export type BuiltPrompt = { system: string; userPrompt: string; needSitelinkDescriptions: boolean };

export function buildCampaignPrompt(input: BuildPromptInput): BuiltPrompt {
  const type = normalizeCampaignType(input.type);
  const needSitelinkDesc = SITELINK_DESC_TYPES.has(type);
  const ctx = input.siteContext;
  const hc = input.headlineCount ?? 15;
  const dc = input.descriptionCount ?? 4;
  const cc = input.calloutCount ?? 20;
  const blocked = (input.blockedModifiers?.length ? input.blockedModifiers : ['login', 'sign in', 'free', 'review', 'alternative', 'support', 'api', 'docs', 'download', 'jobs', 'crack', 'tutorial']).join(', ');
  const lines = [
    'WEBSITE',
    `Domain: ${input.domain}`,
    `Brand: ${input.brand}`,
    ctx.title ? `Title: ${ctx.title}` : '',
    ctx.metaDescription ? `Meta description: ${ctx.metaDescription}` : '',
    ctx.h1?.length ? `H1: ${ctx.h1.join(' | ')}` : '',
    ctx.h2s?.length ? `Headings: ${ctx.h2s.slice(0, 8).join(' | ')}` : '',
    input.sitelinks.length ? `Key pages/categories: ${input.sitelinks.map((s) => s.text).join(' | ')}` : '',
    ctx.textExcerpt ? `Page excerpt: ${ctx.textExcerpt.slice(0, 1300)}` : '',
    '',
    'TASK for THIS website:',
    `- "headlines": exactly ${hc} UNIQUE headlines (each ≤${LIMITS.headline}). Mix brand-led (use "${input.brand}") with benefit/category/offer-led from context.`,
    `- "descriptions": exactly ${dc} UNIQUE descriptions (each ≤${LIMITS.description}), persuasive + factual.`,
    `- "callouts": exactly ${cc} UNIQUE callouts (each ≤${LIMITS.callout}) — real features/offers/categories/trust signals.`,
    needSitelinkDesc && input.sitelinks.length
      ? `- "sitelinkDescriptions": for EACH sitelink write desc1+desc2 (each ≤${LIMITS.sitelinkDescription}, aim 25-35). Sitelinks: ${JSON.stringify(input.sitelinks.map((s) => ({ url: s.url, text: s.text })))}`
      : '',
    input.needKeywords ? `- "keywords": 2-5 SHORT brand keywords. EVERY keyword MUST contain "${input.brand}". NEVER add: ${blocked}. Lowercase.` : '',
  ].filter((l) => l !== '').join('\n');
  return { system: SYSTEM_PROMPTS[type], userPrompt: lines, needSitelinkDescriptions: needSitelinkDesc };
}
