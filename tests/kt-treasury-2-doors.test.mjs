#!/usr/bin/env node
// §TREASURY-2-DOORS · D275 (HAI CỬA) + D279 (dời picker) · source-truth guard.
//
// D203 · hai vế đối xứng:
//   A · cửa client sạch (A1-A3)   ↔   B · cạnh cũ chết + cạnh mới đúng nhà (B1-B3)
//
// D177 · D281: mỗi assertion đứng trên artifact THẬT trong src/, mỗi assertion
// có đột biến vào file THẬT làm nó ĐỎ (khai ⓐ-ⓔ trong SHIP report). Test READ
// file THẬT — không mirror logic trong file test.
// D264: mọi so-source qua stripComments trước khi regex chạy.

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, sep } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

// ── artifact THẬT (D281) ─────────────────────────────────────────────────
const TREASURY_INDEX  = join(SRC, 'lib', 'treasury', 'index.ts');
const TREASURY_CLIENT = join(SRC, 'lib', 'treasury', 'client.ts');
const HOLDINGS_PANEL  = join(SRC, 'app', '(dash)', 'treasury', 'fund', '_components', 'HoldingsPanel.tsx');
const NEW_PICKER      = join(SRC, 'components', 'timeframe', 'DateRangePicker.tsx');
const CONSUMER_EXPENSES = join(SRC, 'app', '(dash)', 'expenses', 'page.tsx');
const CONSUMER_FUND     = join(SRC, 'app', '(dash)', 'treasury', 'fund', 'FundWorkspace.tsx');
const CONSUMER_RECON    = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', 'ReconciliationWorkspace.tsx');
const EXPENSES_DIR      = join(SRC, 'app', '(dash)', 'expenses');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// D264 · strip line + block + JSX comments, giữ độ dài (line-number khớp).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

function walkTs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkTs(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}
const allTs = walkTs(SRC);
const rel = (p) => p.replace(ROOT + sep, '').replace(/\\/g, '/');

console.log('\n▶ kt/§TREASURY-2-DOORS · D275 (HAI CỬA) + D279 (dời picker)');

// ─── VẾ A · CỬA CLIENT SẠCH ↔ SERVER BARREL NGUYÊN ─────────────────────────
console.log('\n▪ A1 · client.ts tồn tại + specifier trong whitelist');
assert(existsSync(TREASURY_CLIENT), 'A1 · src/lib/treasury/client.ts tồn tại');

const clientSrc = stripComments(readFileSync(TREASURY_CLIENT, 'utf8'));
const WHITELIST = new Set(['./fund-holdings.mjs', './fund-still-holding.mjs']);
const specRe = /from\s+['"]([^'"]+)['"]/g;
const clientSpecs = new Set();
for (const m of clientSrc.matchAll(specRe)) clientSpecs.add(m[1]);
const badClientSpecs = [...clientSpecs].filter((s) => !WHITELIST.has(s));
assert(badClientSpecs.length === 0,
  `A1 · client.ts CHỈ import trong {./fund-holdings.mjs, ./fund-still-holding.mjs} (đo ${clientSpecs.size} specifier${badClientSpecs.length ? ' · lạ: ' + badClientSpecs.join(', ') : ''})`);

console.log('\n▪ A2 · index.ts mang dòng `import \'server-only\'` (D264 · sau strip comment)');
const indexSrc = stripComments(readFileSync(TREASURY_INDEX, 'utf8'));
assert(/^\s*import\s+['"]server-only['"]\s*;?\s*$/m.test(indexSrc),
  'A2 · index.ts dòng thật `import \'server-only\';` (không phải comment · D264)');

console.log('\n▪ A3 · file \'use client\' cấm VALUE import từ @/lib/treasury (nội bộ ≠ client)');
// import type từ barrel được tha (ARCH §5 · typeOnly runtime-erased).
// Cho phép: @/lib/treasury/client (cửa client-safe).
const USE_CLIENT_RE = /^\s*['"]use client['"]\s*;?/m;
const TREASURY_IMPORT_RE = /import\s+(type\s+)?(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+['"](@\/lib\/treasury(?:\/[^'"]+)?)['"]/g;

const violations = [];
for (const p of allTs) {
  if (p === TREASURY_CLIENT || p === TREASURY_INDEX) continue;
  const raw = readFileSync(p, 'utf8');
  const src = stripComments(raw);
  if (!USE_CLIENT_RE.test(src)) continue;
  for (const m of src.matchAll(TREASURY_IMPORT_RE)) {
    const isType = !!m[1];
    const spec = m[2];
    if (isType) continue;
    if (spec === '@/lib/treasury/client') continue;
    violations.push(`${rel(p)} → ${spec}`);
  }
}
assert(violations.length === 0,
  `A3 · 0 VALUE import từ @/lib/treasury (barrel hoặc nội bộ ≠ client) ở file 'use client' (đo ${violations.length}${violations.length ? ': ' + violations.join(' · ') : ''})`);

// Cạnh cover D203 vế A: server barrel VẪN LÀ nguồn cho consumer server —
// đo NHANH: HoldingsPanel nay đi qua client door, còn expenses/page + treasury
// pages (server components) VẪN nhập từ @/lib/treasury (đã đo tay trước cook).
console.log('\n▪ A-guard · HoldingsPanel nhập qua cửa client');
const holdingsSrc = stripComments(readFileSync(HOLDINGS_PANEL, 'utf8'));
assert(/from\s+['"]@\/lib\/treasury\/client['"]/.test(holdingsSrc),
  'A-guard · HoldingsPanel.tsx import từ @/lib/treasury/client');
assert(!/from\s+['"]@\/lib\/treasury\/fund-still-holding\.mjs['"]/.test(holdingsSrc),
  'A-guard · HoldingsPanel.tsx KHÔNG còn deep import @/lib/treasury/fund-still-holding.mjs');

// ─── VẾ B · CẠNH CŨ CHẾT ↔ CẠNH MỚI ĐÚNG NHÀ ───────────────────────────────
console.log('\n▪ B1 · DateRangePicker định nghĩa ĐÚNG 1 chỗ, ở src/components/timeframe/');
const PICKER_DEF_RE = /export\s+default\s+function\s+DateRangePicker\b/;
const pickerDefs = [];
for (const p of allTs) {
  const s = stripComments(readFileSync(p, 'utf8'));
  if (PICKER_DEF_RE.test(s)) pickerDefs.push(p);
}
assert(pickerDefs.length === 1 && pickerDefs[0] === NEW_PICKER,
  `B1 · DateRangePicker định nghĩa ĐÚNG 1 chỗ ở src/components/timeframe/ (đo ${pickerDefs.length}${pickerDefs.length > 1 ? ' · trùng: ' + pickerDefs.map(rel).join(' · ') : ''})`);

console.log('\n▪ B2 · 3 consumer import CÙNG specifier @/components/timeframe/DateRangePicker');
const NEW_SPECIFIER_RE = /from\s+['"]@\/components\/timeframe\/DateRangePicker['"]/;
for (const [name, p] of [
  ['expenses/page.tsx',         CONSUMER_EXPENSES],
  ['FundWorkspace.tsx',         CONSUMER_FUND],
  ['ReconciliationWorkspace.tsx', CONSUMER_RECON],
]) {
  const src = stripComments(readFileSync(p, 'utf8'));
  assert(NEW_SPECIFIER_RE.test(src),
    `B2 · ${name} import @/components/timeframe/DateRangePicker`);
}

console.log('\n▪ B3 · 0 file NGOÀI /expenses/ import từ expenses/_client (mọi specifier: alias + relative)');
// FIX-1 · F1 · trước đây regex neo cứng prefix `@/app/(dash)/` ⇒ import RELATIVE chéo route
// (VD `../../app/(dash)/expenses/_client/DateRangePicker`) không match. Nay bắt MỌI specifier
// trỏ vào `expenses/_client/` bất kể prefix (`@/`, `../`, `./`, tuyệt đối) — chuỗi
// `expenses/_client/` là đặc hiệu trong repo (một thư mục duy nhất). File BÊN TRONG cây
// expenses đã được skip ở dòng ngay dưới nên nội-route hợp lệ không bị oan.
const CROSS_ROUTE_RE = /from\s+['"][^'"]*expenses\/_client\//;
const crossHits = [];
for (const p of allTs) {
  if (p.startsWith(EXPENSES_DIR)) continue;
  const src = stripComments(readFileSync(p, 'utf8'));
  if (CROSS_ROUTE_RE.test(src)) crossHits.push(rel(p));
}
assert(crossHits.length === 0,
  `B3 · 0 file NGOÀI /expenses/ import từ expenses/_client (mọi specifier: alias + relative) (đo ${crossHits.length}${crossHits.length ? ': ' + crossHits.join(' · ') : ''})`);

// ── TỔNG KẾT ─────────────────────────────────────────────────────────────
console.log(`\n▶ kt/§TREASURY-2-DOORS: pass=${pass} fail=${fail}`);
if (fail > 0) process.exit(1);
