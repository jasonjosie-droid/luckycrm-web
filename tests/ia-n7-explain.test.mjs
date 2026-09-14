// IA/N7 (2026-08-13) · SOURCE-TRUTH GUARD Explain surface + AppBar wire.
//
// Đọc source thật bằng readFileSync (feedback_test_guard_reads_source).
// Bất biến kiểm 5 điều (EXECUTOR §12 V6):
//
//   (a) đếm call-site: >= 6 <ExplainButton trong src (5 cũ + Fund) +
//       WHITELIST đúng danh sách file — thiếu file nào ⇒ ĐỎ kèm tên.
//       🟥 Danh sách này là HỢP ĐỒNG chống mất call-site khi N1b/N5 sửa file.
//   (b) page.tsx của /help/money KHÔNG chứa chuỗi `.mdx`
//       (chặn tái phát lỗi RSC-import-MDX prod build cb7c381).
//   (c) MoneyGuideClient.tsx có 'use client' ở dòng đầu VÀ import .mdx STATIC
//       (cấm /await\s+import\(/).
//   (d) billing-canon.mdx KHÔNG còn chuỗi `docs/BILLING_CANON.md` (ngõ cụt).
//   (e) CommandPalette vẫn là MỘT nguồn search: file KHÔNG có nhánh render
//       kết quả ngoài modal; AppBar.tsx KHÔNG import thêm component search nào
//       khác (chặn dropdown inline lén mọc).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều:
//   • SAI: xoá 1 call-site → ĐỎ (a) · ĐÚNG-VIẾT-KHÁC: rename biến local → XANH.
//   • SAI: thêm `import x from '@/foo.mdx'` vào page.tsx → ĐỎ (b).
//   • SAI: bỏ 'use client' MoneyGuideClient → ĐỎ (c) · thêm await import() → ĐỎ (c).
//   • SAI: khôi phục `docs/BILLING_CANON.md` MDX → ĐỎ (d).
//   • SAI: thêm `import SearchBox from './SearchBox'` vào AppBar.tsx → ĐỎ (e).
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync, existsSync, readdirSync as _rd, statSync as _st } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N7 · Explain surface + AppBar wire guard');

// Bỏ comment (block + line) để guard đọc CODE thật, không kêu vì docstring.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// ─── (a) call-site ExplainButton ──────────────────────────────────────────
console.log('\n▪ (a) call-site <ExplainButton — whitelist đúng file');

// D215 · HF-BONUS-SURFACE · 'analytics-hub/budget-ring/page.tsx' đã xoá.
// K-DASH-V2-HF-α (2026-09-07 · Jason phán · Issue 3): 'dashboard/DashboardV1Client.tsx'
// REMOVED · dashboard uses AppBar chrome help chip instead of inline ExplainButton
// (avoids duplicate ? · one help entry point per shell surface).
// K-AFFOFF-V2-β (2026-09-08 · D380 spec-parity): 'affiliate-offers/page.tsx'
// REMOVED · spec baked has no ExplainButton on this route (Jason "100% spec parity").
// K-TREASURY-FUND-V2-HF-α (2026-09-08 · D384 spec-parity V-4): 'treasury/fund/FundWorkspace.tsx'
// REMOVED · Treasury Fund v2.dc.html spec:126-137 header block has H1 + breadcrumb +
// Mở tất cả/Gập tất cả toolbar only, no ExplainButton (Jason "100% main body").
// K-AOD-β (2026-09-14 · D398 §COCKPIT · D432): ExplainButton on
// /affiliate-offers/[id] moved from OfferCockpitView.tsx (cockpit hero row,
// legacy) to page.tsx header cluster (`.aod-header__tools`, spec:45 · D432
// visible to all roles). Whitelist re-anchors: β cockpit rewrite drops the
// legacy ExplainButton call-site, page.tsx now holds it. Total count still
// >= 4 sanity gate below.
const EXPECTED_CALL_SITES = [
  'src/app/(dash)/accounts/[cid]/page.tsx',
  'src/app/(dash)/analytics-hub/net-profit/page.tsx',
  'src/app/(dash)/affiliate-offers/[id]/page.tsx',
];

const missing = [];
const zeroCount = [];
for (const rel of EXPECTED_CALL_SITES) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) { missing.push(rel); continue; }
  const src = stripComments(readFileSync(p, 'utf8'));
  const n = (src.match(/<ExplainButton\b/g) || []).length;
  if (n < 1) zeroCount.push(rel);
}
assert(missing.length === 0, `mọi file trong whitelist tồn tại${missing.length ? ' — thiếu: ' + missing.join(', ') : ''}`);
assert(zeroCount.length === 0, `mỗi file whitelist có >= 1 <ExplainButton (code, không comment)${zeroCount.length ? ' — thiếu: ' + zeroCount.join(', ') : ''}`);

// Đối chứng tổng >= 6 để phòng ai xoá call-site ngoài whitelist mà quên update guard.
let totalCallSites = 0;
function walkCallSites(dir) {
  for (const e of _rd(dir)) {
    const p = join(dir, e);
    const s = _st(p);
    if (s.isDirectory()) walkCallSites(p);
    else if (e.endsWith('.tsx') || e.endsWith('.ts')) {
      const src = stripComments(readFileSync(p, 'utf8'));
      totalCallSites += (src.match(/<ExplainButton\b/g) || []).length;
    }
  }
}
walkCallSites(SRC);
assert(totalCallSites >= 4, `Tổng <ExplainButton trong src >= 4 (mốc N7 · K-TREASURY-FUND-V2-HF-α lowered from 5 after D384 spec-parity removed treasury-fund call site · previously K-AFFOFF-V2-β lowered from 6 after D380 removed affiliate-offers) — đếm được ${totalCallSites}`);

// ─── (b) /help/money page.tsx KHÔNG import .mdx ────────────────────────────
console.log('\n▪ (b) /help/money page.tsx KHÔNG chứa .mdx (chặn RSC-import-MDX)');

const HELP_PAGE = join(SRC, 'app/(dash)/help/money/page.tsx');
const helpPage = stripComments(readFileSync(HELP_PAGE, 'utf8'));
// Neo theo cú pháp import: `from '...mdx'` hoặc `import(...mdx')`. KHÔNG substring lỏng.
const hasMdxImport = /from\s+['"][^'"]+\.mdx['"]/.test(helpPage)
  || /import\s*\(\s*['"][^'"]+\.mdx['"]\s*\)/.test(helpPage);
assert(!hasMdxImport, `page.tsx của /help/money KHÔNG import .mdx (RSC-safe)`);

// ─── (c) MoneyGuideClient 'use client' + static import mdx ─────────────────
console.log('\n▪ (c) MoneyGuideClient.tsx: use-client dòng đầu + static import .mdx');

const HELP_CLIENT = join(SRC, 'app/(dash)/help/money/MoneyGuideClient.tsx');
const rawClient = readFileSync(HELP_CLIENT, 'utf8');
const firstNonBlank = rawClient.split('\n').find((l) => l.trim() !== '');
assert(
  /^['"]use client['"];?\s*$/.test((firstNonBlank || '').trim()),
  `MoneyGuideClient.tsx dòng đầu là 'use client'`,
);
const clientCode = stripComments(rawClient);
assert(
  /from\s+['"][^'"]+\.mdx['"]/.test(clientCode),
  `MoneyGuideClient.tsx có static import .mdx (from '...mdx')`,
);
assert(
  !/await\s+import\s*\(/.test(clientCode),
  `MoneyGuideClient.tsx KHÔNG dùng dynamic await import()`,
);

// ─── (d) billing-canon.mdx KHÔNG còn 'docs/BILLING_CANON.md' ──────────────
console.log('\n▪ (d) billing-canon.mdx KHÔNG còn ngõ cụt docs/BILLING_CANON.md');

const MDX_CANON = join(SRC, 'content/explain/billing-canon.mdx');
const mdxCanon = readFileSync(MDX_CANON, 'utf8');
assert(
  !/docs\/BILLING_CANON\.md/.test(mdxCanon),
  `billing-canon.mdx KHÔNG còn chuỗi 'docs/BILLING_CANON.md'`,
);

// ─── (e) CommandPalette = MỘT nguồn search + AppBar không import search khác ─
console.log('\n▪ (e) 1 nguồn search: CommandPalette + AppBar');

const CMD = join(SRC, 'components/CommandPalette.tsx');
const cmdCode = stripComments(readFileSync(CMD, 'utf8'));
// Trigger đóng (if !open return ...) chỉ được có 1 element root, không được có
// container render `hits.map(...)` ngoài phần modal. Đếm số block `if (!open) return`.
{
  const closedBranches = (cmdCode.match(/if\s*\(\s*!\s*open\s*\)\s*return/g) || []).length;
  assert(closedBranches === 1, `CommandPalette chỉ có 1 nhánh 'if (!open) return' (đếm ${closedBranches})`);
}
// Đảm bảo KHÔNG có `hits.map` trong "closed branch". Cách heuristic: nhánh đóng
// đứng trước phần modal `return (` cuối; đếm `hits.map` phải khớp vị trí trong modal.
// Đơn giản hoá: tổng hits.map trong file = 0 hoặc 1 (chỉ trong modal). Tự đọc dòng:
{
  const hitsMapCount = (cmdCode.match(/hits\.map\s*\(/g) || []).length;
  // Modal hiện render `[...grouped.entries()].map((...))` — không dùng `hits.map`
  // trực tiếp. Nếu có `hits.map` xuất hiện = có nơi khác đang render list.
  // Cho phép 0 (grouped) hoặc 1 (nếu ai đó thêm inline vào modal duy nhất).
  assert(hitsMapCount <= 1, `KHÔNG có nhiều nhánh render hits (đếm hits.map = ${hitsMapCount})`);
}

const APPBAR = join(SRC, 'components/shell/AppBar.tsx');
const appbarCode = stripComments(readFileSync(APPBAR, 'utf8'));
// Chỉ 1 import search-liên-quan: CommandPalette. Chặn ai thêm SearchBox/SearchBar/Search...
{
  const searchImports = [...appbarCode.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)]
    .filter(([_, name, path]) => /search|palette/i.test(name) || /search|palette/i.test(path))
    .map(([_, name]) => name);
  const set = new Set(searchImports);
  assert(
    set.size === 1 && set.has('CommandPalette'),
    `AppBar.tsx CHỈ import CommandPalette cho search (đếm: ${[...set].join(', ') || 'none'})`,
  );
}

// Nút Trợ giúp AppBar được wire — phải là <Link href="/help/money">
{
  const hasHelpLink = /<Link[^>]+href=["']\/help\/money["'][^>]*title=["']Trợ giúp["']/.test(readFileSync(APPBAR, 'utf8'))
    || /<Link[^>]+title=["']Trợ giúp["'][^>]*href=["']\/help\/money["']/.test(readFileSync(APPBAR, 'utf8'));
  assert(hasHelpLink, `AppBar.tsx nút Trợ giúp = <Link href="/help/money">`);
}

// ─── Summary ──────────────────────────────────────────────────────────────
console.log(`\n${fail === 0 ? '✅' : '❌'} ia/N7 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
