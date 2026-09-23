// K7e · TRIM · GỢI Ý TÊN · DÁN HÀNG LOẠT · ĐÓNG LỖ projectCode
// (2026-08-17 · D113 · D99 · D112 · E12 · E13 · E14)
//
// PHẦN 1 — Guard khối (6 nhóm assertion) · đọc SOURCE THẬT (luật 8c · 8d).
//   (a) 🟥 ÂM · 0 hàm normalize domain thứ hai · form IMPORT domain-normalize.mjs
//   (b) 🟥 ÂM · 16 prefix khai ĐÚNG MỘT CHỖ (suggest-offer-name.mjs)
//   (c) 🟥 Bulk dùng lại đường ghi POST /api/offers · ÂM: 0 affiliateOffer.create ngoài whitelist
//   (d) Gate LEADER+ ở mọi cửa bulk (page + POST + code-check)
//   (e) 🟥 Migration index UPPER("projectCode") + WHERE projectCode IS NOT NULL · POST bắt P2002 → 409
//   (f) 🟥 ÂM · mọi truy vấn AffiliateOffer writer đều có workspaceId
//
// PHẦN 2 — Test HÀNH VI trên .mjs thật (luật 8d) — ≥8 ca gồm 5 ca chuẩn D113c
//   + U+2066 (Sheets copy) + full URL + cờ dirty (D113d "không cản trở").
//
// 4 cặp đột biến 2 chiều (chạy tay khi verify · backup NGOÀI repo):
//   #1 bỏ nameDirty check → test dirty ĐỎ
//   #2 gọi normalize trong onChange → guard (a) ĐỎ (`www.` bị nuốt)
//   #3 chép 16 prefix sang file 2 → guard (b) ĐỎ
//   #4 bỏ WHERE khỏi index → guard (e) ĐỎ (SQL sống, không đọc comment)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
  suggestOfferName,
  applyDomainBlur,
  SUGGEST_SKIP_PREFIXES,
} from '../src/lib/offers/suggest-offer-name.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

function stripComments(src) {
  return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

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

console.log('\n▶ K7e · V6 · guard khối (6 nhóm)');

const newForm = READ('src/app/(dash)/affiliate-offers/new/NewOfferForm.tsx');
const newPage = READ('src/app/(dash)/affiliate-offers/new/page.tsx');
const postRoute = READ('src/app/api/offers/route.ts');
const checkRoute = READ('src/app/api/offers/code-check/route.ts');
const suggestMjs = READ('src/lib/offers/suggest-offer-name.mjs');

// ── (a) 🟥 ÂM · 0 hàm normalize domain thứ hai · form IMPORT ──────────────────
{
  let aFail = 0;
  // Form phải import từ SỐ NGUỒN (domain-normalize.mjs — RULE-3).
  if (!/from ['"]@\/lib\/domain-normalize\.mjs['"]/.test(newForm)) {
    badLog('(a) NewOfferForm.tsx phải IMPORT @/lib/domain-normalize.mjs (V1 · trim onBlur)');
    aFail++;
  }
  // suggest-offer-name.mjs cũng import (không tự viết lại).
  if (!/from ['"]\.\.\/domain-normalize\.mjs['"]/.test(suggestMjs)) {
    badLog('(a) suggest-offer-name.mjs phải IMPORT domain-normalize.mjs (RULE-3 · applyDomainBlur)');
    aFail++;
  }
  // ÂM: KHÔNG ai viết hàm cùng chữ ký `function normalizeDomain(...)` ngoài
  // src/lib/domain-normalize.mjs. Đây là chống bản thứ hai kiểu E14 vòng ngược.
  const srcFiles = walk(R('src'));
  const normalizeDeclRe = /function\s+normalizeDomain\s*\(/;
  const normalizeHits = [];
  for (const f of srcFiles) {
    const raw = readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    if (normalizeDeclRe.test(stripped)) {
      normalizeHits.push(f.replace(CWD, '').replace(/\\/g, '/'));
    }
  }
  const allowed = normalizeHits.filter((p) => p.endsWith('/src/lib/domain-normalize.mjs'));
  const forbidden = normalizeHits.filter((p) => !p.endsWith('/src/lib/domain-normalize.mjs'));
  if (allowed.length !== 1) {
    badLog(`(a) domain-normalize.mjs phải chứa 1 khai báo normalizeDomain · thấy ${allowed.length}`);
    aFail++;
  }
  if (forbidden.length > 0) {
    badLog(`(a) ÂM · hàm normalize domain thứ hai xuất hiện ở: ${forbidden.join(', ')}`);
    aFail++;
  }
  // 🟥 D113b · V1 · trim CHỈ ở onBlur — CẤM chạy giữa lúc gõ (nuốt `www.`).
  // Đo bằng: block <input id="k7d-domain" ... /> (multiline). onChange KHÔNG
  // được có `normalizeDomain(` hay `applyDomainBlur(` trực tiếp.
  const domainBlockRe = /<input[\s\S]{0,800}?id="k7d-domain"[\s\S]{0,800}?\/>/;
  const domainBlockMatch = newForm.match(domainBlockRe);
  if (!domainBlockMatch) {
    badLog('(a) không tìm thấy block <input id="k7d-domain" ... /> (V1)');
    aFail++;
  } else {
    const block = domainBlockMatch[0];
    if (/onChange=\{[^}]*normalizeDomain\(/.test(block) || /onChange=\{[^}]*applyDomainBlur\(/.test(block)) {
      badLog('(a) 🟥 onChange domain KHÔNG được gọi normalizeDomain/applyDomainBlur (nuốt `www.` giữa lúc gõ · D113b)');
      aFail++;
    }
    if (!/onBlur=\{handleDomainBlur\}/.test(block)) {
      badLog('(a) onBlur ô domain phải gọi handleDomainBlur (V1 · trim onBlur)');
      aFail++;
    }
  }
  if (!/applyDomainBlur\(/.test(newForm)) {
    badLog('(a) NewOfferForm.tsx phải gọi applyDomainBlur (K7e V1 · reducer 1 nguồn)');
    aFail++;
  }
  if (aFail === 0) okLog('(a) 0 hàm normalize domain thứ hai · form + suggest cùng import 1 nguồn · onChange KHÔNG normalize');
}

// ── (b) 🟥 ÂM · 16 prefix khai ĐÚNG MỘT CHỖ ──────────────────────────────────
// Nếu ai copy toàn bộ danh sách sang file khác ⇒ ĐỎ. Đo bằng: file khác chứa
// ≥3 prefix (in quotes) là bằng chứng bản chép.
{
  let bFail = 0;
  const PREFIXES = ['www', 'shop', 'store', 'try', 'app', 'start', 'get',
    'us', 'uk', 'eu', 'es', 'de', 'ca', 'au', 'kr', 'mx'];

  // Danh sách phải đúng ở suggest-offer-name.mjs (SUGGEST_SKIP_PREFIXES).
  const srcStripped = stripComments(suggestMjs);
  const missing = PREFIXES.filter((p) => !new RegExp(`['"\`]${p}['"\`]`).test(srcStripped));
  if (missing.length > 0) {
    badLog(`(b) suggest-offer-name.mjs thiếu prefix: ${missing.join(', ')}`);
    bFail++;
  }

  // ÂM: file nào khác chứa ≥3 prefix là bản chép.
  // K-ADS-SCANNER-UX-EXTRACT CP-1 exemption: `src/lib/ai/gemini-vision.ts` carries a
  // TLD allow-list for FQDN validation of Vision-returned domain strings
  // (parseDomainResponse · L8). Its intent is *ccTLD validation*, not domain-prefix
  // dedupe; overlap with SUGGEST_SKIP_PREFIXES (us/uk/de/ca/au/kr/mx …) is
  // coincidental and does NOT constitute a copy of the K7e prefix list.
  const K7E_PREFIX_SCAN_EXEMPT = ['/lib/ai/gemini-vision.ts', '\\lib\\ai\\gemini-vision.ts'];
  const srcFiles = walk(R('src'))
    .filter((f) => !f.endsWith('/suggest-offer-name.mjs') && !f.endsWith('\\suggest-offer-name.mjs'))
    .filter((f) => !K7E_PREFIX_SCAN_EXEMPT.some((suf) => f.endsWith(suf)));
  const badFiles = [];
  for (const f of srcFiles) {
    const raw = readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    let hits = 0;
    for (const p of PREFIXES) {
      // In quotes để tránh false-positive với text tiếng Việt.
      if (new RegExp(`['"\`]${p}['"\`]`).test(stripped)) hits++;
    }
    if (hits >= 3) {
      badFiles.push(`${f.replace(CWD, '').replace(/\\/g, '/')} (${hits}/16 prefix)`);
    }
  }
  if (badFiles.length > 0) {
    badLog(`(b) ÂM · bản chép prefix (≥3 khớp) ở: ${badFiles.join(' · ')}`);
    bFail++;
  }
  if (bFail === 0) okLog('(b) 16 prefix khai ĐÚNG 1 chỗ (suggest-offer-name.mjs) · 0 bản chép ≥3 prefix ở nơi khác');
}

// ── (c) 🟥 Bulk dùng lại đường ghi POST /api/offers · ÂM: 0 affiliateOffer.create ngoài ─
{
  let cFail = 0;
  // Bulk section (trong NewOfferForm.tsx) phải fetch POST /api/offers.
  if (!/fetch\(['"]\/api\/offers['"][\s\S]{0,400}method:\s*['"]POST['"]/.test(newForm)) {
    badLog('(c) Bulk phải fetch POST /api/offers (dùng lại đường ghi cũ · cấm route mới)');
    cFail++;
  }
  // ÂM: KHÔNG THÊM MỚI call site cho affiliateOffer.create ngoài whitelist đo
  // tại HEAD ccda48d (trước K7e). 3 call site cũ đã tồn tại có lý do độc lập:
  //   - src/app/api/offers/route.ts        · POST /api/offers (đường ghi chính · V6c)
  //   - src/app/api/commission/manual/route.ts · auto-create khi commission có domain mới
  //   - src/lib/commission-import.ts       · import commission từ file
  //   - src/lib/offer-matcher.ts           · offer matcher auto-create khi khớp CID
  // K7e THÊM CALL SITE MỚI ⇒ phải cập nhật whitelist + giải thích ở đây.
  const CREATE_WHITELIST = new Set([
    '/src/app/api/offers/route.ts',
    '/src/app/api/commission/manual/route.ts',
    '/src/lib/commission-import.ts',
    '/src/lib/offer-matcher.ts',
  ]);
  const srcFiles = walk(R('src'));
  const createRe = /affiliateOffer\.create\b/;
  const createHits = [];
  for (const f of srcFiles) {
    const raw = readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    if (createRe.test(stripped)) {
      createHits.push(f.replace(CWD, '').replace(/\\/g, '/'));
    }
  }
  const outsideWhitelist = createHits.filter((p) => !CREATE_WHITELIST.has(p));
  if (outsideWhitelist.length > 0) {
    badLog(`(c) ÂM · affiliateOffer.create MỚI ngoài whitelist: ${outsideWhitelist.join(', ')}`);
    cFail++;
  }
  // Chính POST /api/offers/route.ts vẫn phải giữ 1 call (đường ghi chính).
  if (!createHits.includes('/src/app/api/offers/route.ts')) {
    badLog('(c) POST /api/offers/route.ts mất affiliateOffer.create (đường ghi chính V6c)');
    cFail++;
  }
  // ÂM: không có route mới /api/offers/bulk (bulk phải dùng POST /api/offers trong loop client).
  try {
    const bulkRoute = statSync(R('src/app/api/offers/bulk/route.ts'));
    if (bulkRoute.isFile()) {
      badLog('(c) src/app/api/offers/bulk/route.ts đã mọc — CẤM route ghi thứ hai (V6c)');
      cFail++;
    }
  } catch { /* ENOENT là ĐÚNG */ }
  if (cFail === 0) okLog('(c) Bulk dùng lại POST /api/offers · affiliateOffer.create ĐÚNG 1 chỗ · không route ghi mới');
}

// ── (d) Gate LEADER+ ở mọi cửa bulk ──────────────────────────────────────────
{
  let dFail = 0;
  if (!/hasWsRole\(session,\s*['"]LEADER['"]\)/.test(newPage)) {
    badLog('(d) new/page.tsx mất gate LEADER+ (khớp POST · V5 quyền bulk)');
    dFail++;
  }
  // K14z-γ-1 (20/08): postRoute migrated hasWsRole→checkApiRole (semantic tương đương).
  if (!/(hasWsRole\(session,\s*['"]LEADER['"]\)|checkApiRole\(['"]LEADER['"]\))/.test(postRoute)) {
    badLog('(d) POST /api/offers mất gate LEADER+');
    dFail++;
  }
  // K14z-β (20/08): code-check migrated hasWsRole→checkApiRole (semantic tương đương).
  if (!/(hasWsRole\(session,\s*['"]LEADER['"]\)|checkApiRole\(['"]LEADER['"]\))/.test(checkRoute)) {
    badLog('(d) code-check mất gate LEADER+');
    dFail++;
  }
  if (dFail === 0) okLog('(d) Gate LEADER+ ở page + POST + code-check');
}

// ── (e) 🟥 Migration UNIQUE INDEX + POST bắt P2002 → 409 ─────────────────────
{
  let eFail = 0;
  // Migration K7e phải có index UNIQUE UPPER("projectCode") WHERE projectCode IS NOT NULL.
  const migPath = 'prisma/migrations/20260817010000_kt_k7e_project_code_unique/migration.sql';
  let migSql;
  try {
    migSql = READ(migPath);
  } catch {
    badLog(`(e) không đọc được migration ${migPath}`);
    eFail++;
    migSql = '';
  }
  // Strip SQL comments (`-- ...` lines) — chỉ soi SQL sống. Bằng chứng E13: comment
  // có `WHERE "projectCode" IS NOT NULL` sẽ khiến guard xanh giả nếu không strip.
  const migSqlLive = migSql
    .split(/\r?\n/)
    .filter((line) => !/^\s*--/.test(line))
    .join('\n');
  // Neo cú pháp — không đếm dòng (E15 · bất biến hành vi).
  if (!/CREATE\s+UNIQUE\s+INDEX/i.test(migSqlLive)) {
    badLog('(e) migration K7e thiếu CREATE UNIQUE INDEX (soi SQL sống, bỏ comment)');
    eFail++;
  }
  if (!/UPPER\("projectCode"\)/i.test(migSqlLive)) {
    badLog('(e) migration K7e index phải chuẩn hoá bằng UPPER("projectCode") (SQL ↔ app cùng luật)');
    eFail++;
  }
  if (!/WHERE\s+"projectCode"\s+IS\s+NOT\s+NULL/i.test(migSqlLive)) {
    badLog('(e) migration K7e phải có WHERE "projectCode" IS NOT NULL (partial · NULL không đụng nhau)');
    eFail++;
  }
  if (!/"workspaceId"/.test(migSqlLive)) {
    badLog('(e) migration K7e index phải trong scope workspaceId (multi-tenant)');
    eFail++;
  }

  // POST /api/offers phải bắt P2002 và phân biệt projectCode vs domain.
  const postStripped = stripComments(postRoute);
  if (!/['"]P2002['"]/.test(postStripped)) {
    badLog('(e) POST /api/offers thiếu bắt Prisma error P2002');
    eFail++;
  }
  if (!/duplicate-projectCode/.test(postStripped)) {
    badLog('(e) POST /api/offers thiếu nhánh 409 duplicate-projectCode (K7e V4)');
    eFail++;
  }
  if (!/status:\s*409/.test(postStripped)) {
    badLog('(e) POST /api/offers thiếu status 409 (nhánh duplicate)');
    eFail++;
  }
  if (eFail === 0) okLog('(e) Migration K7e index đúng luật + POST bắt P2002 → 409 duplicate-projectCode');
}

// ── (f) 🟥 ÂM · mọi truy vấn K7e mới đều có workspaceId ──────────────────────
// Giữ tính chất "không leak chéo nhóm" MASTER đo ở ccda48d mục 2.
//
// Phạm vi ĐO: WRITER path của POST /api/offers (từ `export async function POST`
// trở xuống) + toàn bộ code-check. GET picker/list KHÔNG kiểm ở đây — nó có
// `session.isElevated` exception có chủ đích (K12/D110 · Mastermind view-all)
// nên không thể so bằng regex thô. Guard riêng cho picker/list nằm ở khối
// khác (K12 · HF-WS-SOURCE).
{
  let fFail = 0;
  const check = (label, src) => {
    const queries = (src.match(/prisma\.affiliateOffer\.(findMany|findFirst|findUnique|count|aggregate|groupBy)/g) || []).length;
    const re = /prisma\.affiliateOffer\.(findMany|findFirst|findUnique|count|aggregate|groupBy)[\s\S]{0,600}?workspaceId/g;
    const withWs = (src.match(re) || []).length;
    if (queries !== withWs) {
      badLog(`(f) ${label} · ${queries - withWs}/${queries} truy vấn affiliateOffer THIẾU workspaceId`);
      fFail++;
    }
  };
  // POST writer path = từ `export async function POST` trở xuống.
  const postIdx = postRoute.indexOf('export async function POST');
  if (postIdx < 0) {
    badLog('(f) POST /api/offers · không tìm thấy export async function POST');
    fFail++;
  } else {
    check('POST /api/offers (writer)', stripComments(postRoute.slice(postIdx)));
  }
  check('code-check', stripComments(checkRoute));
  if (fFail === 0) okLog('(f) POST writer + code-check · mọi truy vấn AffiliateOffer đều có workspaceId (không leak chéo)');
}

// ─── PHẦN 2 · TEST HÀNH VI · suggest-offer-name.mjs (≥8 ca · luật 8d) ────────
const eq = (a, b, label) => {
  if (JSON.stringify(a) === JSON.stringify(b)) okLog(label);
  else badLog(`${label} · got=${JSON.stringify(a)} · want=${JSON.stringify(b)}`);
};

console.log('\n▶ K7e · suggestOfferName · 5 ca chuẩn D113c');
eq(suggestOfferName('scispace.com'),     'Scispace',   'scispace.com → Scispace');
eq(suggestOfferName('shop.everbee.io'),  'Everbee',    'shop.everbee.io → Everbee (skip shop)');
eq(suggestOfferName('watt-cycle.com'),   'Watt Cycle', 'watt-cycle.com → Watt Cycle (dash → space)');
eq(suggestOfferName('us.keychron.com'),  'Keychron',   'us.keychron.com → Keychron (skip us)');
eq(suggestOfferName('localhost'),        'Localhost',  'localhost → Localhost (1 label)');

console.log('\n▶ K7e · suggestOfferName · ca hỗn hợp');
eq(suggestOfferName('https://www.watt-cycle.com/a?b=1'), 'Watt Cycle',
  'https://www.watt-cycle.com/a?b=1 → Watt Cycle (strip scheme + www + path + query)');
eq(suggestOfferName('⁦https://www.watt-cycle.com/a?b=1⁩'), 'Watt Cycle',
  'U+2066 + U+2069 (Sheets copy) → Watt Cycle (strip directional isolate)');
eq(suggestOfferName('mx.example.com'),   'Example',    'mx.example.com → Example (skip mx · prefix cuối danh sách)');

console.log('\n▶ K7e · suggestOfferName · ca ranh giới');
eq(suggestOfferName(''),                 null,         'empty → null');
eq(suggestOfferName(null),               null,         'null → null');
eq(suggestOfferName(undefined),          null,         'undefined → null');
eq(suggestOfferName(123),                null,         'number → null');
eq(suggestOfferName('   '),              null,         'whitespace only → null');
eq(suggestOfferName('.com'),             null,         '.com (empty first label) → null');
eq(suggestOfferName('shop.'),            'Shop',       'shop. (trailing dot) → Shop (fallback nhãn đầu)');
if (SUGGEST_SKIP_PREFIXES.length === 16) {
  okLog('SUGGEST_SKIP_PREFIXES có đúng 16 phần tử (D113c)');
} else {
  badLog(`SUGGEST_SKIP_PREFIXES phải có 16 phần tử · got ${SUGGEST_SKIP_PREFIXES.length}`);
}

console.log('\n▶ K7e · applyDomainBlur · cờ dirty (D113d)');
// 🟥 CA CỐT LÕI: tên đã sửa + đổi domain ⇒ tên KHÔNG đổi.
eq(
  applyDomainBlur({ currentName: 'SciSpace VN', nameDirty: true, newDomain: 'everbee.io' }),
  { domain: 'everbee.io', name: 'SciSpace VN' },
  '🟥 dirty=true + đổi domain → GIỮ tên người dùng (D113d "không cản trở")',
);
eq(
  applyDomainBlur({ currentName: '', nameDirty: false, newDomain: 'scispace.com' }),
  { domain: 'scispace.com', name: 'Scispace' },
  'dirty=false + newDomain=scispace.com → tên = Scispace',
);
eq(
  applyDomainBlur({ currentName: '', nameDirty: false, newDomain: 'https://www.scispace.com/x?y=1' }),
  { domain: 'scispace.com', name: 'Scispace' },
  'blur trim scheme+www+path → scispace.com + tên Scispace',
);
eq(
  applyDomainBlur({ currentName: 'Prev', nameDirty: false, newDomain: '' }),
  { domain: '', name: 'Prev' },
  'domain rỗng → giữ tên cũ (không ghi đè null)',
);
eq(
  applyDomainBlur({ currentName: 'Prev', nameDirty: false, newDomain: '.com' }),
  { domain: '.com', name: 'Prev' },
  'suggest không ra được → giữ tên cũ (không ghi đè bằng null)',
);

console.log(`\n▶ K7e: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exitCode = 1;
