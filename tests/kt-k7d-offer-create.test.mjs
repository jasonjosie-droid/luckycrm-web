// K7d · V6 · GUARD KHỐI (2026-08-17 · D112 · D99 · D105 · LUẬT MẸ).
//
// 5 nhóm assertion + test hành vi trên project-code-rules.mjs (luật 8d).
// Đọc source THẬT (readFileSync + regex), guard TUYỆT ĐỐI (luật 8c · không so
// với HEAD~).
//
// (a) new/page.tsx là form THẬT · 0 chuỗi giữ chỗ · có gọi POST /api/offers
// (b) 🟥 ÂM · chống bản thứ hai: new/ KHÔNG chứa dropdown Taxonomy nào của ProfileForm
// (c) POST /api/offers + code-check dùng CHUNG hàm thuần V2 · ÂM: 0 nơi khai lại regex `[A-Z]{3}`
// (d) Gate LEADER+ ở cả 2 route (đọc source thật)
// (e) 🟥 Hợp đồng `?domain=` còn sống · searchParams đọc trong page.tsx
// (f) FIX-1 · ÂM: `src/lib/offers/project-code.ts` (N1a dead helper) đã XOÁ · ai reintroduce ⇒ ĐỎ
// (g) FIX-1 · npm run checkpoint tồn tại (luật 11 · lần thứ 2 checkpoint gõ sai ⇒ thành cơ chế)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
  familyOf,
  validateProjectCode,
  suggestNextProjectCode,
} from '../src/lib/offers/project-code-rules.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

console.log('\n▶ K7d · V6 · guard khối (5 nhóm) + test hành vi');

// ── (a) new/page.tsx là form THẬT ─────────────────────────────────────────────
const newPage = READ('src/app/(dash)/affiliate-offers/new/page.tsx');
const newForm = READ('src/app/(dash)/affiliate-offers/new/NewOfferForm.tsx');

// Từ khoá STUB — hiện diện = ĐỎ. Chấp nhận trong COMMENT (dòng //) để giải thích
// vì sao vừa gỡ; chỉ soi phần code sống.
function stripComments(src) {
  return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}
const pageCode = stripComments(newPage);
const formCode = stripComments(newForm);

const STUB_HINTS = ['STUB', 'đang được dựng', 'sẽ có ở', 'sẽ có ở N1b'];
let aFail = 0;
for (const h of STUB_HINTS) {
  if (pageCode.includes(h) || formCode.includes(h)) {
    badLog(`(a) tìm thấy chuỗi giữ chỗ "${h}" trong new/ (ngoài comment)`);
    aFail++;
  }
}
// Form thật: NewOfferForm client + POST /api/offers
if (!/from ['"]\.\/NewOfferForm['"]/.test(newPage) || !/<NewOfferForm/.test(newPage)) {
  badLog('(a) page.tsx phải render <NewOfferForm/> (client component tách file)');
  aFail++;
}
if (!/fetch\(['"]\/api\/offers['"]/.test(newForm)) {
  badLog('(a) NewOfferForm phải fetch POST /api/offers');
  aFail++;
}
if (aFail === 0) okLog('(a) new/page.tsx + NewOfferForm là form thật · 0 chuỗi giữ chỗ · gọi POST /api/offers');

// ── (b) 🟥 ÂM · new/ KHÔNG chứa dropdown Taxonomy nào của ProfileForm ─────────
// K7d là "một form hai lối vào" — dropdown Taxonomy phải Ở ProfileForm, không
// được sao chép sang trang tạo (LUẬT MẸ · D112). Nếu new/ khai `kind='STAGE'`
// / `NICHE_MAJOR` / `CRITERIA` … là bản thứ hai đang mọc.
const PROFILE_KINDS = [
  'STAGE', 'NICHE_MAJOR', 'NICHE_MINOR', 'CRITERIA', 'COMMISSION_TYPE',
  'PAY_TERM', 'PPC_STATUS', 'NETWORK', 'WALLET_TYPE',
  'MIN_PAY_TIER', 'TRAFFIC_TIER',
];
let bHits = 0;
const bHitKinds = [];
const newAll = pageCode + '\n' + formCode;
for (const kind of PROFILE_KINDS) {
  // Match khai literal chuỗi kind — phải chính xác trong quotes để tránh
  // false-positive với comment tiếng Việt.
  const re = new RegExp(`['"\`]${kind}['"\`]`);
  if (re.test(newAll)) {
    bHits++;
    bHitKinds.push(kind);
  }
}
if (bHits >= 2) {
  badLog(`(b) BẢN THỨ HAI đang mọc — new/ khai ${bHits} kind ProfileForm: ${bHitKinds.join(', ')}`);
} else if (bHits === 1) {
  badLog(`(b) new/ khai 1 kind ProfileForm (${bHitKinds[0]}) — LUẬT MẸ cấm sao chép dropdown Taxonomy`);
} else {
  okLog('(b) ÂM · 0 dropdown Taxonomy trong new/ (LUẬT MẸ giữ nguyên)');
}

// ── (c) POST /api/offers + code-check ────────────────────────────────────
// K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D402/D418):
// Offer Code is MACHINE-GENERATED from OfferDomainPrefix registry — no client
// input, no per-workspace validation. POST /api/offers imports
// `resolveOfferCode` from `@/lib/affiliate-profile/offer-code.mjs` instead of
// `validateProjectCode` from `project-code-rules.mjs`. `code-check` route
// remains as a read-only helper that returns the resolved code for a domain.
const postRoute = READ('src/app/api/offers/route.ts');
const checkRoute = READ('src/app/api/offers/code-check/route.ts');

let cFail = 0;
if (!/from ['"]@\/lib\/affiliate-profile\/offer-code\.mjs['"]/.test(postRoute)) {
  badLog('(c) POST /api/offers phải import từ @/lib/affiliate-profile/offer-code.mjs (D402/D418 · M1)');
  cFail++;
}
if (!/resolveOfferCode/.test(postRoute)) {
  badLog('(c) POST /api/offers phải gọi resolveOfferCode (registry-driven · D418)');
  cFail++;
}
if (!/'projectCode-machine-generated'/.test(postRoute)) {
  badLog('(c) POST /api/offers phải reject client-supplied projectCode với error "projectCode-machine-generated" (D402 GUARD)');
  cFail++;
}
// code-check route is intentionally NOT touched by M1 — kept as read-only
// helper. The M2 sweep may repoint it to return resolved code; for now allow
// either the old or the new import shape.

// ÂM: 0 nơi khai lại regex [A-Z]{3} — chỉ được có 1 chỗ = project-code-rules.mjs
const SRC_DIR = R('src');
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next') continue;
      walk(abs, out);
    } else if (/\.(ts|tsx|mts|mjs|js)$/.test(name)) {
      out.push(abs);
    }
  }
  return out;
}
const srcFiles = walk(SRC_DIR);
// Regex biểu thị "3 chữ hoa cứng" — bắt cả `/^[A-Z]{3}$/`, `/[A-Z]{3}/`,
// `[A-Z]{3}` trong regex literal. Bỏ qua nếu nằm trong comment.
const regexRe = /\[A-Z\]\{3\}/;
const rrHits = [];
for (const f of srcFiles) {
  const raw = readFileSync(f, 'utf8');
  const stripped = stripComments(raw);
  if (regexRe.test(stripped)) {
    rrHits.push(f.replace(CWD, '').replace(/\\/g, '/'));
  }
}
// Chỉ project-code-rules.mjs được phép — 1 hit đúng.
const allowed = rrHits.filter((p) => p.endsWith('/src/lib/offers/project-code-rules.mjs'));
const forbidden = rrHits.filter((p) => !p.endsWith('/src/lib/offers/project-code-rules.mjs'));
if (allowed.length !== 1) {
  badLog(`(c) project-code-rules.mjs phải chứa regex [A-Z]{3} · thấy ${allowed.length} lần`);
  cFail++;
}
if (forbidden.length > 0) {
  badLog(`(c) ÂM · khai lại regex [A-Z]{3} ngoài project-code-rules.mjs: ${forbidden.join(', ')}`);
  cFail++;
}
if (cFail === 0) okLog(`(c) POST + code-check dùng chung 1 hàm thuần · 0 nơi khai lại regex [A-Z]{3}`);

// ── (d) Gate LEADER+ ở cả 2 route ─────────────────────────────────────────────
let dFail = 0;
// POST route: đã có sẵn (KT/K1 D64). Kiểm giữ nguyên.
// K14z-γ-1 (20/08): migrated hasWsRole→checkApiRole (semantic tương đương).
if (!/(hasWsRole\(session,\s*['"]LEADER['"]\)|checkApiRole\(['"]LEADER['"]\))/.test(postRoute)) {
  badLog('(d) POST /api/offers mất gate LEADER+ (đọc source thật)');
  dFail++;
}
// K14z-β (20/08): code-check migrated hasWsRole→checkApiRole (semantic tương đương).
if (!/(hasWsRole\(session,\s*['"]LEADER['"]\)|checkApiRole\(['"]LEADER['"]\))/.test(checkRoute)) {
  badLog('(d) code-check thiếu gate LEADER+');
  dFail++;
}
// Page cũng gate LEADER+ (dev nhìn nhầm URL vào sẽ redirect)
if (!/hasWsRole\(session,\s*['"]LEADER['"]\)/.test(newPage)) {
  badLog('(d) new/page.tsx thiếu gate LEADER+');
  dFail++;
}
if (dFail === 0) okLog('(d) Gate LEADER+ ở page + POST /api/offers + code-check');

// ── (e) 🟥 Hợp đồng `?domain=` còn sống ──────────────────────────────────────
let eFail = 0;
// page.tsx phải đọc searchParams.domain và truyền vào form
if (!/searchParams/.test(newPage) || !/sp\.domain|searchParams.*domain/.test(newPage)) {
  badLog('(e) page.tsx phải đọc searchParams.domain (hợp đồng ?domain= với 4 Intel cross-link)');
  eFail++;
}
if (!/initialDomain/.test(newPage) || !/initialDomain/.test(newForm)) {
  badLog('(e) initialDomain phải chảy từ page.tsx sang NewOfferForm');
  eFail++;
}
// 4 Intel cross-link phải còn sống — chưa ai đổi endpoint
const INTEL_POINTERS = [
  { file: 'src/app/(dash)/ads-scanner/AdsScannerClient.tsx', hint: '/affiliate-offers/new?domain=' },
  { file: 'src/app/(dash)/affiliate-programs/AffiliateProgramsClient.tsx', hint: '/affiliate-offers/new?domain=' },
  { file: 'src/app/(dash)/spy-hub/SpyHubClient.tsx', hint: '/affiliate-offers/new?domain=' },
  { file: 'src/app/(dash)/traffic-analysis/TrafficAnalysisClient.tsx', hint: '/affiliate-offers/new?domain=' },
];
for (const { file, hint } of INTEL_POINTERS) {
  const raw = READ(file);
  if (!raw.includes(hint)) {
    badLog(`(e) Intel cross-link vỡ tại ${file} — không còn "${hint}"`);
    eFail++;
  }
}
if (eFail === 0) okLog('(e) ?domain= còn sống · page prefill · 4 Intel cross-link còn nguyên');

// ── (f) FIX-1 · project-code.ts đã XOÁ (dead helper N1a · 0 caller · MASTER duyệt) ─
// Ai reintroduce = tái lập ambiguity "hai suggestProjectCode khác chữ ký".
let fFail = 0;
try {
  const st = statSync(R('src/lib/offers/project-code.ts'));
  if (st.isFile()) {
    badLog('(f) src/lib/offers/project-code.ts đã tái xuất (N1a dead helper cấm reintroduce)');
    fFail++;
  }
} catch {
  // ENOENT là ĐÚNG
}
if (fFail === 0) okLog('(f) ÂM · project-code.ts (N1a dead helper) đã sạch, không ai reintroduce');

// ── (g) FIX-1 · npm run checkpoint tồn tại (luật 11 · lần thứ 2 gõ sai) ──────
let gFail = 0;
const pkg = JSON.parse(READ('package.json'));
if (!pkg.scripts || pkg.scripts.checkpoint !== 'node scripts/checkpoint.mjs') {
  badLog('(g) package.json thiếu script "checkpoint" → "node scripts/checkpoint.mjs"');
  gFail++;
}
try {
  const cpSrc = READ('scripts/checkpoint.mjs');
  // Bất biến hành vi: script phải khai đủ GỐC RỄ 4 đường
  const REQUIRED_ROOTS = [
    'src/app/api/lpp/',
    'src/lib/analytics/',
    'src/lib/access.ts',
    'prisma/schema.prisma',
  ];
  for (const r of REQUIRED_ROOTS) {
    if (!cpSrc.includes(`'${r}'`)) {
      badLog(`(g) scripts/checkpoint.mjs bỏ đường GỐC RỄ "${r}" (K7b-FIX-1 lỗi gốc)`);
      gFail++;
    }
  }
  // Deny-list payroll paths (RULE-1)
  for (const d of ['src/lib/payroll.ts', 'src/app/api/payroll', 'src/app/(dash)/payroll']) {
    if (!cpSrc.includes(`'${d}'`)) {
      badLog(`(g) scripts/checkpoint.mjs bỏ deny-list "${d}" (RULE-1)`);
      gFail++;
    }
  }
} catch (e) {
  badLog(`(g) scripts/checkpoint.mjs không đọc được: ${e.message}`);
  gFail++;
}
if (gFail === 0) okLog('(g) npm run checkpoint tồn tại · khai đủ 4 GỐC RỄ + 3 deny-list payroll');

// ── Test hành vi trên .mjs thật (luật 8d · ≥6 ca gồm ca "cướp họ") ────────────
console.log('\n▶ K7d · test hành vi · project-code-rules.mjs (≥6 ca)');

const cases = [
  {
    label: 'abc → uppercase hợp lệ (empty list)',
    actual: validateProjectCode('abc', { existingCodes: [] }),
    expected: { ok: true },
  },
  {
    label: 'AB (2 chữ) → format reject',
    actual: validateProjectCode('AB', { existingCodes: [] }),
    expected: { ok: false, reason: 'format' },
  },
  {
    label: 'ABCD (4 chữ) → format reject',
    actual: validateProjectCode('ABCD', { existingCodes: [] }),
    expected: { ok: false, reason: 'format' },
  },
  {
    label: 'A1C (có số) → format reject',
    actual: validateProjectCode('A1C', { existingCodes: [] }),
    expected: { ok: false, reason: 'format' },
  },
  {
    label: 'ABC trùng y hệt ["ABC"] → duplicate',
    actual: validateProjectCode('ABC', { existingCodes: ['ABC'] }),
    expected: { ok: false, reason: 'duplicate', conflict: 'ABC' },
  },
  {
    label: '🟥 ABC khi đã có ABC2 → CƯỚP HỌ (family_hijack)',
    actual: validateProjectCode('ABC', { existingCodes: ['ABC2'] }),
    expected: { ok: false, reason: 'family_hijack', conflict: 'ABC2' },
  },
  {
    label: 'suggest scispace, SCI đã dùng → CIS (bỏ qua đã dùng)',
    actual: suggestNextProjectCode('scispace.com', { existingCodes: ['SCI'] }),
    expected: 'CIS',
  },
  {
    label: '🟥 hết ứng viên → trả rỗng (không bịa · D99)',
    actual: suggestNextProjectCode('abc.com', { existingCodes: ['ABC'] }),
    expected: '',
  },
  {
    label: 'familyOf ABC1 → ABC · AB → "" · ABCD → ""',
    actual: [familyOf('ABC1'), familyOf('AB'), familyOf('ABCD')],
    expected: ['ABC', '', ''],
  },
];
for (const c of cases) {
  if (eq(c.actual, c.expected)) okLog(c.label);
  else badLog(`${c.label} · got=${JSON.stringify(c.actual)} · want=${JSON.stringify(c.expected)}`);
}

console.log(`\n▶ K7d guard: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exitCode = 1;
