// Character-limit validator — enforce Google Ads hard limit + smart trim theo sentence/clause/word boundary.
// Never cut mid-word.

import { LIMITS } from './templates';

// Cut theo boundary: sentence (.!?) → clause (,;:—) → word (space). Fallback: hard slice.
function smartTrim(text: string, max: number): string {
  if (!text || text.length <= max) return text;
  const trimmed = text.slice(0, max + 1);   // +1 để nhìn thấy ranh giới ngay sau max
  // Sentence boundary
  const sentEnd = Math.max(trimmed.lastIndexOf('. '), trimmed.lastIndexOf('! '), trimmed.lastIndexOf('? '));
  if (sentEnd > max * 0.6) return text.slice(0, sentEnd + 1).trimEnd();
  // Clause boundary
  const clauseEnd = Math.max(
    trimmed.lastIndexOf(', '), trimmed.lastIndexOf('; '),
    trimmed.lastIndexOf(': '), trimmed.lastIndexOf(' — '), trimmed.lastIndexOf(' - '),
  );
  if (clauseEnd > max * 0.6) return text.slice(0, clauseEnd).trimEnd();
  // Word boundary
  const wordEnd = trimmed.lastIndexOf(' ');
  if (wordEnd > 0) return text.slice(0, wordEnd).trimEnd();
  // Hard slice fallback
  return text.slice(0, max);
}

export function validateHeadline(t: string): string { return smartTrim(String(t || ''), LIMITS.headline); }
export function validateDescription(t: string): string { return smartTrim(String(t || ''), LIMITS.description); }
export function validateCallout(t: string): string { return smartTrim(String(t || ''), LIMITS.callout); }
export function validateSitelinkText(t: string): string { return smartTrim(String(t || ''), LIMITS.sitelinkText); }
export function validateSitelinkDesc(t: string): string { return smartTrim(String(t || ''), LIMITS.sitelinkDescription); }
export function validatePath(t: string): string { return smartTrim(String(t || ''), LIMITS.path); }

export type ValidatedContent = {
  headlines: string[];
  descriptions: string[];
  callouts: string[];
  sitelinkDescriptions: Array<{ url: string; desc1: string; desc2: string }>;
  keywords: string[];
};

export function validateLimits(content: {
  headlines: string[];
  descriptions: string[];
  callouts: string[];
  sitelinkDescriptions?: Array<{ url: string; desc1: string; desc2: string }>;
  keywords?: string[];
}): ValidatedContent {
  return {
    headlines: content.headlines.map(validateHeadline).filter((t) => t.length > 0),
    descriptions: content.descriptions.map(validateDescription).filter((t) => t.length > 0),
    callouts: content.callouts.map(validateCallout).filter((t) => t.length > 0),
    sitelinkDescriptions: (content.sitelinkDescriptions || []).map((s) => ({
      url: s.url,
      desc1: validateSitelinkDesc(s.desc1),
      desc2: validateSitelinkDesc(s.desc2),
    })),
    keywords: content.keywords || [],
  };
}
