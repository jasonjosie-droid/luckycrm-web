// IA/Nt-2 (2026-08-13) · SOURCE-TRUTH GUARD cho SpyHub + Traffic Analysis vỏ demo.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts). PLAN §4.5k row (2)+(4) chốt 6+6 <th> SpyHub
// (2 bảng) · 11 <th> Traffic. §4.5k+ row T2/T5/T6 gánh 3 V phụ Nt-2:
//   T5 → V2b (TrendBadge D10 mix nhầm: `↗↘→?` → Icon slug 4 loại)
//   T2 → V2c (log console token `[ok]/[err]/[run]/[stop]` → LogEntry+<Icon>)
//   T6 → V2d (api/search dead icon field 6 emoji → gỡ)
//
// Bất biến kiểm 8 nhóm (EXECUTOR §15b V3):
//
//   (a)  SpyHubClient: 6 <th> trong khối {tab === 'domains'} (line ~193-201)
//        + 6 <th> trong khối {tab === 'advertisers'} (line ~237-244) = 12 tổng.
//        Whitelist THEO LABEL từng bảng — chống cook nghe demo cắt còn 4 hoặc
//        gộp nhầm cột giữa 2 bảng (Advertiser ID + Quốc gia THUỘC bảng
//        Advertisers, KHÔNG bảng Domain).
//   (a2) SOURCES array 6 entry (all/manual/extension/ads_scanner/traffic/affiliate)
//        — chống cắt Extension (kênh Chrome context-menu, API POST source='extension'
//        còn dùng ở SpyHubClient.tsx:269-289).
//   (b)  TrafficAnalysisClient: 11 <th> whitelist theo LABEL (checkbox + 10 nội dung).
//        DEMO_NOTES §1 line 237 confirm 11 cột.
//   (c)  SpyHub 2 tab (Domain library · Advertisers library),
//        Traffic 0 tab (chỉ statusFilter dropdown, không có viewMode).
//   (d)  Client fetch 4 URL path pattern traffic-batches:
//        · /api/traffic-batches                   (list/create/delete)
//        · /api/traffic-batches/${id}             (load/patch)
//        · /api/traffic-batches/${id}/enrich      (SSE)
//        · /api/traffic-batches/${id}/matching    (ad matching)
//        Route thật 7 handler / 4 file, guard bám 4 pattern client-side.
//   (e)  TrendBadge D10: TrafficAnalysisClient KHÔNG chứa literal `icon: '↗'`,
//        `icon: '↘'`, `icon: '→'` (regex neo). grep `Icon name="trending_`
//        ≥ 3 hit (H1 + Uptrend + Downtrend + Neutral). Registry `icons.tsx`
//        có 4 slug: trending_up/trending_down/trending_flat/help_outline.
//   (f)  Log console (§15 QUY ƯỚC): token `[ok]/[err]/[run]/[stop]` = 0,
//        LEVEL_SLUG có mặt ≥ 1 (bảng ánh xạ shared).
//   (g)  api/search dead field: 0 field `icon: '<emoji>'` (regex 1-3 char);
//        control DƯƠNG `label:` ≥ 6 (chứng minh phép đo phân biệt).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §15b mẫu):
//   • SAI (a): xoá `<th>Advertiser ID</th>` khỏi SpyHubClient → ĐỎ ·
//     ĐÚNG-KHÁC-XANH: rename `<th>Advertiser ID</th>` → `<th>Adv ID</th>` (giữ 6) → ĐỎ
//     (whitelist neo literal — rename cũng bắt).
//   • SAI (a2): xoá entry `extension` khỏi SOURCES → ĐỎ ·
//     ĐÚNG-KHÁC-XANH: rename v `'extension'` → `'ext'` giữ 6 entry → ĐỎ (label neo).
//   • SAI (d): xoá path `/api/traffic-batches/${id}/enrich` → ĐỎ ·
//     ĐÚNG-KHÁC-XANH: bọc fetch trong wrapper `apiCall(url)` → XANH.
//   • SAI (e): revert 1 dòng `icon: '↗'` vào TrendBadge → ĐỎ ·
//     ĐÚNG-KHÁC-XANH: rename Icon import `{ Icon }` → `{ Icon as MatIcon }` → XANH.
//   • SAI (f): chèn 1 dòng `addLog('[ok] test')` → ĐỎ ·
//     ĐÚNG-KHÁC-XANH: đổi tên biến nội bộ → XANH.
//   • SAI (g): thêm lại 1 icon field `icon: '›'` → ĐỎ ·
//     ĐÚNG-KHÁC-XANH: đổi comment `IA/Nt-2 V2d` → XANH.
//
// Revert bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SPYHUB_FILE = join(ROOT, 'src', 'app', '(dash)', 'spy-hub', 'SpyHubClient.tsx');
const TRAFFIC_FILE = join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', 'TrafficAnalysisClient.tsx');
const ICONS_FILE = join(ROOT, 'src', 'components', 'shell', 'icons.tsx');
const SEARCH_ROUTE_FILE = join(ROOT, 'src', 'app', 'api', 'search', 'route.ts');

// Strip comment (line + block + JSX) — luật `stripComments` từ Nt-1.
function stripComments(src) {
  let out = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/Nt-2 · SpyHub + Traffic Analysis vỏ demo source-truth guard');

const spySrc = readFileSync(SPYHUB_FILE, 'utf8');
const spyCode = stripComments(spySrc);
const trafSrc = readFileSync(TRAFFIC_FILE, 'utf8');
const trafCode = stripComments(trafSrc);
const iconsSrc = readFileSync(ICONS_FILE, 'utf8');
const searchSrc = readFileSync(SEARCH_ROUTE_FILE, 'utf8');
const searchCode = stripComments(searchSrc);

// ─── (a) SpyHub 6+6 <th> theo tab · whitelist LABEL từng bảng ─────────────
console.log('\n▪ (a) SpyHubClient 6 <th> Domain tab + 6 <th> Advertisers tab');

const TH_DOMAIN_EXPECTED = ['Domain', 'Nguồn', 'Notes', 'Đã thêm'];  // +2 blank (checkbox + action)
const TH_ADV_EXPECTED    = ['Nhà quảng cáo', 'Advertiser ID', 'Quốc gia', 'Đã thêm'];  // +2 blank

// Cắt block per tab để đếm chính xác — dùng anchor {tab === '<name>' &&
// Domain block: từ {tab === 'domains' đến trước {tab === 'advertisers'
// Advertisers block: từ {tab === 'advertisers' đến trước <details (info panel tail)
const domainStart = spyCode.search(/\{\s*tab\s*===\s*['"]domains['"]\s*&&/);
const advStart    = spyCode.search(/\{\s*tab\s*===\s*['"]advertisers['"]\s*&&/);
const detailsStart = spyCode.search(/<details\b/);
assert(domainStart >= 0, '(a) tìm được block {tab === "domains"}');
assert(advStart    >= 0, '(a) tìm được block {tab === "advertisers"}');
assert(detailsStart > advStart, '(a) <details> panel nằm sau Advertisers block');

const domainBlock = spyCode.slice(domainStart, advStart);
const advBlock    = spyCode.slice(advStart, detailsStart);

const thDomainCount = (domainBlock.match(/<th\b/g) || []).length;
const thAdvCount    = (advBlock.match(/<th\b/g) || []).length;
assert(thDomainCount === 6, `(a) Domain tab có 6 <th> (thấy ${thDomainCount})`);
assert(thAdvCount    === 6, `(a) Advertisers tab có 6 <th> (thấy ${thAdvCount})`);

for (const lbl of TH_DOMAIN_EXPECTED) {
  assert(domainBlock.includes(lbl), `(a) Domain tab chứa label "${lbl}"`);
  // Guard chống trộn: label Domain KHÔNG được xuất hiện trong Advertisers block trừ khi trùng ngẫu nhiên
}
for (const lbl of TH_ADV_EXPECTED) {
  assert(advBlock.includes(lbl), `(a) Advertisers tab chứa label "${lbl}"`);
}

// Chống gộp cột giữa 2 bảng: Advertiser ID + Quốc gia CHỈ có trong Advertisers tab
assert(!domainBlock.includes('Advertiser ID'),
  '(a-guard) Domain tab KHÔNG có "Advertiser ID" (thuộc bảng Advertisers)');
assert(!domainBlock.includes('Quốc gia'),
  '(a-guard) Domain tab KHÔNG có "Quốc gia" (thuộc bảng Advertisers)');

// ─── (a2) SOURCES array 6 entry ────────────────────────────────────────────
console.log('\n▪ (a2) SOURCES array 6 entry (chống cắt Extension)');

const SOURCE_VALUES = ['all', 'manual', 'extension', 'ads_scanner', 'traffic', 'affiliate'];
const sourcesArrayMatch = spyCode.match(/const\s+SOURCES\s*:\s*Array[\s\S]*?\];/);
assert(sourcesArrayMatch !== null, '(a2) tìm được SOURCES array declaration');
if (sourcesArrayMatch) {
  const arr = sourcesArrayMatch[0];
  const vMatches = [...arr.matchAll(/\{\s*v:\s*['"]([a-z_]+)['"]/g)].map((m) => m[1]);
  assert(vMatches.length === SOURCE_VALUES.length,
    `(a2) đếm ${vMatches.length} entry · kỳ vọng 6`);
  for (const v of SOURCE_VALUES) {
    assert(vMatches.includes(v), `(a2) SOURCES chứa v="${v}"`);
  }
}

// ─── (b) TrafficAnalysisClient 11 <th> whitelist ──────────────────────────
console.log('\n▪ (b) TrafficAnalysisClient 11 <th> (checkbox + 10 nội dung)');

const TH_TRAFFIC_EXPECTED = [
  'Domain', 'Status', 'Monthly visits', 'Trend', 'Bounce',
  'Ads (creatives)', 'Ad days', 'Ad range', 'Advertiser', 'Enriched',
];
const thTrafficCount = (trafCode.match(/<th\b/g) || []).length;
assert(thTrafficCount === 11, `(b) đếm ${thTrafficCount} <th> · kỳ vọng 11 (spec §V3(b) nói 10, source thật 11 gồm checkbox — DEMO_NOTES §1 line 237 khớp 11)`);

for (const lbl of TH_TRAFFIC_EXPECTED) {
  assert(trafCode.includes(lbl), `(b) Traffic bảng chứa label "${lbl}"`);
}

// ─── (c) SpyHub 2 tab · Traffic 0 tab ─────────────────────────────────────
console.log('\n▪ (c) SpyHub 2 tab · Traffic 0 tab');

const spyTabButtonCount = (spyCode.match(/<TabBtn\s+active=/g) || []).length;
assert(spyTabButtonCount === 2, `(c) SpyHub có 2 <TabBtn> (thấy ${spyTabButtonCount})`);
assert(/setTab\(['"]domains['"]\)/.test(spyCode), '(c) SpyHub có setTab("domains")');
assert(/setTab\(['"]advertisers['"]\)/.test(spyCode), '(c) SpyHub có setTab("advertisers")');

// Traffic KHÔNG có viewMode/tab — chỉ statusFilter dropdown
assert(!/setViewMode\(/.test(trafCode), '(c) Traffic KHÔNG có setViewMode (0 view tab)');
assert(!/const\s+\[tab,\s*setTab\]/.test(trafCode), '(c) Traffic KHÔNG có state [tab, setTab]');

// ─── (d) 4 URL path pattern traffic-batches ───────────────────────────────
console.log('\n▪ (d) Traffic client fetch 4 URL path pattern traffic-batches');

const TRAFFIC_BATCH_PATHS = [
  { pat: /['"`]\/api\/traffic-batches['"?`]/, name: '/api/traffic-batches (bare)' },
  { pat: /\/api\/traffic-batches\/\$\{[a-zA-Z]+\}[`'"]/, name: '/api/traffic-batches/${id}' },
  { pat: /\/api\/traffic-batches\/\$\{[a-zA-Z]+\}\/enrich/, name: '/api/traffic-batches/${id}/enrich (SSE)' },
  { pat: /\/api\/traffic-batches\/\$\{[a-zA-Z]+\}\/matching/, name: '/api/traffic-batches/${id}/matching' },
];
for (const { pat, name } of TRAFFIC_BATCH_PATHS) {
  assert(pat.test(trafCode), `(d) client fetch còn path: ${name}`);
}

// ─── (e) TrendBadge D10 · Icon slug thay char ─────────────────────────────
console.log('\n▪ (e) TrendBadge D10 · Icon slug thay char typography');

// Char icon literal PHẢI biến mất — regex neo `icon: '<char>'` (không cho lọt vào code).
assert(!/icon:\s*['"]↗['"]/.test(trafCode), "(e) KHÔNG có literal `icon: '↗'`");
assert(!/icon:\s*['"]↘['"]/.test(trafCode), "(e) KHÔNG có literal `icon: '↘'`");
assert(!/icon:\s*['"]→['"]/.test(trafCode), "(e) KHÔNG có literal `icon: '→'`");
assert(!/icon:\s*['"]\?['"]/.test(trafCode), "(e) KHÔNG có literal `icon: '?'`");

// Icon slug literal ≥ 3 hit (regex `Icon name="trending_`).
const trendingHits = (trafCode.match(/Icon\s+name="trending_/g) || []).length;
assert(trendingHits >= 3, `(e) grep 'Icon name="trending_' ≥ 3 (thấy ${trendingHits})`);

// help_outline literal cho Insufficient trend.
assert(/Icon\s+name="help_outline"/.test(trafCode),
  '(e) TrafficAnalysisClient chứa <Icon name="help_outline" ...> (Insufficient)');

// Registry `icons.tsx` có đủ 4 slug.
for (const slug of ['trending_up', 'trending_down', 'trending_flat', 'help_outline']) {
  assert(new RegExp(`\\b${slug}\\b\\s*:\\s*\\(`).test(iconsSrc) || new RegExp(`\\|\\s*['"]${slug}['"]`).test(iconsSrc),
    `(e-registry) icons.tsx có slug '${slug}' (type+map)`);
}

// ─── (f) Log console §15 QUY ƯỚC · token vuông = 0, LEVEL_SLUG có mặt ────
console.log('\n▪ (f) Log console token → LogEntry + LEVEL_SLUG map');

const logTokens = (trafCode.match(/\[ok\]|\[err\]|\[run\]|\[stop\]/g) || []).length;
assert(logTokens === 0, `(f) token vuông \`[ok]/[err]/[run]/[stop]\` = 0 (thấy ${logTokens})`);

const levelSlugHits = (trafCode.match(/LEVEL_SLUG\[/g) || []).length;
assert(levelSlugHits >= 1, `(f) grep 'LEVEL_SLUG[' ≥ 1 (thấy ${levelSlugHits}) — bảng ánh xạ shared`);

// 4 slug đích cho log console tồn tại trong registry.
for (const slug of ['check', 'close', 'play_arrow', 'stop']) {
  assert(new RegExp(`\\b${slug}\\b\\s*:\\s*\\(`).test(iconsSrc) || new RegExp(`\\|\\s*['"]${slug}['"]`).test(iconsSrc),
    `(f-registry) icons.tsx có slug '${slug}' (LEVEL_SLUG destination)`);
}

// ─── (g) api/search dead icon field = 0 · control DƯƠNG label ≥ 6 ─────────
console.log('\n▪ (g) api/search dead icon field = 0 · control DƯƠNG label ≥ 6');

// Regex: field `icon: '<1-3 char>'` — bắt emoji hoặc đơn ký tự.
const iconFieldHits = (searchCode.match(/icon:\s*['"][^"']{1,3}['"]/g) || []).length;
assert(iconFieldHits === 0, `(g) api/search icon field = 0 (thấy ${iconFieldHits})`);

// Control DƯƠNG: label field vẫn giữ (chứng minh phép đo phân biệt được).
const labelHits = (searchCode.match(/label:/g) || []).length;
assert(labelHits >= 6, `(g-control) api/search 'label:' ≥ 6 (thấy ${labelHits}) — response builder giữ 6 group`);

// Consumer thật: CommandPalette dùng /api/v2/search (không phải /api/search).
const paletteFile = join(ROOT, 'src', 'components', 'CommandPalette.tsx');
const paletteSrc = readFileSync(paletteFile, 'utf8');
assert(/\/api\/v2\/search/.test(paletteSrc),
  '(g-note) CommandPalette dùng /api/v2/search (route /api/search zombie sau Nt-2)');

console.log(`\n✅ ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
