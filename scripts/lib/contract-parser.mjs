// K14z-γ-2b · V5 · Generic text parser cho MỌI contract file (auth · aos-sheet · dashboard).
//
// D148 §5 nhà chung · RULE-3 (γ-2a có `auth-contract-parser.mjs` local — γ-2b generic hoá,
// bản 2/3 chép sẽ drift · LUẬT MẸ).
//
// Consumer:
//   · scripts/gen-contract.mjs  (sinh markdown per contract source)
//   · scripts/validate-contract.mjs (grep symbol tồn tại per contract source)
//   · tests/kt-k14z-gamma2b-contracts.test.mjs (6 mệnh đề × 3 contract source)
//
// KHÔNG import runtime contract .ts (auth-contract server-only · dashboard-contract
// server-only · aos-sheet/contract type-only). Parse text.

import { readFileSync } from 'node:fs';

/**
 * Bảng khai 3 contract source — 1 nguồn cho gen/validate/test.
 * Thêm source mới = thêm 1 entry ở đây (D148 luật 2 mặt DƯƠNG bề mặt khai bằng dữ liệu).
 */
export const CONTRACT_SOURCES = {
  auth: {
    key: 'auth',
    sourcePath: 'src/lib/auth-contract.ts',
    arrayName: 'AUTH_CONTRACTS',
    expectedLength: 13, // D464 (Block 2a): removed canBypassWorkspace (was 14)
    markdownOut: 'src/lib/auth-contract.generated.md',
    title: 'Auth Contract — 13 năng lực public (SINH RA · D148 §5 · CẤM gõ tay)',
    // Câu THỪA KẾ: 2 dòng import mẫu (client import type + server import runtime).
    thuaKeClient: "import type { ContractEntry, LockKey, MCode } from '@/lib/contract-types';",
    thuaKeServer: "import { checkApiRole, checkApiRoleForWorkspace, requireSession } from '@/lib/auth';",
    thuaKeNote: 'Runtime: server-only artifact. Client cần KIỂU ⇒ `import type` OK. Client cần GIÁ TRỊ ⇒ đọc BẢN SINH RA (file này), CẤM import auth-contract.ts.',
  },
  'aos-sheet': {
    key: 'aos-sheet',
    sourcePath: 'src/lib/aos-sheet/contract.ts',
    arrayName: 'AOS_SHEET_CONTRACTS',
    expectedLength: 8,
    markdownOut: 'src/lib/aos-sheet/contract.generated.md',
    title: 'AOS Sheet Contract — 8 năng lực (4 client + 4 server endpoint) (SINH RA · D148 §5 · CẤM gõ tay)',
    thuaKeClient: "import type { AOS_SHEET_CONTRACTS } from '@/lib/aos-sheet/contract';",
    thuaKeServer: "import { previewSheet, confirmSheet, dismissLinkAlert, syncTarget } from '@/lib/aos-sheet/client';",
    thuaKeNote: 'File contract KHÔNG server-only (chỉ type-only ref sync-targets). Client hàm sống ở `@/lib/aos-sheet/client` (đã \'use client\'). Server route handler sống trong `/api/aos-sheet/*` (path lấy từ `AOS_SHEET_ENDPOINTS`).',
  },
  dashboard: {
    key: 'dashboard',
    sourcePath: 'src/lib/dashboard-contract.ts',
    arrayName: 'DASHBOARD_CONTRACTS',
    expectedLength: 1,
    markdownOut: 'src/lib/dashboard-contract.generated.md',
    title: 'Dashboard Contract — 1 orchestrator (SINH RA · D148 §5 · CẤM gõ tay)',
    thuaKeClient: "// dashboard-contract server-only · client KHÔNG import. Cần dashboard data client-side ⇒ endpoint /api/dashboard/* (chưa có · nợ tương lai).",
    thuaKeServer: "import { fetchDashboardData } from '@/lib/dashboard/fetch-data';",
    thuaKeNote: 'Runtime: server-only artifact (kéo Prisma + cookies). RSC page.tsx gọi trực tiếp `fetchDashboardData(session, timeframe, tpMode?, compare?)`.',
  },
};

export function loadContractsText(contractPath, arrayName) {
  const raw = readFileSync(contractPath, 'utf8');
  const arrStart = raw.indexOf(`export const ${arrayName}`);
  if (arrStart < 0) throw new Error(`${arrayName} not found in ${contractPath}`);
  const openBracket = raw.indexOf('[', arrStart);
  const closeMarker = raw.indexOf('] as const;', openBracket);
  if (openBracket < 0 || closeMarker < 0) throw new Error(`${arrayName} array bounds not found`);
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
