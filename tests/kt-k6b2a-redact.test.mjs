// K6-β2a · V3 · TEST HÀNH VI THẬT trên `redact.mjs` (D175 · lối thoát trần D174)
//
// Import THẲNG sidecar (khuôn `tests/analytics-period-diff.test.mjs` +
// `tests/kt-k11-role-ladder.test.mjs`): gọi hàm với dữ liệu dựng inline,
// KIỂM GIÁ TRỊ trả về. KHÔNG readFileSync + regex (guard cú pháp) — hàm
// thuần cần test hành vi (luật 8d).
//
// Sàn 7 ca prompt V3 (SÀN không TRẦN · luật 8f) + đột biến-per-mệnh-đề dưới
// bảng ca. `okLog` KHÔNG dùng (E13 · guard không đỏ được = chứng minh rỗng).
//
// ┌── BẢNG MỆNH ĐỀ V1 (tự sinh · SÀN không TRẦN · luật 8f) ──────────────
// │ M-A · Lọc DÒNG D75 · caller thường loại member bậc CAO HƠN     · ca ①
// │ M-B · Lọc DÒNG D75 · caller SYSTEM thấy mọi bậc                · ca ②
// │ M-C 🟥 · Lọc DÒNG D181 · caller KHÔNG thấy dòng NGANG bậc      · ca ⑤ (ĐẢO NGHĨA)
// │ M-D · Lọc DÒNG D75 · bậc lạ ⇒ loại (fail-safe · role-rank V1b) · assert riêng
// │ M-E · Lọc Ô D62 · permKey ∉ visible ⇒ VẮNG MẶT (không cờ locked) · ca ③
// │ M-F · Lọc Ô D62 · SYSTEM thấy mọi permKey                       · ca ② phụ
// │ M-G · Filter grants ngoài registry                              · ca ⑥
// │ M-H · Merge default-by-role: cells[k] source='default' khi role có default
// │ M-I · Explicit grant thắng default: source='grant' + grantedBy
// │ M-J · Input rỗng · không throw · trả rỗng                       · ca ⑦
// │ M-K · caller.granted rỗng · trả rỗng permKeys, không thấy tất cả · ca ⑦ phụ
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có — mọi mệnh đề dựng được đột
// │ biến ĐỎ qua thay đổi input hoặc thay đổi hàm redact.mjs (verify lúc
// │ MASTER review).
// │
// │ 🟥 §HF-DELEG-LADDER · D181 · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH (không nới test):
// │ Ca ⑤ trước cook §HF-DELEG-LADDER: *"LEADER thấy dòng LEADER khác"*
// │ (điều kiện lọc bằng `hasAtLeastRank` ⇒ bằng bậc GIỮ). Sau HF, LEADER
// │ không cấp được gì cho LEADER khác ⇒ mọi ô của dòng đó là ô-không-cấp-
// │ được, mà D62 chốt ẨN (không phải khoá + tooltip). Đồng thời PC v2 là
// │ CÔNG CỤ PHÂN QUYỀN, không phải bảng tra cứu. Đổi điều kiện sang
// │ `canDelegateToRole` (THẤP HƠN HẲN · một luật một chỗ · CẤM điều kiện
// │ thứ hai song song · D169) ⇒ ca ⑤ ĐẢO nghĩa: LEADER **KHÔNG** thấy
// │ dòng LEADER khác. SYSTEM giữ nguyên D75 (ROLE_RANK.SYSTEM=9).
// └──────────────────────────────────────────────────────────────────────

import { redact } from '../src/lib/permissions/redact.mjs';

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K6-β2a · redact hàm thuần — test HÀNH VI thật');

// ── Dữ liệu chung ────────────────────────────────────────────────────
const PERM_KEYS = /** @type {const} */ ([
  'commission', 'totalPay', 'totalAds', 'totalBonus',
  'fund',
  'tools_menu', 'metaspy.ads-scanner',
  'create_offer',
]);

// Snapshot ROLE_DEFAULT_GRANTS đơn giản cho test (dữ liệu → hàm nhận trực tiếp,
// không import file real để test không lệ thuộc thay đổi defaults). Đủ để
// phân biệt source='default' vs 'grant' ở M-H/M-I.
const DEFAULTS = /** @type {const} */ ({
  STAFF: /** @type {readonly string[]} */ ([]),
  LEADER: /** @type {readonly string[]} */ (['commission', 'totalPay', 'totalAds', 'totalBonus', 'tools_menu']),
  FOUNDER: /** @type {readonly string[]} */ ([
    'commission', 'totalPay', 'totalAds', 'totalBonus',
    'fund',
    'tools_menu', 'metaspy.ads-scanner',
    'create_offer',
  ]),
});

const MEMBERS_FULL = [
  { userId: 1, name: 'Alice',   email: 'a@x', role: 'FOUNDER', grants: [] },
  { userId: 2, name: 'Bob',     email: 'b@x', role: 'LEADER',  grants: [{ permKey: 'fund', grantedBy: 99 }] },
  { userId: 3, name: 'Charlie', email: 'c@x', role: 'LEADER',  grants: [] },
  { userId: 4, name: 'Dave',    email: 'd@x', role: 'STAFF',   grants: [{ permKey: 'commission', grantedBy: 99 }] },
];

// ── Ca ① · caller LEADER · dòng FOUNDER KHÔNG có trong output (D75) ───
{
  const out = redact({
    caller: { role: 'LEADER', isSystem: false, granted: ['commission', 'totalPay', 'tools_menu'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  // FOUNDER (userId=1) KHÔNG được xuất hiện — không "có nhưng khoá"
  assert(
    out.members.every((m) => m.userId !== 1),
    'Ca ① · caller LEADER · FOUNDER (userId=1) VẮNG MẶT hoàn toàn (D75 · không phải hidden flag)',
  );
  // 🟥 §HF-DELEG-LADDER · D181 · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH (chain-reaction ca ⑤):
  // Trước cook: caller LEADER giữ NGANG BẬC ⇒ 3 dòng (2 LEADER Bob/Charlie
  // + 1 STAFF Dave). Sau cook (D181 · điều kiện lọc = `canDelegateToRole`
  // THẤP HƠN HẲN): 2 dòng LEADER bị lọc ⇒ CHỈ CÒN 1 dòng STAFF (Dave).
  // Cùng D-số với ĐẢO NGHĨA ca ⑤ — không phải nới test.
  assert(
    out.members.length === 1,
    `Ca ① 🟥 · còn 1 dòng (STAFF Dave · D181 lọc dòng LEADER khác), got ${out.members.length}`,
  );
}

// ── Ca ② · caller SYSTEM · thấy MỌI dòng kể cả FOUNDER (D75 Mastermind) ─
{
  const out = redact({
    caller: { role: 'STAFF', isSystem: true, granted: [] },  // granted rỗng — SYSTEM bypass
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  assert(
    out.members.length === 4,
    `Ca ② · SYSTEM thấy 4 dòng (kể cả FOUNDER), got ${out.members.length}`,
  );
  assert(
    out.members.some((m) => m.userId === 1),
    'Ca ② · SYSTEM thấy FOUNDER userId=1',
  );
  // M-F · SYSTEM thấy mọi permKey (không cắt cột)
  assert(
    out.permKeys.length === PERM_KEYS.length,
    `Ca ②/M-F · SYSTEM thấy đủ ${PERM_KEYS.length} permKeys, got ${out.permKeys.length}`,
  );
}

// ── Ca ③ · caller không có permKey X · X VẮNG MẶT (D62 · không cờ locked) ─
{
  // caller có 'commission', KHÔNG có 'fund'
  const out = redact({
    caller: { role: 'LEADER', isSystem: false, granted: ['commission'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  // 'fund' PHẢI vắng mặt khỏi output.permKeys
  assert(
    !out.permKeys.includes('fund'),
    'Ca ③ · permKey "fund" VẮNG MẶT khỏi output.permKeys (D62 ẨN LUÔN, không khoá + tooltip)',
  );
  // 'fund' PHẢI vắng mặt khỏi MỌI cells (kiểm mọi member)
  const anyFundCell = out.members.some((m) => 'fund' in m.cells);
  assert(
    !anyFundCell,
    'Ca ③ · "fund" VẮNG MẶT khỏi cells của MỌI member (E13 · kiểm vắng mặt, không cờ)',
  );
  // 'commission' vẫn có trong permKeys (caller có)
  assert(
    out.permKeys.includes('commission'),
    'Ca ③ · permKey "commission" (caller có) VẪN xuất hiện',
  );
}

// ── Ca ④ · caller có permKey X · X trong output.permKeys + cells hợp lệ (D44) ─
{
  const out = redact({
    caller: { role: 'FOUNDER', isSystem: false, granted: ['commission', 'totalPay', 'fund'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  assert(
    out.permKeys.includes('fund'),
    'Ca ④ · "fund" (caller có) trong output.permKeys — cấp được (D44 implicit)',
  );
  // Bob (userId=2, LEADER) có 'fund' grant với grantedBy=99 ⇒ cells.fund present + source='grant'
  const bob = out.members.find((m) => m.userId === 2);
  assert(!!bob, 'Ca ④ · Bob (userId=2) tồn tại');
  if (bob) {
    assert(
      bob.cells.fund && bob.cells.fund.source === 'grant' && bob.cells.fund.grantedBy === 99,
      `Ca ④ · Bob.cells.fund source='grant' grantedBy=99, got ${JSON.stringify(bob.cells.fund)}`,
    );
  }
}

// ── Ca ⑤ 🟥 · caller LEADER · dòng LEADER khác NGANG bậc · ẨN (D181) ──
// §HF-DELEG-LADDER · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH theo D181 (không phải nới test):
// điều kiện lọc dòng đổi từ `hasAtLeastRank` (bằng bậc GIỮ) sang
// `canDelegateToRole` (THẤP HƠN HẲN). LEADER không cấp được gì cho LEADER
// khác ⇒ dòng đó là ô-không-cấp-được, mà D62 chốt ẨN. STAFF (thấp hơn caller)
// vẫn HIỆN. Xem header comment M-C cho lý do đầy đủ.
{
  const out = redact({
    caller: { role: 'LEADER', isSystem: false, granted: ['commission'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  // Bob + Charlie đều LEADER — cả 2 phải ẨN (D181 · trước HF thì HIỆN)
  assert(
    out.members.every((m) => m.userId !== 2),
    'Ca ⑤ 🟥 · LEADER KHÔNG thấy dòng LEADER khác (Bob userId=2) — D181 ĐẢO NGHĨA từ β2a (trước HF: HIỆN · sau HF: ẨN vì ô-không-cấp-được)',
  );
  assert(
    out.members.every((m) => m.userId !== 3),
    'Ca ⑤ 🟥 · LEADER KHÔNG thấy dòng LEADER khác (Charlie userId=3) — D181 ĐẢO NGHĨA',
  );
  // STAFF (Dave · bậc thấp hơn caller) VẪN hiện — luật "THẤP HƠN HẲN"
  assert(
    out.members.some((m) => m.userId === 4),
    'Ca ⑤ · LEADER thấy STAFF (Dave userId=4) — bậc THẤP HƠN caller GIỮ',
  );
  // FOUNDER (Alice · bậc cao hơn) vẫn ẨN (D75 nguyên gốc)
  assert(
    out.members.every((m) => m.userId !== 1),
    'Ca ⑤ · LEADER KHÔNG thấy FOUNDER (Alice userId=1) — D75 nguyên gốc',
  );
  // Sau HF, chỉ còn Dave (STAFF) trong output ⇒ đúng 1 dòng
  assert(
    out.members.length === 1,
    `Ca ⑤ 🟥 · caller LEADER thấy CHỈ MỘT dòng (STAFF Dave) — got ${out.members.length} (D181 · SÀN cho đột biến DoD #11)`,
  );
}

// ── Ca ⑥ · member có grant chứa khoá NGOÀI registry · LOẠI ────────────
{
  const rogueMembers = [
    { userId: 10, role: 'STAFF', grants: [
      { permKey: 'commission', grantedBy: null },          // hợp lệ (∈ registry)
      { permKey: 'FAKE_KEY_XYZ', grantedBy: null },        // ngoài registry
      { permKey: 'another.fake', grantedBy: null },        // ngoài registry
    ]},
  ];
  const out = redact({
    caller: { role: 'FOUNDER', isSystem: false, granted: ['commission', 'FAKE_KEY_XYZ'] },
    members: rogueMembers,
    permKeys: PERM_KEYS,  // registry — CHỈ có 'commission', KHÔNG có 'FAKE_KEY_XYZ'
    roleDefaults: DEFAULTS,
  });
  assert(
    !out.permKeys.includes('FAKE_KEY_XYZ') && !out.permKeys.includes('another.fake'),
    'Ca ⑥ · permKeys ngoài registry KHÔNG xuất hiện ở output.permKeys',
  );
  const member = out.members[0];
  assert(
    !!member && !('FAKE_KEY_XYZ' in member.cells) && !('another.fake' in member.cells),
    'Ca ⑥ · grants ngoài registry bị LOẠI khỏi cells',
  );
  assert(
    !!member && !!member.cells.commission,
    'Ca ⑥ · grant hợp lệ (commission) VẪN xuất hiện',
  );
}

// ── Ca ⑦ · Input rỗng / caller 0 quyền · trả rỗng · không throw ───────
{
  let threw = false;
  let out;
  try {
    out = redact({
      caller: { role: 'LEADER', isSystem: false, granted: [] },
      members: [],
      permKeys: PERM_KEYS,
      roleDefaults: DEFAULTS,
    });
  } catch (e) {
    threw = true;
  }
  assert(!threw, 'Ca ⑦ · input rỗng · KHÔNG throw');
  assert(out !== undefined && out.members.length === 0, 'Ca ⑦ · members rỗng');
  // caller.granted rỗng ⇒ output.permKeys rỗng (KHÔNG rơi về "thấy tất cả")
  assert(
    out !== undefined && out.permKeys.length === 0,
    `Ca ⑦/M-K · caller.granted rỗng ⇒ permKeys rỗng (KHÔNG "thấy tất cả"), got ${out?.permKeys.length}`,
  );

  // M-K phụ: members đầy đủ + caller.granted rỗng ⇒ vẫn permKeys rỗng
  const out2 = redact({
    caller: { role: 'LEADER', isSystem: false, granted: [] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  assert(
    out2.permKeys.length === 0,
    'M-K · caller 0 quyền dù có member ⇒ permKeys rỗng (D62 · không thấy ô nào)',
  );
}

// ── M-D · Bậc lạ ⇒ loại (fail-safe · role-rank.mjs V1b hỏng-đóng) ─────
{
  const rogueRoleMembers = [
    { userId: 100, role: 'ADMIN', grants: [] },       // K11 thang: STAFF|LEADER|FOUNDER — 'ADMIN' lạ
    { userId: 101, role: 'MANAGER', grants: [] },     // cũng lạ
    { userId: 102, role: 'STAFF', grants: [] },       // hợp lệ
  ];
  const out = redact({
    caller: { role: 'LEADER', isSystem: false, granted: ['commission'] },
    members: rogueRoleMembers,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  assert(
    out.members.every((m) => m.userId === 102),
    `M-D · bậc lạ (ADMIN/MANAGER) LOẠI, chỉ STAFF (userId=102) còn, got ${JSON.stringify(out.members.map((m) => m.userId))}`,
  );
}

// ── M-H · Merge default-by-role: cells[k] source='default' khi role có default ─
{
  // Alice là FOUNDER, DEFAULTS.FOUNDER có 'commission'. Không có grant explicit.
  const out = redact({
    caller: { role: 'STAFF', isSystem: true, granted: [] },  // SYSTEM để thấy Alice
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  const alice = out.members.find((m) => m.userId === 1);
  assert(
    !!alice && alice.cells.commission && alice.cells.commission.source === 'default',
    `M-H · Alice (FOUNDER) cells.commission source='default' (từ DEFAULTS.FOUNDER, không grant), got ${JSON.stringify(alice?.cells.commission)}`,
  );
  // Charlie LEADER · DEFAULTS.LEADER có 'commission' · không grant explicit
  const charlie = out.members.find((m) => m.userId === 3);
  assert(
    !!charlie && charlie.cells.commission && charlie.cells.commission.source === 'default',
    `M-H · Charlie (LEADER) cells.commission source='default' (từ DEFAULTS.LEADER), got ${JSON.stringify(charlie?.cells.commission)}`,
  );
}

// ── M-I · Explicit grant thắng default: source='grant' + grantedBy ────
{
  // Dave (STAFF, DEFAULTS.STAFF = []) có grant explicit 'commission' với grantedBy=99
  const out = redact({
    caller: { role: 'STAFF', isSystem: true, granted: [] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  const dave = out.members.find((m) => m.userId === 4);
  assert(
    !!dave && dave.cells.commission && dave.cells.commission.source === 'grant' && dave.cells.commission.grantedBy === 99,
    `M-I · Dave (STAFF) cells.commission source='grant' grantedBy=99 (default STAFF rỗng, grant explicit thắng), got ${JSON.stringify(dave?.cells.commission)}`,
  );

  // Test edge: nếu cả default VÀ grant, grant thắng (source='grant', giữ grantedBy)
  // Bob (LEADER, DEFAULTS.LEADER có 'commission') giả sử thêm explicit grant 'commission' grantedBy=88
  const bobWithGrant = [
    ...MEMBERS_FULL.filter((m) => m.userId !== 2),
    { userId: 2, name: 'Bob', email: 'b@x', role: 'LEADER', grants: [
      { permKey: 'commission', grantedBy: 88 },  // Explicit trùng default
      { permKey: 'fund', grantedBy: 99 },
    ]},
  ];
  const out2 = redact({
    caller: { role: 'STAFF', isSystem: true, granted: [] },
    members: bobWithGrant,
    permKeys: PERM_KEYS,
    roleDefaults: DEFAULTS,
  });
  const bob2 = out2.members.find((m) => m.userId === 2);
  assert(
    !!bob2 && bob2.cells.commission && bob2.cells.commission.source === 'grant' && bob2.cells.commission.grantedBy === 88,
    `M-I edge · Bob explicit grant 'commission' thắng default: source='grant' grantedBy=88, got ${JSON.stringify(bob2?.cells.commission)}`,
  );
}

console.log(`\n▶ kt/K6-β2a · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
