// IA/Nt-4 (2026-08-13) · SOURCE-TRUTH GUARD cho BulkGenerator.tsx sau khi áp
// vỏ demo R2 · V2 flow 409 blacklist · V5 ?domains= cross-link · V4 log console
// §15 QUY ƯỚC (18 addLog structured).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts). PLAN §4.5k row (5) chốt "giữ 15 field · 7 cột
// nội dung · flow 409 · cross-link từ 4 tool bên khác qua ?domains=".
//
// Bất biến kiểm 8 nhóm (EXECUTOR §15d V3 + Jason chốt 13/08 sau ACK Nt-4):
//
//   (a) 14 `<Field label="...">` + 1 row 4 checkbox + 1 nút Sửa mẫu = 15 config
//       whitelist labels (Prefix · Hậu tố · Tiền tệ · Format · Loại · AI model ·
//       Devices · Bid strategy · Default max. CPC · Budget · Location · Exclusion ·
//       Location bid · PENDING + 4 checkbox: Headline Position · samples · negative · autoDownload)
//   (b) Bảng 9 <th> đúng thứ tự (checkbox + 7 nội dung + actions) — content
//       whitelist DOMAIN·LOẠI·LINK REF·GIÁ TRỊ·SITELINKS·CONTENT AI·TRẠNG THÁI
//   (c) 20+ dropdown option whitelist (Jason chốt đầy đủ):
//       bid 2 (Maximize/Manual) · format 2 (Full/Compact) · devices 6 (default/
//       omit/tabletOff/mobileOnly/desktopOnly/custom) · types 5 (physical/saas/
//       tool/hosting/supplements) · models 5 (gemini-2.5-flash/-lite/gpt-4o-mini/
//       -4.1-mini/-4.1-nano) · currency codes 29
//   (d) 2 API còn được gọi: fetch('/api/bulk-campaign/parse-site') ≥ 1 hit +
//       fetch('/api/bulk-campaign/generate') = 1 hit
//   (e) V2 · Flow 409 blacklist handler:
//       · nhánh `if (res.status === 409)` tồn tại
//       · KIỂM MỌI DÒNG (không hard-code `[0]`, dùng Set + includes/has)
//       · message EN chứa "Domain belongs to blacklisted offer"
//   (f) V5 · ?domains= cross-link handling:
//       · import useSearchParams from 'next/navigation'
//       · useEffect gọi searchParams.get('domains')
//       · split newline → auto-add rows
//   (log-a) grep -cE '\[ok\]|\[err\]|\[run\]|\[stop\]' file = 0 (token vuông đã hết)
//   (log-b) `LEVEL_SLUG` được import từ '@/lib/log-console' + LogConsole render
//   (log-c) 4 slug đích ok/err/run/stop map (check·close·play_arrow·stop) tồn tại
//           trong icons.tsx registry (nối luật N6)
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §0-B luật 18):
//   • SAI: xoá <th>TRẠNG THÁI</th> → ĐỎ (b) · ĐÚNG-VIẾT-KHÁC: rename
//     <th>TRẠNG THÁI</th> giữ label, thêm className → XANH
//   • SAI: đổi handler 409 thành `if (blockedList[0] === row.domain)` chỉ dòng đầu
//     → ĐỎ (e) · ĐÚNG-VIẾT-KHÁC: rename biến `row =>` → `entry =>` giữ mọi dòng → XANH
//   • SAI: cắt Field label từ 14 → 10 (bỏ Location/Exclusion/LocBid/PENDING) → ĐỎ (a)
//     · ĐÚNG-VIẾT-KHÁC: đổi ngôn ngữ placeholder giữ đủ 14 label → XANH
//   • SAI: bỏ import useSearchParams → ĐỎ (f) · ĐÚNG-VIẾT-KHÁC: rename
//     `paramConsumedRef` → `consumedRef` giữ hook → XANH
//   • SAI: thêm addLog('run', '[ok] test') back vào code → ĐỎ (log-a) ·
//     ĐÚNG-VIẾT-KHÁC: rename addLog → logEmit alias → XANH (import mapped)
//
// Revert đột biến bằng `cp` backup ở scratchpad/backup-nt4/ — TUYỆT ĐỐI KHÔNG
// `git checkout --` (feedback_never_git_checkout_uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const BULK_FILE = join(ROOT, 'src', 'app', '(dash)', 'campaigns', 'bulk-generator', 'BulkGenerator.tsx');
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

console.log('\n▶ ia/Nt-4 · Bulk Campaign — source-truth guard (áp vỏ demo · flow 409 · ?domains= · log console §15)');

const bulkRaw = readFileSync(BULK_FILE, 'utf8');
const bulkSrc = stripComments(bulkRaw);
const iconsSrc = readFileSync(ICONS_FILE, 'utf8');
const logSrc = readFileSync(LOG_FILE, 'utf8');

// ── (a) 14 Field label + 1 row 4 checkbox → 15 config controls whitelist ──
{
  const fieldLabels = [
    'Prefix (link ref số mấy)',
    'Hậu tố tên file',
    'Tiền tệ (tên file + budget)',
    'Format file',
    'Loại mặc định',
    'AI model',
    'Xử lý Devices',
    'Bid strategy',
    'Default max. CPC (khi Manual CPC)',
    'Location (trống = default theo loại)',
    'Exclusion (trống = default theo loại)',
    'Location bid +% (mọi quốc gia)',
    'PENDING (Campaign start date)',
  ];
  const missing = fieldLabels.filter((l) => !bulkSrc.includes(l));
  assert(missing.length === 0, `(a) 13 fixed Field labels present — thiếu ${missing.join(' | ') || 'none'}`);
  // Budget label chứa currency template literal → check bằng regex
  assert(/Budget\s*\(trống\s*→\s*\$\{currency\}/.test(bulkSrc), '(a) Budget field (dynamic label) present');
  // Row 4 checkbox
  const checkboxLabels = [
    'Thêm 3 cột Headline Position 1/2/3',
    'Kèm 3–5 headlines mẫu',
    'Kèm Negative keywords',
    'Tự tải zip khi xong',
  ];
  const missingCbx = checkboxLabels.filter((l) => !bulkSrc.includes(l));
  assert(missingCbx.length === 0, `(a) 4 checkbox labels present — thiếu ${missingCbx.join(' | ') || 'none'}`);
  // Sửa mẫu button
  assert(/Sửa mẫu \(Physical\/SaaS\)/.test(bulkSrc), '(a) Sửa mẫu button present (row 4 kết thúc bằng button + 4 checkbox = 15 tổng)');
}

// ── (b) Bảng 9 <th> đúng thứ tự · 7 content col whitelist ────────────────
{
  const contentCols = ['DOMAIN', 'LOẠI', 'LINK REF', 'GIÁ TRỊ', 'SITELINKS', 'CONTENT AI', 'TRẠNG THÁI'];
  // Extract all <th>...</th> content trong thead của bảng chính (min-width:1200)
  // Bulk có nhiều <th> ở style constant `th`, không bao đủ. Grep label thô: mỗi label
  // là 1 dòng trong file. Kiểm mỗi label xuất hiện đúng 1 lần trong context <th>
  for (const col of contentCols) {
    // Neo: <th ...>{COL}</th>
    const re = new RegExp(`<th[^>]*>${col}</th>`, 'g');
    const hits = bulkSrc.match(re) || [];
    assert(hits.length === 1, `(b) <th>${col}</th> = ${hits.length} (expect 1)`);
  }
  // Verify bảng có 9 <th> (2 khung + 7 nội dung) trong 1 thead
  const theadMatch = bulkSrc.match(/<thead>\s*<tr[^>]*>([\s\S]*?)<\/tr>\s*<\/thead>/);
  assert(theadMatch !== null, '(b) <thead><tr>...</tr></thead> block extracted');
  if (theadMatch) {
    const thCount = (theadMatch[1].match(/<th/g) || []).length;
    assert(thCount === 9, `(b) 9 <th> in thead (checkbox + 7 content + actions) — got ${thCount}`);
  }
}

// ── (c) 20+ dropdown option whitelist ──────────────────────────────────
{
  // Bid strategy 2
  assert(/<option value="maximize">Maximize clicks<\/option>/.test(bulkSrc), '(c) Bid: Maximize clicks');
  assert(/<option value="manual">Manual CPC[^<]*<\/option>/.test(bulkSrc), '(c) Bid: Manual CPC');
  // Format 2
  assert(/<option value="full">Full[^<]*<\/option>/.test(bulkSrc), '(c) Format: Full');
  assert(/<option value="compact">Compact[^<]*<\/option>/.test(bulkSrc), '(c) Format: Compact');
  // Devices 6 modes — DEVICES_MODES const
  const devicesModes = ['default', 'omit', 'tabletOff', 'mobileOnly', 'desktopOnly', 'custom'];
  for (const m of devicesModes) {
    assert(new RegExp(`value:\\s*'${m}'`).test(bulkSrc), `(c) Devices mode: ${m}`);
  }
  // Campaign types 5 — CAMPAIGN_TYPES const
  const types = ['physical', 'saas', 'tool', 'hosting', 'supplements'];
  for (const t of types) {
    assert(new RegExp(`value:\\s*'${t}'`).test(bulkSrc), `(c) Campaign type: ${t}`);
  }
  // Models 5 — MODELS const
  const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4.1-nano'];
  for (const m of models) {
    assert(bulkSrc.includes(`'${m}'`), `(c) AI Model: ${m}`);
  }
  // Currency codes ≥ 29 — CURRENCY_OPTIONS const
  const currencyRe = /code:\s*'([A-Z]{3})'/g;
  const currencies = [...bulkSrc.matchAll(currencyRe)].map((m) => m[1]);
  assert(currencies.length >= 29, `(c) Currency codes ≥ 29 — got ${currencies.length}`);
  // Sanity spot-check must-have currencies
  for (const cur of ['USD', 'EUR', 'VND', 'KRW', 'UAH']) {
    assert(currencies.includes(cur), `(c) Currency includes ${cur}`);
  }
}

// ── (d) 2 API endpoints còn được gọi ────────────────────────────────────
{
  const parseHits = (bulkSrc.match(/fetch\('\/api\/bulk-campaign\/parse-site'/g) || []).length;
  const generateHits = (bulkSrc.match(/fetch\('\/api\/bulk-campaign\/generate'/g) || []).length;
  assert(parseHits >= 1, `(d) fetch('/api/bulk-campaign/parse-site') ≥ 1 — got ${parseHits}`);
  assert(generateHits === 1, `(d) fetch('/api/bulk-campaign/generate') = 1 — got ${generateHits}`);
}

// ── (e) V2 · Flow 409 blacklist handler ────────────────────────────────
{
  // Nhánh 409 tồn tại
  assert(/if\s*\(res\.status\s*===\s*409\)/.test(bulkSrc), '(e) 409 branch exists');
  // Message EN chuẩn
  assert(bulkSrc.includes('Domain belongs to blacklisted offer:'), '(e) EN message "Domain belongs to blacklisted offer:" present');
  // KIỂM MỌI DÒNG: dùng Set OR includes/has, KHÔNG hard-code [0]
  // Positive: có Set + has()
  assert(/blockedSet\s*=\s*new Set/.test(bulkSrc), '(e) uses Set for blocked domains lookup');
  assert(/blockedSet\.has\(/.test(bulkSrc), '(e) blockedSet.has() checks every row');
  // Negative: nếu có `blockedList[0]` hoặc `blockedDomains[0]` trong nhánh 409 → cook đã lười, ĐỎ
  const legacyIdx = /blocked(?:List|Domains)\[0\]/g;
  const legacyHits = (bulkSrc.match(legacyIdx) || []).length;
  assert(legacyHits === 0, `(e) không hard-code blockedList[0] chỉ dòng đầu — got ${legacyHits} lazy indexer`);
  // Control DƯƠNG (chứng phép đo biết kêu): assert map/forEach còn tồn tại
  assert(/setRows\(\(p\)\s*=>\s*p\.map\(/.test(bulkSrc), '(e) control positive: setRows uses map over rows');
}

// ── (f) V5 · ?domains= cross-link handling ─────────────────────────────
{
  assert(/import\s*\{\s*useSearchParams\s*\}\s*from\s*'next\/navigation'/.test(bulkSrc), '(f) import useSearchParams from next/navigation');
  assert(/const\s+searchParams\s*=\s*useSearchParams\(\)/.test(bulkSrc), '(f) useSearchParams() hook called');
  assert(/searchParams\??\.?\??get\('domains'\)/.test(bulkSrc), '(f) searchParams.get(\'domains\') read');
  assert(/paramConsumedRef/.test(bulkSrc), '(f) paramConsumedRef guard (idempotent on mount)');
  // useEffect dependency = [searchParams] — check deps array literally
  assert(/\},\s*\[searchParams\]\)/.test(bulkSrc), '(f) useEffect deps array = [searchParams]');
}

// ── (log-a) 0 legacy token [ok]/[err]/[run]/[stop] trong file ──────────
{
  // KHÔNG stripComments — comment cũng phải sạch để grep raw = 0
  const tokenRe = /\[(ok|err|run|stop)\]/g;
  const hits = (bulkRaw.match(tokenRe) || []).length;
  assert(hits === 0, `(log-a) 0 legacy token vuông [ok]/[err]/[run]/[stop] — got ${hits}`);
}

// ── (log-b) LEVEL_SLUG import + LogConsole render ─────────────────────
{
  assert(/import\s*\{[^}]*\bLEVEL_SLUG\b[^}]*\}\s*from\s*'@\/lib\/log-console'/.test(bulkSrc),
    '(log-b) LEVEL_SLUG import từ @/lib/log-console');
  assert(/import\s*\{[^}]*\bLogConsole\b[^}]*\}\s*from\s*'@\/lib\/log-console'/.test(bulkSrc),
    '(log-b) LogConsole import từ @/lib/log-console');
  assert(/<LogConsole\s+logs=\{logs\}/.test(bulkSrc), '(log-b) <LogConsole logs={logs} /> render');
  assert(/import\s*\{[^}]*\bmakeAddLog\b[^}]*\}\s*from\s*'@\/lib\/log-console'/.test(bulkSrc),
    '(log-b) makeAddLog import từ @/lib/log-console');
  assert(/const\s+addLog\s*=\s*makeAddLog\(setLogs/.test(bulkSrc), '(log-b) addLog = makeAddLog(setLogs, ...)');
}

// ── (log-c) 4 slug đích trong icons.tsx + shared lib LEVEL_SLUG map ────
{
  // Verify slug tồn tại trong icons.tsx registry
  const slugs = ['check', 'close', 'play_arrow', 'stop'];
  for (const s of slugs) {
    // Registry pattern: `slug: (` hoặc `slug: <`
    const re = new RegExp(`^\\s*${s}:\\s*[(<]`, 'm');
    assert(re.test(iconsSrc), `(log-c) icons.tsx registry has slug: ${s}`);
  }
  // Verify shared lib LEVEL_SLUG map has all 4 pairs
  for (const level of ['ok', 'err', 'run', 'stop']) {
    const re = new RegExp(`${level}:\\s*'[a-z_]+'`);
    assert(re.test(logSrc), `(log-c) log-console.tsx LEVEL_SLUG has ${level} pair`);
  }
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ia/Nt-4 bulk generator source-truth: ${pass} passed · ${fail} failed`);
if (fail > 0) process.exit(1);
