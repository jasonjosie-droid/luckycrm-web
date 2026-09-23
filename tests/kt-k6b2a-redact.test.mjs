// K6-β2a · V3 · TEST HÀNH VI THẬT trên `redact.mjs` (D175 · lối thoát trần D174)
// §HF-GRANT-MODEL · V7(c) · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH theo D184 (Jason chốt 22/08):
//   - Bỏ tham số `roleDefaults` (V6 · sau khi hàm thuần không còn dùng nó).
//   - Ca M-H đổi nghĩa: nguồn `source='default'` = hàng Permission có
//     `grantedBy=null` (seed theo vai · V4 điểm 1-4), KHÔNG PHẢI "role có
//     default nhưng chưa grant". Sau §HF-GRANT-MODEL, defaults.ts thành
//     BẢNG SEED — 4 điểm gắn seed tạo hàng Permission (grantedBy=null) khi
//     tạo membership/đổi vai. Vắng hàng = TỪ CHỐI (§2.3) áp đồng đều mọi bậc.
//   - Ca M-I giữ semantic bề mặt (source='grant', grantedBy=X), nhưng nghĩa
//     bên dưới đổi: là "grantedBy có giá trị" (cấp tay · D44 label), không
//     phải "explicit thắng default".
//
// Import THẲNG sidecar (khuôn `tests/analytics-period-diff.test.mjs` +
// `tests/kt-k11-role-ladder.test.mjs`): gọi hàm với dữ liệu dựng inline,
// KIỂM GIÁ TRỊ trả về. KHÔNG readFileSync + regex (guard cú pháp) — hàm
// thuần cần test hành vi (luật 8d).
//
// SÀN 7 ca prompt V3 (SÀN không TRẦN · luật 8f) + đột biến-per-mệnh-đề dưới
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
// │ M-H 🟥 · Hàng Permission grantedBy=null ⇒ source='default' (V6 · D184)
// │ M-I 🟥 · Hàng Permission grantedBy!=null ⇒ source='grant' + grantedBy (V6 · D44)
// │ M-J · Input rỗng · không throw · trả rỗng                       · ca ⑦
// │ M-K · caller.granted rỗng · trả rỗng permKeys, không thấy tất cả · ca ⑦ phụ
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

// §HF-GRANT-MODEL · V6 · MEMBERS_FULL nay khai `grants[]` phản ánh MÔ HÌNH MỚI:
// mỗi thứ member "có" phải là 1 hàng Permission. Seed theo vai = grantedBy=null;
// cấp tay = grantedBy=<userId người cấp>. Alice (FOUNDER) có seed cho một số
// permKey (grantedBy=null). Bob (LEADER) có 1 grant tay (grantedBy=99). Dave
// (STAFF) có 1 grant tay (grantedBy=99). Charlie (LEADER) chưa có gì.
const MEMBERS_FULL = [
  { userId: 1, name: 'Alice', email: 'a@x', role: 'FOUNDER', grants: [
    { permKey: 'commission', grantedBy: null },  // seed theo vai (V6)
    { permKey: 'fund',       grantedBy: null },  // seed theo vai
  ]},
  { userId: 2, name: 'Bob', email: 'b@x', role: 'LEADER', grants: [
    { permKey: 'fund', grantedBy: 99 },  // cấp tay (D44)
  ]},
  { userId: 3, name: 'Charlie', email: 'c@x', role: 'LEADER', grants: [] },
  { userId: 4, name: 'Dave', email: 'd@x', role: 'STAFF', grants: [
    { permKey: 'commission', grantedBy: 99 },  // cấp tay
  ]},
];

// ── Ca ① · caller LEADER · dòng FOUNDER KHÔNG có trong output (D75) ───
{
  const out = redact({
    caller: { role: 'LEADER', isElevated: false, granted: ['commission', 'totalPay', 'tools_menu'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
  });
  // FOUNDER (userId=1) KHÔNG được xuất hiện — không "có nhưng khoá"
  assert(
    out.members.every((m) => m.userId !== 1),
    'Ca ① · caller LEADER · FOUNDER (userId=1) VẮNG MẶT hoàn toàn (D75 · không phải hidden flag)',
  );
  // 🟥 §HF-DELEG-LADDER · D181 · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH (chain-reaction ca ⑤):
  // Sau HF-DELEG (D181 · điều kiện lọc = `canDelegateToRole` THẤP HƠN HẲN):
  // caller LEADER chỉ thấy STAFF ⇒ 1 dòng (Dave).
  assert(
    out.members.length === 1,
    `Ca ① 🟥 · còn 1 dòng (STAFF Dave · D181 lọc dòng LEADER khác), got ${out.members.length}`,
  );
}

// ── Ca ② · caller elevated FOUNDER · D458 Option A STRICT ─────────────────
// 🟥 Democratize (D458): KHÔNG còn tier trên FOUNDER. Elevated dùng VAI THẬT cho
// LỌC DÒNG (canDelegateToRole · Founder thấy LEADER/STAFF, KHÔNG thấy Founder
// peer · D75) — nhưng isElevated mở TOÀN CỘT (all-permissions capability · L47).
{
  const out = redact({
    caller: { role: 'FOUNDER', isElevated: true, granted: [] },  // elevated Founder (D468)
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
  });
  assert(
    out.members.length === 3,
    `Ca ② · elevated FOUNDER thấy 3 dòng LEADER/STAFF (Bob·Charlie·Dave · vai thật), got ${out.members.length}`,
  );
  assert(
    out.members.every((m) => m.userId !== 1),
    'Ca ② 🟥 · elevated FOUNDER KHÔNG thấy Founder peer (Alice userId=1) — no tier above FOUNDER (D458 · D75)',
  );
  // M-F · isElevated mở toàn cột (all-permissions capability · redact L47)
  assert(
    out.permKeys.length === PERM_KEYS.length,
    `Ca ②/M-F · elevated thấy đủ ${PERM_KEYS.length} permKeys (isElevated capability), got ${out.permKeys.length}`,
  );
}

// ── Ca ③ · caller không có permKey X · X VẮNG MẶT (D62 · không cờ locked) ─
{
  // caller có 'commission', KHÔNG có 'fund'
  const out = redact({
    caller: { role: 'LEADER', isElevated: false, granted: ['commission'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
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
    caller: { role: 'FOUNDER', isElevated: false, granted: ['commission', 'totalPay', 'fund'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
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
{
  const out = redact({
    caller: { role: 'LEADER', isElevated: false, granted: ['commission'] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
  });
  // Bob + Charlie đều LEADER — cả 2 phải ẨN (D181)
  assert(
    out.members.every((m) => m.userId !== 2),
    'Ca ⑤ 🟥 · LEADER KHÔNG thấy dòng LEADER khác (Bob) — D181',
  );
  assert(
    out.members.every((m) => m.userId !== 3),
    'Ca ⑤ 🟥 · LEADER KHÔNG thấy dòng LEADER khác (Charlie) — D181',
  );
  // STAFF (Dave · bậc thấp hơn caller) VẪN hiện
  assert(
    out.members.some((m) => m.userId === 4),
    'Ca ⑤ · LEADER thấy STAFF (Dave) — bậc THẤP HƠN caller GIỮ',
  );
  // FOUNDER (Alice · bậc cao hơn) vẫn ẨN (D75 nguyên gốc)
  assert(
    out.members.every((m) => m.userId !== 1),
    'Ca ⑤ · LEADER KHÔNG thấy FOUNDER (Alice) — D75',
  );
  assert(
    out.members.length === 1,
    `Ca ⑤ 🟥 · caller LEADER chỉ thấy 1 dòng (STAFF Dave), got ${out.members.length}`,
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
    caller: { role: 'FOUNDER', isElevated: false, granted: ['commission', 'FAKE_KEY_XYZ'] },
    members: rogueMembers,
    permKeys: PERM_KEYS,  // registry — CHỈ có 'commission', KHÔNG có 'FAKE_KEY_XYZ'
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
      caller: { role: 'LEADER', isElevated: false, granted: [] },
      members: [],
      permKeys: PERM_KEYS,
    });
  } catch (e) {
    threw = true;
  }
  assert(!threw, 'Ca ⑦ · input rỗng · KHÔNG throw');
  assert(out !== undefined && out.members.length === 0, 'Ca ⑦ · members rỗng');
  assert(
    out !== undefined && out.permKeys.length === 0,
    `Ca ⑦/M-K · caller.granted rỗng ⇒ permKeys rỗng, got ${out?.permKeys.length}`,
  );

  // M-K phụ: members đầy đủ + caller.granted rỗng ⇒ vẫn permKeys rỗng
  const out2 = redact({
    caller: { role: 'LEADER', isElevated: false, granted: [] },
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
  });
  assert(
    out2.permKeys.length === 0,
    'M-K · caller 0 quyền dù có member ⇒ permKeys rỗng (D62)',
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
    caller: { role: 'LEADER', isElevated: false, granted: ['commission'] },
    members: rogueRoleMembers,
    permKeys: PERM_KEYS,
  });
  assert(
    out.members.every((m) => m.userId === 102),
    `M-D · bậc lạ (ADMIN/MANAGER) LOẠI, chỉ STAFF (userId=102) còn, got ${JSON.stringify(out.members.map((m) => m.userId))}`,
  );
}

// ── M-H 🟥 · Hàng Permission grantedBy=null ⇒ source='default' (V6 · D184) ─
// §HF-GRANT-MODEL · V6 · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH theo D184:
//   Cũ (β2a): "role có default nhưng chưa grant" ⇒ source='default' (redact
//     tra roleDefaults[role]).
//   Mới (§HF-GRANT-MODEL · V1+V6): default-by-role chỉ là BẢNG SEED — được 4
//     điểm gắn seed ghi hàng Permission với `grantedBy=null` LÚC tạo/đổi vai.
//     redact suy `source` từ `grantedBy` của hàng Permission:
//     `null` ⇒ 'default' (seed theo vai) · có giá trị ⇒ 'grant' (cấp tay).
//   Không phải nới test — chuyển shape đúng theo cách data hoạt động sau
//   §HF-GRANT-MODEL. `defaults.ts` không đổi (nay là bảng seed) · V4 điểm 1-4
//   ghi Permission(grantedBy=null) mỗi lần tạo membership / đổi vai · lỗ D75
//   được đóng (Mastermind bỏ tick FOUNDER ⇒ xoá hàng ⇒ quyền mất).
// 🟥 D458 (Block 2b · Option A STRICT): không còn caller nào thấy dòng FOUNDER
// (no tier above FOUNDER). Test source-derivation trên member VISIBLE (LEADER
// mang hàng seed null), caller = elevated FOUNDER (thấy LEADER/STAFF).
{
  const localMembers = [
    { userId: 20, name: 'Leo', email: 'leo@x', role: 'LEADER', grants: [
      { permKey: 'commission', grantedBy: null },  // seed theo vai (null ⇒ 'default')
    ]},
    { userId: 21, name: 'Cara', email: 'cara@x', role: 'LEADER', grants: [] },  // 0 grant ⇒ VẮNG MẶT
  ];
  const out = redact({
    caller: { role: 'FOUNDER', isElevated: true, granted: [] },  // elevated Founder thấy LEADER (vai thật)
    members: localMembers,
    permKeys: PERM_KEYS,
  });
  const leo = out.members.find((m) => m.userId === 20);
  assert(
    !!leo && leo.cells.commission && leo.cells.commission.source === 'default',
    `M-H 🟥 · Leo(LEADER).cells.commission source='default' — SUY từ grantedBy=null (V6 · D184 · seed), got ${JSON.stringify(leo?.cells.commission)}`,
  );
  assert(
    !!leo && leo.cells.commission && leo.cells.commission.grantedBy === null,
    `M-H · Leo.cells.commission.grantedBy=null (seed · V4 điểm 1-4)`,
  );
  const cara = out.members.find((m) => m.userId === 21);
  assert(
    !!cara && !cara.cells.commission,
    `M-H 🟥 · Cara (LEADER, 0 grant row) cells.commission VẮNG MẶT — vắng hàng = TỪ CHỐI (§2.3 · V1 · D184)`,
  );
}

// ── M-I 🟥 · Hàng Permission grantedBy!=null ⇒ source='grant' + grantedBy (V6 · D44) ─
// §HF-GRANT-MODEL · V6 · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH theo D184:
//   Cũ (β2a): "explicit grant thắng default"
//   Mới (V6): source từ grantedBy: có giá trị ⇒ 'grant' (cấp tay · D44 label).
{
  const out = redact({
    caller: { role: 'FOUNDER', isElevated: true, granted: [] },  // elevated Founder thấy LEADER/STAFF (vai thật)
    members: MEMBERS_FULL,
    permKeys: PERM_KEYS,
  });
  // Dave (STAFF) có `commission` với grantedBy=99 (cấp tay)
  const dave = out.members.find((m) => m.userId === 4);
  assert(
    !!dave && dave.cells.commission && dave.cells.commission.source === 'grant' && dave.cells.commission.grantedBy === 99,
    `M-I 🟥 · Dave.cells.commission source='grant' grantedBy=99 — SUY từ grantedBy khác null (V6 · D44 · cấp tay), got ${JSON.stringify(dave?.cells.commission)}`,
  );
  // Bob (LEADER) có `fund` với grantedBy=99
  const bob = out.members.find((m) => m.userId === 2);
  assert(
    !!bob && bob.cells.fund && bob.cells.fund.source === 'grant' && bob.cells.fund.grantedBy === 99,
    `M-I · Bob.cells.fund source='grant' grantedBy=99, got ${JSON.stringify(bob?.cells.fund)}`,
  );
}

console.log(`\n▶ kt/K6-β2a · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
