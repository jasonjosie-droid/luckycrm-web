// IA/N9 (2026-08-14) · SOURCE-TRUTH GUARD gỡ AG Grid.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts). N9 thay AG Grid bằng HTML table + shared
// component `SortableTh` + `EditableCell`. Nghiệp vụ Fund GIỮ NGUYÊN
// (cột · công thức · quyền) — chỉ đổi thứ dựng ra bảng.
//
// Bất biến kiểm 4 nhóm (EXECUTOR §14 V5):
//
//   (a) grep `AgGridReact` toàn src = 0 (hết import + hết JSX)
//   (b) package.json KHÔNG còn `ag-grid-community` + `ag-grid-react`
//   (c) WHITELIST số cột từng bảng (6 bảng · tổng 44 cột) — thiếu/thừa
//       cột ⇒ ĐỎ (chống rụng cột lúc chuyển bảng).
//       LƯU Ý: mail-resources thực 1 lưới (KHÔNG 2 như spec PLAN §4.5h
//       line 377) — áp NT4 tin số đo thật.
//   (d) EditableCell.tsx KHÔNG chứa literal mảng role
//       (`['SYSTEM'` · `['OWNER'` · `['LEADER'` v.v.) — quyền phải là
//       prop `disabled` từ ngoài, không copy mảng role. Chống bệnh
//       FundWorkspace.tsx cũ (mảng role hard-code line 133).
//   (e) SortableTh + EditableCell tồn tại + shared component có `use client`.
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §14 V5):
//   • (a) SAI thêm lại `import { AgGridReact } from 'ag-grid-react'` vào
//     FundWorkspace.tsx → ĐỎ; ĐÚNG-VIẾT-KHÁC: rename biến local → XANH.
//   • (b) SAI thêm `"ag-grid-community": "33.0.3"` vào package.json → ĐỎ;
//     ĐÚNG-VIẾT-KHÁC: thêm dep khác (VD "lodash": "*") → XANH.
//   • (c) SAI xoá 1 label `'Ghi chú'` khỏi Fund cols → ĐỎ;
//     ĐÚNG-VIẾT-KHÁC: rename `label: 'Ghi chú'` → `label: "Ghi chú"`
//     (đổi quote) → XANH.
//   • (d) SAI thêm `const CAN_EDIT_ROLES = ['SYSTEM','OWNER',...]` vào
//     EditableCell.tsx → ĐỎ; ĐÚNG-VIẾT-KHÁC: thêm comment `// SYSTEM role`
//     (comment bị strip) → XANH.
//
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const FUND_FILE = join(ROOT, 'src', 'app', '(dash)', 'treasury', 'fund', 'FundWorkspace.tsx');
const FUND_CSS = join(ROOT, 'src', 'app', '(dash)', 'treasury', 'fund', 'fund-workspace.css');
const MAIL_FILE = join(ROOT, 'src', 'app', '(dash)', 'settings', 'mail-resources', 'MailResourcesWorkspace.tsx');
const SORTABLE_FILE = join(ROOT, 'src', 'components', 'table', 'SortableTh.tsx');
const EDITABLE_FILE = join(ROOT, 'src', 'components', 'table', 'EditableCell.tsx');
const PKG_FILE = join(ROOT, 'package.json');

// Strip comment (line + block + JSX) để guard đọc CODE thật, không kêu vì
// mô tả trong docstring (feedback_source_truth_guard_regex_anchors).
function stripComments(src) {
  let out = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, p1) => p1 + ' '.repeat(m.length - p1.length));
  return out;
}

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ ' + msg);
    process.exitCode = 1;
    throw new Error(msg);
  }
}

const results = [];
function group(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: String(e.message || e) }); }
}

// ---------------- (a) AgGridReact trong src = 0 ----------------

group('(a) AgGridReact toàn src = 0', () => {
  const fund = stripComments(readFileSync(FUND_FILE, 'utf8'));
  const mail = stripComments(readFileSync(MAIL_FILE, 'utf8'));
  const fundHits = [...fund.matchAll(/\bAgGridReact\b/g)].length;
  const mailHits = [...mail.matchAll(/\bAgGridReact\b/g)].length;
  assert(fundHits === 0, `Fund vẫn còn ${fundHits} AgGridReact ref (kỳ vọng 0)`);
  assert(mailHits === 0, `Mail-resources vẫn còn ${mailHits} AgGridReact ref (kỳ vọng 0)`);
  const fundCss = readFileSync(FUND_CSS, 'utf8');
  const cssAg = [...fundCss.matchAll(/\bag-[a-z-]+/g)].length;
  assert(cssAg === 0, `fund-workspace.css vẫn còn ${cssAg} rule ag-* (kỳ vọng 0)`);
});

// ---------------- (b) package.json không còn ag-grid-* ----------------

group('(b) package.json không có ag-grid-*', () => {
  const pkg = readFileSync(PKG_FILE, 'utf8');
  const hits = [...pkg.matchAll(/"ag-grid[^"]*"/g)].length;
  assert(hits === 0, `package.json vẫn còn ${hits} ag-grid entry (kỳ vọng 0)`);
});

// ---------------- (c) Whitelist số cột 6 bảng ----------------

// FUND (5 lưới ColSpec · 30 cột) — thứ tự khớp file FundWorkspace.tsx (Z1→Z2→Z3→Z4→Z5).
// K3a-v2 (2026-08-15) đổi grid Topups từ 10 → 12 cột: (Chuyển, Phí, Rate) →
// (Đơn vị, Tiền Chuyển, Phí suy ra, Rate ₫/đơn vị · giá mua, TT VNĐ suy ra · giá mua) —
// bù đắp Quỹ Ads đổi ý nghĩa lượng ĐÍCH (SHEET §1 · D86 · V2). Zone 6 rate matrix là
// raw <table>, không phải ColSpec ⇒ không đếm ở đây.
// Multiset: label → số lần xuất hiện trong file (một số label lặp: '#' 2, 'Ngày' 2).
const FUND_LABELS = {
  '#': 2,
  'Ngày Góp': 1,
  'Số Tiền': 1,
  'Tiền tệ': 1,
  'Người Góp': 1,
  'Ghi chú': 1,
  'Tháng': 1,
  'Góp Quỹ (USD)': 1,
  'Nạp Camp (USD)': 1,
  'Chi khác (USD)': 1,
  'Chênh Lệch (USD)': 1,
  'Ngày': 2,
  'CID': 1,
  'TK': 1,
  'Đơn vị': 1,
  'Quỹ Ads': 1,
  'Tiền Chuyển': 1,
  'Phí (suy ra)': 1,
  'Rate (₫/đơn vị · giá mua)': 1,
  'TT VNĐ (suy ra · giá mua)': 1,
  'Status': 1,
  'Pay': 1,
  'Note': 1,
  'Chỉ số': 1,
  'Giá trị': 1,
  'Người rút': 1,
  'Số tiền': 1,
  'Lý do': 1,
};
const FUND_EXPECTED_TOTAL = Object.values(FUND_LABELS).reduce((a, b) => a + b, 0); // 30

// MAIL RESOURCES (1 lưới · 16 cột)
const MAIL_LABELS = {
  'ID': 1,
  'Seller': 1,
  'Người Dùng': 1,
  'Profile': 1,
  'Created Day': 1,
  'Email': 1,
  'Password': 1,
  '2FA Secret': 1,
  'Recovery Email': 1,
  'hello_': 1,
  'Progress': 1,
  'NOTE': 1,
  'Label Founder': 1,
  'Label Leader': 1,
  'Label Staff': 1,
  'Label Dept': 1,
};
const MAIL_EXPECTED_TOTAL = Object.values(MAIL_LABELS).reduce((a, b) => a + b, 0); // 16

function extractLabels(src) {
  const stripped = stripComments(src);
  // Chỉ đếm label trong các block `useMemo<ColSpec...>` — cột bảng thật.
  // Tránh nhận nhầm `{ label: 'Owner' }` trong ImportWizard default labels config
  // hay các option UI khác.
  const blocks = [...stripped.matchAll(/useMemo<ColSpec[\s\S]*?\], \[[^\]]*\]\);/g)].map((m) => m[0]);
  if (blocks.length === 0) return [];
  const joined = blocks.join('\n');
  const re = /label:\s*['"]([^'"\n]+)['"]/g;
  const out = [];
  let m;
  while ((m = re.exec(joined))) out.push(m[1]);
  return out;
}

group('(c) Fund có đủ 30 label (5 lưới · 6+5+12+2+5) — K3a-v2', () => {
  const src = readFileSync(FUND_FILE, 'utf8');
  const labels = extractLabels(src);
  assert(
    labels.length === FUND_EXPECTED_TOTAL,
    `Fund labels count = ${labels.length}, kỳ vọng ${FUND_EXPECTED_TOTAL}. Found: ${JSON.stringify(labels)}`,
  );
  const count = {};
  for (const l of labels) count[l] = (count[l] || 0) + 1;
  for (const [label, expected] of Object.entries(FUND_LABELS)) {
    assert(
      count[label] === expected,
      `Fund label '${label}' xuất hiện ${count[label] || 0} lần, kỳ vọng ${expected}`,
    );
  }
  // Chống thêm label mới không có trong whitelist
  for (const label of Object.keys(count)) {
    assert(
      FUND_LABELS[label] !== undefined,
      `Fund label lạ '${label}' KHÔNG có trong whitelist — thêm cột mới đi kèm cập nhật guard N9`,
    );
  }
});

group('(c) Mail-Resources có đủ 16 label (1 lưới)', () => {
  const src = readFileSync(MAIL_FILE, 'utf8');
  const labels = extractLabels(src);
  assert(
    labels.length === MAIL_EXPECTED_TOTAL,
    `Mail labels count = ${labels.length}, kỳ vọng ${MAIL_EXPECTED_TOTAL}. Found: ${JSON.stringify(labels)}`,
  );
  const count = {};
  for (const l of labels) count[l] = (count[l] || 0) + 1;
  for (const [label, expected] of Object.entries(MAIL_LABELS)) {
    assert(
      count[label] === expected,
      `Mail label '${label}' xuất hiện ${count[label] || 0} lần, kỳ vọng ${expected}`,
    );
  }
  for (const label of Object.keys(count)) {
    assert(
      MAIL_LABELS[label] !== undefined,
      `Mail label lạ '${label}' KHÔNG có trong whitelist`,
    );
  }
});

// ---------------- (d) EditableCell KHÔNG chép mảng role ----------------

group('(d) EditableCell KHÔNG literal mảng role', () => {
  const src = stripComments(readFileSync(EDITABLE_FILE, 'utf8'));
  // Cấm literal role trong mảng — quyền phải đi qua prop `disabled`.
  const roleLits = /\[\s*['"](SYSTEM|OWNER|ADMIN|MANAGER|LEADER|MEMBER)['"]/;
  assert(!roleLits.test(src), 'EditableCell chứa literal role — sai luật feedback_second_copy_always_drifts (role phải là prop từ ngoài)');
  // Cấm literal role string bất kỳ (chống `if (role === 'SYSTEM')` v.v.)
  const roleStrings = /['"](SYSTEM|OWNER|ADMIN|MANAGER|LEADER|MEMBER)['"]/;
  assert(!roleStrings.test(src), 'EditableCell chứa literal role string — quyền phải là prop disabled');
});

// ---------------- (e) SortableTh + EditableCell tồn tại ----------------

group('(e) Shared component tồn tại + use client', () => {
  const sortable = readFileSync(SORTABLE_FILE, 'utf8');
  const editable = readFileSync(EDITABLE_FILE, 'utf8');
  assert(/^['"]use client['"]/m.test(sortable), 'SortableTh thiếu `use client` directive');
  assert(/^['"]use client['"]/m.test(editable), 'EditableCell thiếu `use client` directive');
  // Export default là hợp đồng shared component chung
  assert(/export default function SortableTh/.test(sortable), 'SortableTh thiếu `export default function SortableTh`');
  assert(/export default function EditableCell/.test(editable), 'EditableCell thiếu `export default function EditableCell`');
  // Fund + Mail import shared SortableTh + Fund import EditableCell
  const fund = readFileSync(FUND_FILE, 'utf8');
  const mail = readFileSync(MAIL_FILE, 'utf8');
  assert(/from '@\/components\/table\/SortableTh'/.test(fund), 'Fund KHÔNG import SortableTh chung');
  assert(/from '@\/components\/table\/SortableTh'/.test(mail), 'Mail KHÔNG import SortableTh chung');
  assert(/from '@\/components\/table\/EditableCell'/.test(fund), 'Fund KHÔNG import EditableCell chung');
});

// ---------------- Report ----------------

const fails = results.filter((r) => !r.ok);
if (fails.length === 0) {
  console.log(`ia-n9-no-aggrid: PASS (${results.length}/${results.length} groups)`);
  results.forEach((r) => console.log('  ✓ ' + r.name));
} else {
  console.error(`ia-n9-no-aggrid: FAIL (${fails.length}/${results.length} groups)`);
  results.forEach((r) => console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.err ? ' — ' + r.err : '')));
  process.exit(1);
}
