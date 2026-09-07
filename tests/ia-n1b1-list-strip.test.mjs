// IA/N1b-1 (2026-08-12) — SOURCE-TRUTH GUARD cho khối N1b-1.
// KT/K2b (2026-08-14) · V5 rebase: /projects → /affiliate-offers (D64).
// K-AFFOFF-V2-β (2026-09-08 · D380 §STAGE-VOCAB + §COMMISSION-ACCRUAL · D381):
//   Assertion (a) rewritten from TABS array to WorkflowLadderChips import +
//   7 stage vocab (research/testing/scale/pause/stop/rejected/scam per D055).
//   Assertion (c) retired — ExplainButton removed per spec baked (Jason "100%
//   spec parity" · D371 precedent · D380 GUARD). Grep guarantees zero call site.
//   Assertion (d) label updated to spec:164 "Chi tiết →" (was "Xem chi tiết →").
//
// 7 bất biến (đọc file thật bằng readFileSync — feedback-test-guard-reads-source):
//
//   (a) list `/affiliate-offers` import WorkflowLadderChips + declare 7-stage
//       vocab (research/testing/scale/pause/stop/rejected/scam · D055 whitelist).
//   (b) SummaryStrip đọc `inv1.unresolvedCids`/`unresolvedUsd` từ
//       fetchWorkspaceSummary — CẤM đọc `violatingCids`/`violated`
//       (rỗng theo cấu trúc — cockpit-d-shipped ràng buộc #1).
//   (c) ExplainButton KHÔNG còn ở /affiliate-offers (spec-parity D380 · Jason
//       phán 100% spec · ExplainButton absent from spec baked).
//   (d) nhãn alert link "Chi tiết →" tồn tại (spec:164), CẤM "Resolve →"
//       (§4.5e · không hứa thứ hệ không làm được).
//   (e) `/accounts` cột "Offer" NẰM GIỮA "Login email" và "Employee"
//       (§4.5c · thay vị trí cột Project mà N0 gỡ).
//   (f) `/cid-risk` import fetchUnresolvedCidsDetail từ
//       @/lib/cockpit/unresolved-detail (whitelist path — chống viết
//       query suy lại, §4.5e ràng buộc chống lệch số).
//   (g) chuỗi "Nhóm CID/campaign theo project" KHÔNG còn trong src
//       (settings/page.tsx — chờ N2c xử; guard này ghim baseline).
//
// Nghiệm thu ĐỎ→XANH: xem block ĐỘT BIẾN cuối file (dán vào ship report).

import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

// Strip TS/JS/JSX comments để tránh assert bắt chuỗi trong comment mô tả
// ("CẤM violatingCids" trong comment không được coi là code đọc field).
// Không cần parser đầy đủ — regex đơn giản đủ cho .tsx của khối này.
function stripComments(src) {
  return src
    // /* ... */ block comments (multi-line)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // // line comments (đến end of line)
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

// ═══════════════════════════════════════════════════════════════════════
// (a) list /affiliate-offers · K-AFFOFF-V2-β: WorkflowLadderChips + 7 stage vocab
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) /affiliate-offers · WorkflowLadderChips + 7-stage vocab (D055 · D380)');
{
  const src = read('src/app/(dash)/affiliate-offers/page.tsx');
  // Import WorkflowLadderChips (β spec-first replacement for TABS)
  assert(/from ['"]@\/components\/filter-chips\/WorkflowLadderChips['"]/.test(src),
    'import WorkflowLadderChips từ @/components/filter-chips/WorkflowLadderChips');
  // 7-stage vocab (D055 whitelist · D380 §STAGE-VOCAB English chip filter row)
  const stageMapMatch = src.match(/STAGE_KEY_TO_VN[^=]*=\s*\{([\s\S]*?)\}/);
  assert(stageMapMatch, 'affiliate-offers/page.tsx có STAGE_KEY_TO_VN mapping');
  if (stageMapMatch) {
    const body = stageMapMatch[1];
    for (const key of ['research', 'testing', 'scale', 'pause', 'stop', 'rejected', 'scam']) {
      // Regex neo `key:` chống ca chèn key giả trong comment
      const re = new RegExp(`\\b${key}:\\s*['\"]`);
      assert(re.test(body), `STAGE_KEY_TO_VN có key: '${key}'`);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
// (b) SummaryStrip đọc unresolvedCids/Usd, CẤM violatingCids/violated
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) SummaryStrip nguồn INV-1 đúng (unresolved*, cấm violat*)');
{
  const src = stripComments(read('src/app/(dash)/affiliate-offers/page.tsx'));
  assert(/summary\.unresolvedCids/.test(src), 'strip đọc summary.unresolvedCids');
  assert(/summary\.unresolvedUsd/.test(src), 'strip đọc summary.unresolvedUsd');
  assert(!/violatingCids/.test(src), 'strip KHÔNG đọc violatingCids (code, không tính comment)');
  assert(!/inv1\.violated\b/.test(src), 'strip KHÔNG đọc inv1.violated (code, không tính comment)');
}

// ═══════════════════════════════════════════════════════════════════════
// (c) ExplainButton RETIRED · K-AFFOFF-V2-β spec-parity (D380 · Jason 100% spec)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) ExplainButton KHÔNG còn ở /affiliate-offers (D380 spec-parity)');
{
  const src = stripComments(read('src/app/(dash)/affiliate-offers/page.tsx'));
  // Retire pre-D380 assertion — spec baked has no ExplainButton on this route.
  assert(!/from ['"]@\/components\/ExplainButton['"]/.test(src),
    'KHÔNG import ExplainButton (D380 spec-parity removes it)');
  assert(!/<ExplainButton\b/.test(src),
    'KHÔNG có <ExplainButton ...> JSX (D380 spec-parity)');
}

// ═══════════════════════════════════════════════════════════════════════
// (d) nhãn alert link "Chi tiết →" (spec:164), CẤM "Resolve →"
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) nhãn link alert "Chi tiết →" (spec:164) · CẤM "Resolve →"');
{
  const src = stripComments(read('src/app/(dash)/affiliate-offers/page.tsx'));
  assert(/Chi tiết →/.test(src), 'nhãn "Chi tiết →" có mặt (spec:164)');
  assert(!/Resolve →/.test(src), 'nhãn "Resolve →" KHÔNG có (code, không tính comment)');
  // Neo đích: link phải trỏ /cid-risk?status=unresolved
  assert(/\/cid-risk\?status=unresolved/.test(src),
    'link trỏ /cid-risk?status=unresolved');
}

// ═══════════════════════════════════════════════════════════════════════
// (e) /accounts cột "Offer" NẰM GIỮA "Login email" và "Employee"
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (e) /accounts · cột Offer giữa Login email và Employee');
{
  const src = read('src/app/(dash)/accounts/AccountsTableClient.tsx');
  // Regex neo thứ tự 3 `<th>...</th>` liên tiếp (bỏ qua comment/whitespace ở giữa).
  // Bắt: <th>Login email</th> ... <th>Offer</th> ... <th>Employee</th>
  // Không dùng multiline flag; JSX của 3 <th> nằm cùng thead.
  const re = /<th>Login email<\/th>[\s\S]{0,200}<th>Offer<\/th>[\s\S]{0,200}<th>Employee<\/th>/;
  assert(re.test(src), 'thứ tự <th>Login email → Offer → Employee đúng vị trí');
  // Cell tương ứng: link tới /affiliate-offers/<id>  (KT/K2b · D64)
  assert(/\/affiliate-offers\/\$\{a\.affiliateOffer\.id\}/.test(src) ||
         /`\/affiliate-offers\/\$\{a\.affiliateOffer\.id\}`/.test(src),
    'cell Offer link tới /affiliate-offers/<id>');
}

// ═══════════════════════════════════════════════════════════════════════
// (f) /cid-risk import fetchUnresolvedCidsDetail (whitelist path)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (f) /cid-risk · import fetchUnresolvedCidsDetail từ @/lib/cockpit/unresolved-detail');
{
  const src = read('src/app/(dash)/cid-risk/page.tsx');
  // Whitelist import path chính xác — KHÔNG chấp nhận query trực tiếp
  // googleAdsAccount với affiliateOfferId=null (bản thứ 2 của inv1).
  const re = /import\s*\{[^}]*fetchUnresolvedCidsDetail[^}]*\}\s*from\s*['"]@\/lib\/cockpit\/unresolved-detail['"]/;
  assert(re.test(src), 'import fetchUnresolvedCidsDetail từ @/lib/cockpit/unresolved-detail');
  // Chip 'unresolved' phải có mặt trong FiltersRow STATUSES
  assert(/['"]unresolved['"]/.test(src), 'chip "unresolved" có mặt trong FiltersRow');
  // Branch UnresolvedView phải render 3 lý do §4.5e
  const detail = read('src/lib/cockpit/unresolved-detail.ts');
  for (const reason of ['Domain chưa có dự án', 'Thiếu ref code', 'Vi phạm INV-1']) {
    assert(detail.includes(reason), `unresolved-detail.ts liệt kê lý do: ${reason}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// (g) grep "Nhóm CID/campaign theo project" toàn src = 0 (baseline chờ N2c)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n▪ (g) grep "Nhóm CID/campaign theo project" toàn src = 0 (baseline; N2c sẽ dọn)');
{
  // grep -rn: hits trong toàn src (baseline hiện tại). Nếu tồn tại ⇒ ĐỎ.
  // Control dương: cùng lệnh grep chuỗi chắc chắn tồn tại để chứng phép đo sống.
  let hits = 0;
  try {
    execSync(`grep -rn "Nhóm CID/campaign theo project" src`, { cwd: ROOT });
    hits = 1;
  } catch (e) {
    // grep exit code 1 = không match ⇒ 0 hits (đúng kỳ vọng)
    hits = 0;
  }
  assert(hits === 0, 'grep "Nhóm CID/campaign theo project" src = 0 hit');

  // Control dương: chuỗi chắc chắn có trong src
  let controlHits = 0;
  try {
    execSync(`grep -rn "Affiliate Offers" src`, { cwd: ROOT });
    controlHits = 1;
  } catch { controlHits = 0; }
  assert(controlHits === 1, 'control dương: "Affiliate Offers" tồn tại (phép đo sống)');
}

// ═══════════════════════════════════════════════════════════════════════
console.log(`\n${pass}/${pass + fail} pass`);
if (fail) process.exit(1);

// ─── ĐỘT BIẾN 2 CHIỀU (mẫu — dán output cả 2 chiều vào ship report) ────
//
// (a) SAI-ĐỎ: xoá 1 entry khỏi TABS array trong projects/page.tsx
//     ĐÚNG-KHÁC-XANH: rename biến TABS → TAB_ITEMS + tab-key `research` giữ nguyên
//
// (b) SAI-ĐỎ: đổi `summary.unresolvedCids` → `summary.violatingCids`
//     ĐÚNG-KHÁC-XANH: rename biến local `const unresolvedCount` → `const toResolve`
//                    nhưng giữ nguồn `summary.unresolvedCids.length`
//
// (c) SAI-ĐỎ: đổi topic="billing-canon" → topic="net-profit"
//     ĐÚNG-KHÁC-XANH: đổi vị trí <ExplainButton> trong JSX (giữ nguyên topic)
//
// (d) SAI-ĐỎ: đổi nhãn "Xem chi tiết →" thành "Resolve →"
//     ĐÚNG-KHÁC-XANH: dịch "Xem chi tiết" sang "View details →" — assert (d) sẽ ĐỎ
//                    (nhãn phải đúng chữ Việt — đây là guard cứng)
//                    NOTE: nếu Jason chốt dịch English, sửa assert cùng lượt
//
// (e) SAI-ĐỎ: đổi thứ tự cột Offer ra sau Employee
//     ĐÚNG-KHÁC-XANH: rename biến prop `a.affiliateOffer` → `a.affiliateOffer!` (non-null)
//                    hoặc bọc cell trong <Fragment>
//
// (f) SAI-ĐỎ: đổi import path `@/lib/cockpit/unresolved-detail` → `@/lib/cockpit/inv1-detail`
//     ĐÚNG-KHÁC-XANH: alias import `import { fetchUnresolvedCidsDetail as fetchIt }`
//                    (assert kiểm mention tên `fetchUnresolvedCidsDetail` bất kể alias)
//
// (g) SAI-ĐỎ: thêm chuỗi "Nhóm CID/campaign theo project" vào 1 file mới trong src/
//     ĐÚNG-KHÁC-XANH: đổi chữ hoa/thường "nhóm cid/campaign theo project" — assert
//                    grep case-sensitive, phải cùng chữ hoa/thường ⇒ vẫn 0 hit XANH
