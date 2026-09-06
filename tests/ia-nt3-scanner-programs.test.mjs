// IA/Nt-3 (2026-08-13) · SOURCE-TRUTH GUARD cho AdsScannerClient +
// AffiliateProgramsClient sau port full từ LuckyAds Ext.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts). PLAN §4.5k row (1)+(3) v2 (13/08) chốt scope
// port + fix bản chuẩn 15→11 · 2 view→3 view · fantasy sources→7 thật.
//
// Bất biến kiểm 11 điều (EXECUTOR §15c V5.1):
//
//   (a) AdsScannerClient · Ads view Advertiser mode giữ ĐỦ 12 <th>
//       whitelist [checkbox · Domain +Extract all · Traffic/mo +filter+bulk ·
//                  Preview · Advertiser · Creative ID · Format · Hiển thị lần đầu ·
//                  Hiển thị gần nhất(sort) · Ngày · action]
//   (b) AdsScannerClient · Ads view Domain mode giữ 10 <th>
//       whitelist [checkbox · Preview · Domain · Advertiser · Creative ID · Format ·
//                  Hiển thị lần đầu · Hiển thị gần nhất(sort) · Ngày · action]
//   (c) AdsScannerClient · 4 view tab whitelist ('ads', 'domains', 'advertisers', 'sessions')
//   (d) AdsScannerClient · 5 status chip whitelist (all, active, new, winner, vip) — LKCRM extra: vip
//   (e) AffiliateProgramsClient · 3 view whitelist ('programs', 'candidates', 'history')
//   (f) AffiliateProgramsClient · per-platform column set:
//       ProgramsTable Rewardful 9 · GoAffPro 9 · UpPromote 11 (7 whitelist labels/branch)
//   (g) AffiliateProgramsClient · CANDIDATES view có CandidatesTable + verify actions
//   (h) AffiliateProgramsClient · Browser Verify buttons (ENABLE / VERIFY / CONTINUE)
//   (i) AffiliateProgramsClient · UpPromote token link + OPEN MARKETPLACE
//   (j) AffiliateProgramsClient · RESUME/PAUSE actions ở CRAWL HISTORY (conditional theo status)
//   (k) DELETE ALL còn tồn tại có confirm 2 bước
//   (log-a) grep -cE '\[ok\]|\[err\]|\[run\]|\[stop\]' 2 client file = 0 (token vuông đã hết)
//   (log-b) grep -c 'LEVEL_SLUG' 2 client file ≥ 1 (import từ shared lib)
//   (log-c) 4 slug đích (check · close · play_arrow · stop) tồn tại trong icons.tsx registry
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §15c V5.1 mẫu):
//   • SAI: bỏ CANDIDATES view → ĐỎ (e) · ĐÚNG-VIẾT-KHÁC: rename
//     `view === 'candidates' → view === 'pending'` giữ 3 nhánh → XANH.
//   • SAI: cắt UpPromote còn 5 cột → ĐỎ (f) · ĐÚNG-VIẾT-KHÁC: đổi thứ tự cột → XANH.
//   • SAI: xoá button VERIFY khỏi CANDIDATES → ĐỎ (g) · ĐÚNG-VIẾT-KHÁC:
//     rename VERIFY → CHECK giữ handler → XANH.
//
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAdsScannerSurface, readAdsScannerContainer } from './_lib/ads-scanner-source.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const AFF_FILE = join(ROOT, 'src', 'app', '(dash)', 'affiliate-programs', 'AffiliateProgramsClient.tsx');
const ICONS_FILE = join(ROOT, 'src', 'components', 'shell', 'icons.tsx');
const LOG_FILE = join(ROOT, 'src', 'lib', 'log-console.tsx');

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

console.log('\n▶ ia/Nt-3 · AdsScanner + Programs port from LuckyAds Ext — source-truth guard');

// K-ADS-SCANNER-UX-EXTRACT CP-2 · monolith split. `adsSrc` = the WHOLE ads-scanner
// surface (container + _components/* + O7/O10 extracts) so grep intent survives
// the JSX-block moves. `adsContainer` = only AdsScannerClient.tsx for assertions
// scoped to state hooks + handler functions that stayed in the container.
const adsSrc = stripComments(readAdsScannerSurface());
const adsContainer = stripComments(readAdsScannerContainer());
const affSrc = stripComments(readFileSync(AFF_FILE, 'utf8'));
const iconsSrc = readFileSync(ICONS_FILE, 'utf8');
const logSrc = readFileSync(LOG_FILE, 'utf8');

// ── (a) AdsScanner Ads view Advertiser mode — 12 <th> whitelist ──────────
// Guard đo bằng label search — mỗi label phải xuất hiện trong nội dung file
// (đủ cho intent). Đột biến cắt cột hoặc rename sẽ ĐỎ.
{
  // CP-3 · L2 uppercase data-table headers per Jason 06/09; grep case-insensitive to
  // survive future toggle between Title Case and UPPERCASE. Intent is "label present",
  // not "label case-exact".
  const adsAdvertiserLabels = [
    'Domain', 'Traffic/mo', 'Preview', 'Advertiser', 'Creative ID',
    'Format', 'Hiển thị lần đầu', 'Hiển thị gần nhất', 'Ngày',
  ];
  const adsSrcLower = adsSrc.toLowerCase();
  const missing = adsAdvertiserLabels.filter((l) => !adsSrcLower.includes(l.toLowerCase()));
  assert(missing.length === 0, `(a) AdsScanner Ads Advertiser mode: đủ label — thiếu ${missing.join(', ') || 'none'}`);
  // Extract all button + Traffic filter select là 2 marker của Advertiser mode.
  assert(/extract-all-btn|Extract all/.test(adsSrc), '(a) AdsScanner có Extract all btn (Advertiser mode)');
  assert(/traffic-filter|trafficFilter/.test(adsSrc), '(a) AdsScanner có Traffic filter state/UI');
}

// ── (b) AdsScanner Ads view Domain mode — cùng file, dùng conditional mode ─
{
  // Preview + Creative ID + action Mở phải có (chung cả 2 mode).
  assert(/PreviewCell/.test(adsSrc), '(b) AdsScanner có <PreviewCell> component');
  assert(/CreativeIdCell/.test(adsSrc), '(b) AdsScanner có <CreativeIdCell> component');
  assert(/OpenCreativeBtn/.test(adsSrc), '(b) AdsScanner có <OpenCreativeBtn> component (action Mở)');
}

// ── (c) 4 view tab whitelist ─────────────────────────────────────────────
{
  const views = ['ads', 'domains', 'advertisers', 'sessions'];
  for (const v of views) {
    assert(new RegExp(`view === ['"]${v}['"]`).test(adsSrc), `(c) AdsScanner view=='${v}' branch`);
  }
}

// ── (d) 3 status chip whitelist post-D367 (dropped Đang chạy) ────────────
// D357/CP-3 dropped 'new' (Mới Nhú); D367/CP-6 (HF-β) drops 'active' (Đang
// chạy) — the activity thresholds are now surfaced in the always-visible
// AdsScannerFilters panel instead of a chip. CreativeIdCell per-row 'Mới'
// badge remains (M25 · data affordance).
{
  const statuses = ['all', 'winner', 'vip'];
  for (const s of statuses) {
    assert(new RegExp(`v:\\s*['"]${s}['"]`).test(adsSrc), `(d) AdsScanner status chip '${s}'`);
  }
  // Negative assertions: 'new' (D357) and 'active' (D367) chips must be gone.
  assert(!/v:\s*['"]new['"]/.test(adsSrc), `(d) AdsScanner 'new' chip must be dropped per D357/CP-3`);
  assert(!/v:\s*['"]active['"]/.test(adsSrc), `(d) AdsScanner 'active' chip must be dropped per D367/CP-6`);
}

// ── (e) AffiliateProgramsClient · 3 view whitelist ───────────────────────
{
  const views = ['programs', 'candidates', 'history'];
  for (const v of views) {
    assert(new RegExp(`view === ['"]${v}['"]`).test(affSrc), `(e) Programs view=='${v}' branch`);
  }
}

// ── (f) per-platform column set ProgramsTable ────────────────────────────
{
  assert(/platform === ['"]rewardful['"]/.test(affSrc), "(f) ProgramsTable rewardful branch");
  assert(/platform === ['"]goaffpro['"]/.test(affSrc), "(f) ProgramsTable goaffpro branch");
  // UpPromote là fallback default sau 2 if trên — dấu hiệu = xuất hiện các label UpPromote-specific.
  const uppromoteLabels = ['Orders 30d', 'Orders 7d', 'Score', 'Approval', 'Payout'];
  const missing = uppromoteLabels.filter((l) => !affSrc.includes(l));
  assert(missing.length === 0, `(f) UpPromote 5 cột extra JSON — thiếu ${missing.join(', ') || 'none'}`);
  // GoAffPro-specific labels
  const goaffproLabels = ['Website', 'Currency', 'Registration', 'Instant'];
  const missing2 = goaffproLabels.filter((l) => !affSrc.includes(l));
  assert(missing2.length === 0, `(f) GoAffPro 4 cột extra — thiếu ${missing2.join(', ') || 'none'}`);
}

// ── (g) CANDIDATES view + verify actions ─────────────────────────────────
{
  assert(/CandidatesTable/.test(affSrc), '(g) CandidatesTable component tồn tại');
  assert(/runVerify\(/.test(affSrc), '(g) runVerify handler tồn tại');
  assert(/VERIFY [0-9$]?\{|VERIFY \{/.test(affSrc) || /VERIFY \b/.test(affSrc), '(g) VERIFY button label tồn tại');
}

// ── (h) Browser Verify UI (ENABLE / VERIFY CANDIDATES / CONTINUE) ────────
{
  assert(/ENABLE BROWSER VERIFY|BROWSER VERIFY ENABLED/.test(affSrc), '(h) ENABLE BROWSER VERIFY button');
  assert(/VERIFY CANDIDATES/.test(affSrc), '(h) VERIFY CANDIDATES button');
  assert(/CONTINUE VERIFY/.test(affSrc), '(h) CONTINUE VERIFY button');
}

// ── (i) UpPromote token link + OPEN MARKETPLACE ──────────────────────────
{
  assert(/crawler-tokens/.test(affSrc), '(i) UpPromote link tới /settings/crawler-tokens');
  assert(/OPEN MARKETPLACE/.test(affSrc), '(i) OPEN MARKETPLACE button');
}

// ── (j) RESUME/PAUSE actions ở CRAWL HISTORY ─────────────────────────────
{
  assert(/jobAction\(/.test(affSrc), '(j) jobAction handler');
  assert(/action:\s*['"]resume['"]|['"]resume['"]/.test(affSrc), "(j) resume action");
  assert(/action:\s*['"]pause['"]|['"]pause['"]/.test(affSrc), "(j) pause action");
  assert(/RESUME/.test(affSrc), '(j) RESUME button label');
  assert(/PAUSE/.test(affSrc), '(j) PAUSE button label');
}

// ── (k) DELETE ALL confirm 2 bước ────────────────────────────────────────
{
  // AffiliateProgramsClient
  const affDelBlock = affSrc.match(/deleteAll\(\)[\s\S]*?method:\s*['"]DELETE['"][^}]*}/);
  assert(affDelBlock && (affDelBlock[0].match(/confirm\(/g) || []).length >= 2, '(k) Programs deleteAll có confirm 2 bước');
  // AdsScannerClient — deleteAll handler stayed in the container after CP-2 split.
  const adsDelBlock = adsContainer.match(/deleteAll\(\)[\s\S]*?method:\s*['"]DELETE['"][^}]*}/);
  assert(adsDelBlock && (adsDelBlock[0].match(/confirm\(/g) || []).length >= 2, '(k) AdsScanner deleteAll có confirm 2 bước');
}

// ── (log-a) 0 token vuông [ok]/[err]/[run]/[stop] ────────────────────────
{
  const TOKEN = /\[(ok|err|run|stop)\]/g;
  const adsTokens = (adsSrc.match(TOKEN) || []).length;
  const affTokens = (affSrc.match(TOKEN) || []).length;
  assert(adsTokens === 0, `(log-a) AdsScanner text token = 0 (found ${adsTokens})`);
  assert(affTokens === 0, `(log-a) Programs text token = 0 (found ${affTokens})`);
}

// ── (log-b) LEVEL_SLUG import per file ───────────────────────────────────
{
  // Container-scoped: LEVEL_SLUG import lives in AdsScannerClient.tsx.
  assert(/LEVEL_SLUG/.test(adsContainer), '(log-b) AdsScanner import LEVEL_SLUG từ shared lib');
  assert(/LEVEL_SLUG/.test(affSrc), '(log-b) Programs import LEVEL_SLUG từ shared lib');
  assert(/LEVEL_SLUG\[/.test(logSrc), '(log-b) log-console.tsx có LEVEL_SLUG[level] access');
}

// ── (log-c) 4 slug đích tồn tại trong icons.tsx registry ─────────────────
{
  const targets = ['check', 'close', 'play_arrow', 'stop'];
  for (const s of targets) {
    // Tìm slug trong IconName union OR trong P map key.
    const re = new RegExp(`(\\| ['"]${s}['"])|(^\\s*${s}:)`, 'm');
    assert(re.test(iconsSrc), `(log-c) icons.tsx đăng ký slug '${s}'`);
  }
}

console.log(`\n= Nt-3 guard: ${pass} pass, ${fail} fail\n`);
