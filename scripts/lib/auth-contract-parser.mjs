// K14z-γ-2a · text-parser share cho gen/validate/test AUTH_CONTRACTS.
//
// D148 §5 nhà chung · RULE-3 (chép ≥2 nơi ⇒ IMPORT). 3 consumer:
//   · scripts/gen-auth-contract.mjs  (sinh markdown)
//   · scripts/validate-auth-contract.mjs (grep symbol tồn tại)
//   · tests/kt-k14z-gamma2a-auth-contract.test.mjs (6 mệnh đề M1-M6)
//
// Không import runtime auth-contract.ts (server-only · kéo Prisma). Parse text.

import { readFileSync } from 'node:fs';

export function loadAuthContractsText(contractPath) {
  const raw = readFileSync(contractPath, 'utf8');
  const arrStart = raw.indexOf('export const AUTH_CONTRACTS');
  if (arrStart < 0) throw new Error(`AUTH_CONTRACTS not found in ${contractPath}`);
  const openBracket = raw.indexOf('[', arrStart);
  const closeMarker = raw.indexOf('] as const;', openBracket);
  if (openBracket < 0 || closeMarker < 0) throw new Error('AUTH_CONTRACTS array bounds not found');
  const body = raw.slice(openBracket + 1, closeMarker);
  return { raw, body, entries: splitTopLevelObjects(body) };
}

export function parseEntry(chunk) {
  const identityBody = sliceBlock(chunk, /\bidentity\s*:\s*\{/, '{', '}');
  const returnsBody = sliceBlock(chunk, /\breturns\s*:\s*\{/, '{', '}');
  const refusesBody = sliceBlock(chunk, /\brefuses\s*:\s*\[/, '[', ']');
  const locksBody = sliceBlock(chunk, /\blocks\s*:\s*\[/, '[', ']');
  const mBody = sliceBlock(chunk, /\bm\s*:\s*\{/, '{', '}');
  return {
    want: extractString(chunk, /\bwant\s*:\s*(['"`])([\s\S]*?)\1/),
    callee: {
      module: extractString(chunk, /\bmodule\s*:\s*(['"`])([\s\S]*?)\1/),
      symbol: extractString(chunk, /\bsymbol\s*:\s*(['"`])([\s\S]*?)\1/),
      signature: extractString(chunk, /\bsignature\s*:\s*(['"`])([\s\S]*?)\1/),
    },
    identity: {
      server: extractString(identityBody, /\bserver\s*:\s*(['"`])([\s\S]*?)\1/),
      client: extractString(identityBody, /\bclient\s*:\s*(['"`])([\s\S]*?)\1/),
    },
    returns: {
      type: extractString(returnsBody, /\btype\s*:\s*(['"`])([\s\S]*?)\1/),
      okShape: extractString(returnsBody, /\bokShape\s*:\s*(['"`])([\s\S]*?)\1/),
      failShape: extractString(returnsBody, /\bfailShape\s*:\s*(['"`])([\s\S]*?)\1/),
    },
    refuses: splitTopLevelObjects(refusesBody).map((item) => ({
      when: extractString(item, /\bwhen\s*:\s*(['"`])([\s\S]*?)\1/),
      status: parseInt(matchGroup(item, /\bstatus\s*:\s*(-?\d+)/), 10) || 0,
      error: extractString(item, /\berror\s*:\s*(['"`])([\s\S]*?)\1/),
    })),
    locks: [...locksBody.matchAll(/['"`]([a-z]+)['"`]/g)].map((m) => m[1]),
    m: {
      server: extractString(mBody, /\bserver\s*:\s*(['"`])([\s\S]*?)\1/),
      client: extractString(mBody, /\bclient\s*:\s*(['"`])([\s\S]*?)\1/),
    },
  };
}

export function splitTopLevelObjects(src) {
  const out = [];
  let depth = 0;
  let start = -1;
  let inStr = null;
  let esc = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (inLineComment) { if (c === '\n') inLineComment = false; continue; }
    if (inBlockComment) { if (c === '*' && n === '/') { inBlockComment = false; i++; } continue; }
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '/' && n === '/') { inLineComment = true; i++; continue; }
    if (c === '/' && n === '*') { inBlockComment = true; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; continue; }
    if (c === '}') { depth--; if (depth === 0 && start >= 0) { out.push(src.slice(start, i + 1)); start = -1; } }
  }
  return out;
}

export function sliceBlock(chunk, headerRe, openChar, closeChar) {
  const m = chunk.match(headerRe);
  if (!m) return '';
  const headerEnd = m.index + m[0].length;
  let depth = 1;
  let inStr = null;
  let esc = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = headerEnd; i < chunk.length; i++) {
    const c = chunk[i];
    const n = chunk[i + 1];
    if (inLineComment) { if (c === '\n') inLineComment = false; continue; }
    if (inBlockComment) { if (c === '*' && n === '/') { inBlockComment = false; i++; } continue; }
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '/' && n === '/') { inLineComment = true; i++; continue; }
    if (c === '/' && n === '*') { inBlockComment = true; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === openChar) depth++;
    else if (c === closeChar) { depth--; if (depth === 0) return chunk.slice(headerEnd, i); }
  }
  return '';
}

export function extractString(chunk, re) {
  const m = chunk.match(re);
  return m ? m[2] : '';
}

export function matchGroup(chunk, re) {
  const m = chunk.match(re);
  return m ? m[1] : '';
}

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
