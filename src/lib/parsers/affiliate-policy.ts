// Affiliate Policy parser — port từ LuckyAds lib/affiliate-policy.js.
// Battery regex cho NetPayout/MinPay/Commission/Enterprise/Subscription.
// LLM fallback prompt + parser cho khi regex miss.

const ACCEPTED_NET_DAYS = new Set([7, 14, 15, 30, 45, 60, 75, 90]);
const NET_EOM_PATTERN = /\b(\d{1,3})\s*(?:business\s+)?days?\s+(?:after|following)\s+(?:the\s+)?(?:end\s+of\s+(?:the\s+)?month|month[\s-]?end|eom|the\s+month)\b/i;
const NET_FOLLOWING_MONTH_PATTERN = /\b(?:first|within\s+(?:the\s+)?first)\s+(\d{1,2})\s*(?:business\s+)?days?\s+of\s+the\s+(?:(?:following|next|coming|new)\s+month|month\s+(?:that\s+)?(?:comes?\s+)?after)/i;

const NET_PAYOUT_PATTERNS: RegExp[] = [
  /\bnet[\s-]?(\d{1,3})\b/i,
  /(\d{1,3})\s*days?\s+net\b/i,
  /\bpaid\s+(?:out\s+)?(?:within|after)\s+(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\bpayments?\s+(?:will\s+be\s+|is\s+|are\s+)?(?:made|sent|issued|processed)\s+(?:within|after)?\s*(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\bpayments?\s+(?:within|after)\s+(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\bpayouts?\s+(?:within|after)?\s*(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\b(\d{1,3})\s*days?\s+(?:net|after\s+(?:the\s+)?(?:end\s+of\s+)?(?:the\s+)?month)\b/i,
  /\bcommissions?\s+(?:are\s+|will\s+be\s+)?(?:\w+\s+)?paid\s+(?:within|after)?\s*(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\bpayouts?\b[^.\d\n]{0,25}?(?:within|after)\s+(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\b(?:paid|payouts?|money|commissions?|payments?|withdraw\w*)\b[^.\d\n]{0,45}?every\s+(\d{1,3})\s*(?:business\s+)?days?\b/i,
  /\b(?:commissions?|paid|payouts?|receive\s+commissions?)\b[^.\d\n]{0,25}?(\d{1,3})\s*(?:business\s+|calendar\s+)?days?\s+(?:after|later|within|waiting|in\s+arrears)\b/i,
  /\bwithin\s+(\d{1,3})\s*(?:business\s+)?days?\b[^.\n]{0,25}?commission/i,
  /\bT\s*\+\s*(\d{1,2})\b/i,
];

const PAY_VERB = '(?:paid\\s+|we\\s+pay\\s+|payments?\\s+(?:are\\s+)?(?:made\\s+|sent\\s+|issued\\s+|processed\\s+|paid\\s+)?|commissions?\\s+(?:are\\s+)?paid\\s+|payouts?\\s+|receive\\s+payments?\\s+)';
const PAY_NEAR = '(?:payouts?|payments?|commissions?|paid|disbursed?|credited|money)\\b[^.\\n]{0,30}?';
const NET_CADENCE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: new RegExp(`\\bbi-?weekly\\s+pay(?:outs?|ments?)\\b|\\b${PAY_VERB}(?:out\\s+|on\\s+a\\s+)?bi-?weekly\\b|\\b(?:every\\s+two\\s+weeks|twice\\s+a\\s+month)\\b`, 'i'), label: 'Bi-weekly' },
  { pattern: new RegExp(`\\bweekly\\s+pay(?:outs?|ments?)\\b|\\b${PAY_VERB}(?:out\\s+|on\\s+a\\s+)?weekly\\b|\\bevery\\s+week\\b`, 'i'), label: 'Weekly' },
  { pattern: new RegExp(`\\bmonthly\\s+(?:pay(?:outs?|ments?)|commissions?|installments?)\\b|\\b${PAY_VERB}(?:out\\s+|on\\s+a\\s+)?monthly(?:\\s+basis)?\\b|\\bevery\\s+month\\b|\\b${PAY_NEAR}monthly\\b(?!\\s+(?:subscription|plan|fee|billing|price|cost|sale))|\\b${PAY_NEAR}(?:at\\s+|by\\s+|before\\s+)?the\\s+end\\s+of\\s+(?:the\\s+|each\\s+|every\\s+)?month\\b`, 'i'), label: 'Monthly' },
];

export function parseNetPayout(text: string): string {
  const hay = String(text || '');
  if (!hay) return '';
  const eom = hay.match(NET_EOM_PATTERN);
  if (eom) {
    const extra = Number(eom[1]);
    if (Number.isFinite(extra) && extra >= 0 && extra <= 90) return `Net ${30 + extra}`;
  }
  const fm = hay.match(NET_FOLLOWING_MONTH_PATTERN);
  if (fm) {
    const extra = Number(fm[1]);
    if (Number.isFinite(extra) && extra >= 0 && extra <= 90) return `Net ${30 + extra}`;
  }
  for (const p of NET_PAYOUT_PATTERNS) {
    const m = hay.match(p);
    if (m) {
      const days = Number(m[1]);
      if (Number.isFinite(days) && ACCEPTED_NET_DAYS.has(days)) return `Net ${days}`;
    }
  }
  for (const { pattern, label } of NET_CADENCE_PATTERNS) if (pattern.test(hay)) return label;
  return '';
}

const MIN_PAY_PATTERNS: RegExp[] = [
  /\bmin(?:imum)?\s+(?:pay\s*out|payout|withdrawal|balance|threshold|earnings?)\s*(?:of|:|is|=)?\s*(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))/i,
  /\bpay\s*out\s+(?:threshold|minimum)\s*(?:of|:|is|=)?\s*(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))/i,
  /\bonce\s+(?:you\s+)?(?:reach|hit|earn|accumulate)\s*(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))/i,
  /\bmust\s+(?:reach|earn|accumulate)\s*(?:at\s+least\s+)?(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))/i,
  /\b(?:withdrawals?|payouts?)\s+(?:starting\s+)?(?:from|at)\s+(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))/i,
  /\b(?:at\s+least|minimum\s+of)\s+(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))\s+(?:to\s+(?:withdraw|cash\s*out|be\s+paid))/i,
  /\bat\s+least\s+(?:([$€£¥])\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(USD|EUR|GBP|AUD|CAD))\s+in\s+commissions?\b/i,
];

export function parseMinPay(text: string): string {
  const hay = String(text || '');
  if (!hay) return '';
  for (const p of MIN_PAY_PATTERNS) {
    const m = hay.match(p);
    if (!m) continue;
    if (m[1] && m[2]) return `${m[1]}${m[2].replace(',', '')}`;
    if (m[3] && m[4]) return `${m[3].replace(',', '')} ${m[4]}`;
  }
  return '';
}

const LIFETIME_PATTERN = /\b(?:lifetime|for\s+life|life-?time|forever|as\s+long\s+as\s+(?:the\s+)?(?:customer|subscriber|user)\s+(?:pays|stays|remains|is\s+(?:a\s+)?(?:paying\s+)?(?:customer|subscriber)))\b/i;
const RECURRING_PATTERN = /\b(?:recurring|each\s+(?:billing\s+)?(?:cycle|month|year)|every\s+(?:billing\s+)?(?:cycle|month|year)|on\s+(?:every|each)\s+renewal|each\s+payment|every\s+payment|every\s+invoice)\b/i;
const ONETIME_PATTERN = /\b(?:one[\s-]?time|once[\s-]?off|single\s+(?:payment|commission)|pay[\s-]?per[\s-]?sale|per\s+sale|first\s+payment\s+only|initial\s+payment\s+only)\b/i;
const RECURRING_DURATION_PATTERNS: RegExp[] = [
  /\brecurring\s+(?:for|over)\s+(\d{1,2})\s*(months?|mo|years?|yrs?|y)\b/i,
  /\b(\d{1,2})\s*(months?|mo|years?|yrs?|y)\s+(?:recurring|of\s+recurring\s+commissions?)\b/i,
  /\b(?:earn|paid|receive)\s+(?:a\s+)?commission\s+(?:for|over)\s+(\d{1,2})\s*(months?|mo|years?|yrs?|y)\b/i,
  /\b(?:up\s+to|first)\s+(\d{1,2})\s*(months?|mo|years?|yrs?|y)\s+of\s+(?:recurring\s+)?(?:commission|revenue)\b/i,
];

export type CommissionInfo = { type: 'lifetime' | 'recurring' | 'onetime' | ''; months: number | null };
export function parseCommission(text: string): CommissionInfo {
  const hay = String(text || '');
  if (!hay) return { type: '', months: null };
  if (LIFETIME_PATTERN.test(hay)) return { type: 'lifetime', months: null };
  if (RECURRING_PATTERN.test(hay)) {
    let months: number | null = null;
    for (const p of RECURRING_DURATION_PATTERNS) {
      const m = hay.match(p);
      if (m) {
        const n = Number(m[1]);
        const u = String(m[2] || '').toLowerCase();
        if (Number.isFinite(n) && n > 0) months = /^y/.test(u) ? n * 12 : n;
        if (months) break;
      }
    }
    return { type: 'recurring', months };
  }
  if (ONETIME_PATTERN.test(hay)) return { type: 'onetime', months: null };
  return { type: '', months: null };
}

const COMMISSION_RANGE_PATTERNS: RegExp[] = [
  /\b(\d{1,2})\s*%\s*(?:[–—-]|to)\s*(\d{1,2})\s*%\s*(?:in\s+)?(?:(?:high|recurring|base|flat|standard|average|sales)\s+){0,2}(?:commission|reward)/i,
  /\b(\d{1,2})\s*(?:[–—-]|to)\s*(\d{1,2})\s*%\s*(?:in\s+)?(?:(?:high|recurring|base|flat|standard|average|sales)\s+){0,2}(?:commission|reward)/i,
  /\bcommissions?\s+(?:rates?\s+)?(?:ranges?|are|is|of|from)\s+(?:between\s+|from\s+)?(\d{1,2})\s*%?\s*(?:[–—-]|to)\s*(\d{1,2})\s*%/i,
];
const COMMISSION_RATE_PATTERNS: RegExp[] = [
  /\b(\d{1,3}(?:\.\d)?)\s*%\s*(?:[–—-]\s*)?(?:in\s+)?(?:(?:average|standard|base|flat|recurring|extra|max(?:imum)?|high|sales|baseline|premium)\s+){0,2}(?:commissions?|payouts?|rewards?|rev(?:enue)?\s*share|revshare)\b/i,
  /\bcommission\s+(?:amount|value|percentage|rate|payout)\b[^%\d\n]{0,30}?(\d{1,3}(?:\.\d)?)\s*%/i,
  /\bcommissions?(?:\s+rates?)?\s*[:=–—-]?\s*(?:(?:go\s+|can\s+)?up\s+to\s+|of\s+|is\s+|are\s+|at\s+least\s+|starting\s+(?:at|from)\s+|from\s+|reach(?:es|ing)?\s+)*(\d{1,2}(?:\.\d)?)\s*%(?!\s*(?:off\b|discount))/i,
  /\b(?:earn|earning|get\s+paid|paid|keep|make|receive|take\s+home)\s+(?:up\s+to\s+|as\s+much\s+as\s+|at\s+least\s+|a\s+flat\s+|flat\s+)?(\d{1,2}(?:\.\d)?)\s*%(?!\s*(?:off\b|discount|savings?))/i,
  /\b(?:earn|get|receive)\s+(?:up\s+to\s+|a\s+flat\s+)?(\d{1,2}(?:\.\d)?)\s*%(?!\s*(?:off\b|discount|savings?))/i,
  /\b(?:flat|up\s+to)\s+(\d{1,2}(?:\.\d)?)\s*%\s*(?:recurring\s+)?(?:commission|per\s+sale)/i,
];
const CEILING_HINT = /\bup\s*to\b|\bas\s+much\s+as\b|\bmax(?:imum)?\b|\bupto\b/i;

export type CommissionDetail = { rate: string; kind: 'range' | 'base' | 'upto' | '' };
export function parseCommissionDetail(text: string): CommissionDetail {
  const hay = String(text || '');
  if (!hay) return { rate: '', kind: '' };
  for (const p of COMMISSION_RANGE_PATTERNS) {
    const m = hay.match(p);
    if (!m) continue;
    const a = Number(m[1]), b = Number(m[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a >= 0.5 && b <= 100 && a < b) return { rate: `${a}-${b}%`, kind: 'range' };
  }
  const cands: Array<{ rate: string; kind: 'base' | 'upto'; n: number }> = [];
  for (const p of COMMISSION_RATE_PATTERNS) {
    const re = new RegExp(p.source, p.flags.includes('g') ? p.flags : p.flags + 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(hay))) {
      if (m.index === re.lastIndex) re.lastIndex++;
      const n = Number(m[1]);
      if (!Number.isFinite(n) || n < 0.5 || n > 100) continue;
      const before = hay.slice(Math.max(0, m.index - 14), m.index);
      const kind = CEILING_HINT.test(m[0]) || CEILING_HINT.test(before) ? 'upto' : 'base';
      cands.push({ rate: `${n}%`, kind, n });
    }
  }
  if (!cands.length) return { rate: '', kind: '' };
  cands.sort((a, b) => (a.kind === 'base' ? 0 : 1) - (b.kind === 'base' ? 0 : 1) || a.n - b.n);
  return { rate: cands[0].rate, kind: cands[0].kind };
}

export function parseCommissionRate(text: string): string {
  return parseCommissionDetail(text).rate;
}

export function pickBestCommissionRate(details: CommissionDetail[]): string {
  const order = { range: 3, base: 2, upto: 1, '': 0 } as const;
  let best: CommissionDetail | null = null;
  for (const d of details || []) {
    if (!d || !d.rate) continue;
    if (!best) { best = d; continue; }
    const dr = order[d.kind] || 0, br = order[best.kind] || 0;
    if (dr > br) { best = d; continue; }
    if (dr === br && d.kind === 'base' && best.kind === 'base') {
      const dn = parseFloat(d.rate), bn = parseFloat(best.rate);
      if (Number.isFinite(dn) && Number.isFinite(bn) && dn < bn) best = d;
    }
  }
  return best ? best.rate : '';
}

const ENTERPRISE_PATTERN = /\b(?:enterprise(?:\s+plan|\s+tier|\s+pricing)?|team(?:s)?\s+plan|business\s+plan|business\s+tier|organization\s+plan|workspace\s+plan|company\s+plan|contact\s+sales|for\s+teams|built\s+for\s+teams|for\s+organizations?|enterprise\s+ready|sso|saml|on-?premise|custom\s+(?:pricing|contract|invoicing)|volume\s+discount|seat\s+based|seat-based\s+pricing|per[-\s]seat)\b/i;
const SUBSCRIPTION_PATTERN = /\b(?:subscribe(?:\s+&\s+save|\s+and\s+save)?|subscription(?:\s+(?:box|plan))?|auto[-\s]?ship|auto[-\s]?delivery|monthly\s+(?:delivery|box|supply|refill)|quarterly\s+(?:delivery|box|supply|refill)|recurring\s+(?:order|delivery))\b/i;

export function parseEnterpriseSignal(text: string): boolean { return ENTERPRISE_PATTERN.test(String(text || '')); }
export function parseSubscriptionSignal(text: string): boolean { return SUBSCRIPTION_PATTERN.test(String(text || '')); }

export type PolicyResult = {
  netPayout: string;
  minPay: string;
  commission: CommissionInfo & { rate: string };
  enterprise: boolean;
  subscription: boolean;
};

export function parseAffiliatePolicy(text: string): PolicyResult {
  const hay = String(text || '');
  return {
    netPayout: parseNetPayout(hay),
    minPay: parseMinPay(hay),
    commission: { ...parseCommission(hay), rate: parseCommissionRate(hay) },
    enterprise: parseEnterpriseSignal(hay),
    subscription: parseSubscriptionSignal(hay),
  };
}

// LLM fallback prompt (dùng khi regex miss essential field).
export function aiPolicyPrompt(text: string): string {
  const excerpt = String(text || '').slice(0, 5000);
  return `From the affiliate program text below, extract:
{
  "netPayout": "Net 30"|"Net 45"|"Net 60"|"Net 90"|"Weekly"|"Bi-weekly"|"Monthly"|"",
  "minPay": "$50" or "100 USD" (preserve currency) | "",
  "commissionType": "lifetime"|"recurring"|"onetime"|"",
  "recurringMonths": number|null,
  "commissionRate": "10%"|""
}
NEVER invent numbers. Return STRICT JSON only.

TEXT:
"""${excerpt}"""`;
}

export function parseAiPolicyResponse(raw: string): PolicyResult | null {
  if (!raw) return null;
  let text = String(raw).trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  let obj: Record<string, unknown>;
  try { obj = JSON.parse(text); } catch { return null; }
  const netPayout = typeof obj.netPayout === 'string' ? obj.netPayout.trim() : '';
  const minPay = typeof obj.minPay === 'string' ? obj.minPay.trim() : '';
  const commType = ['lifetime', 'recurring', 'onetime'].includes(String(obj.commissionType || ''))
    ? (obj.commissionType as CommissionInfo['type'])
    : '';
  const months = commType === 'recurring' && Number.isFinite(Number(obj.recurringMonths)) ? Number(obj.recurringMonths) : null;
  const rate = typeof obj.commissionRate === 'string' && /^\d{1,2}(?:\.\d)?%$/.test(obj.commissionRate.trim()) ? obj.commissionRate.trim() : '';
  return {
    netPayout, minPay,
    commission: { type: commType, months, rate },
    enterprise: false, subscription: false,
  };
}
