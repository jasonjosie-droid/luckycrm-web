// §HF-GRANT-MODEL · V7(a) · TEST HÀNH VI THẬT trên `seed.mjs` (D183·D184·D175b).
//
// Import THẲNG sidecar (khuôn `kt-k6b2a-redact.test.mjs` + 5 tiền lệ hàm
// thuần khác): gọi hàm với dữ liệu dựng inline, KIỂM GIÁ TRỊ trả về. Không
// readFileSync + regex (guard cú pháp) — hàm thuần cần test HÀNH VI (luật 8d).
//
// SÀN 6 ca prompt V7(a) + đột biến-per-mệnh-đề dưới bảng ca (luật 8f · SÀN
// không TRẦN · E23 chống liệt kê đột biến theo tên). `okLog` KHÔNG dùng (E13).
//
// ┌── BẢNG MỆNH ĐỀ V3 (worker tự sinh · SÀN không TRẦN · luật 8f · E23) ──
// │ M-S · STAFF seed = ĐÚNG 5 khoá D184 (perCid·totalBonus·totalAds·totalPay·create_offer)
// │       Đột biến: bớt 1 khoá STAFF_DEFAULTS · thêm 1 khoá lạ · thay 1 khoá
// │ M-L · LEADER seed khớp roleDefaults.LEADER (10 khoá)
// │       Đột biến: bớt 1 khoá · thay tên khoá
// │ M-F · FOUNDER seed khớp roleDefaults.FOUNDER (21 khoá)
// │       Đột biến: bớt 1 khoá · thay tên khoá
// │ M-U · Vai lạ (SYSTEM · 'MANAGER' · '' · null · undefined) ⇒ rỗng (fail-safe V1b)
// │       Đột biến: hàm rơi vào bucket mặc định thay vì rỗng
// │ M-R · Khoá ngoài registry trong defaults ⇒ bị loại (permKeys filter)
// │       Đột biến: bỏ registrySet check
// │ M-X · STAFF seed KHÔNG có `commission_entry` (D184 điểm 2 · kiểm vắng mặt)
// │       Đột biến: thêm `commission_entry` vào STAFF_DEFAULTS ⇒ khai vắng bị đỏ
// │ M-Y · STAFF seed KHÔNG có `edit_offer` (D184 điểm 3 · kiểm vắng mặt)
// │       Đột biến: thêm `edit_offer` vào STAFF_DEFAULTS ⇒ khai vắng bị đỏ
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có — mọi mệnh đề trên đều dựng được
// │ đột biến ĐỎ qua thay đổi input (defaults / permKeys / role).
// └──────────────────────────────────────────────────────────────────────

import { seedPermissionsForRole } from '../src/lib/permissions/seed.mjs';

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/HF-GRANT-MODEL · seedPermissionsForRole hàm thuần — test HÀNH VI thật');

// ── Dữ liệu THẬT của defaults.ts + registry.ts (mirror inline, KHÔNG import
// .ts từ .mjs — luật hạ tầng test khuôn kt-k6b2a-redact). Guard cú pháp
// trong `kt-k6b1-permissions.test.mjs` V3-P3* đã khoá source thật khớp 5/10/21.
const PERM_KEYS = /** @type {const} */ ([
  // metrics
  'commission', 'totalPay', 'totalAds', 'totalBonus',
  'expense', 'fund', 'payroll', 'perCid',
  // tools (7 · D71 + L11)
  'tools_menu',
  'campaigns.bulk-generator',
  'metaspy.ads-scanner', 'metaspy.traffic-analysis',
  'metaspy.affiliate-programs', 'metaspy.spy-hub',
  'settings.discovery-schedule',
  // features
  'create_offer', 'edit_offer', 'blacklist_offer',
  'assign_cid', 'commission_entry', 'export_sheet',
]);

const STAFF_D184 = /** @type {const} */ ([
  'perCid', 'totalBonus', 'totalAds', 'totalPay', 'create_offer',
]);

const LEADER_D184 = /** @type {const} */ ([
  'commission', 'totalPay', 'totalAds', 'totalBonus', 'expense', 'perCid',
  'create_offer', 'edit_offer', 'assign_cid',
  'tools_menu',
]);

const FOUNDER_D184 = /** @type {const} */ ([...PERM_KEYS]); // 21 khoá

const DEFAULTS = /** @type {const} */ ({
  STAFF: STAFF_D184,
  LEADER: LEADER_D184,
  FOUNDER: FOUNDER_D184,
});

// ══ Ca ① · STAFF seed = ĐÚNG 5 khoá D184 (M-S) ═══════════════════════════
{
  const seed = seedPermissionsForRole('STAFF', DEFAULTS, PERM_KEYS);
  assert(
    seed.length === 5,
    `Ca ①/M-S · STAFF seed = 5 ô (D184 · perCid+totalBonus+totalAds+totalPay+create_offer), got ${seed.length}`,
  );
  const seedSet = new Set(seed);
  for (const k of STAFF_D184) {
    assert(
      seedSet.has(k),
      `Ca ①/M-S · STAFF seed CHỨA '${k}' (D184 điểm 3)`,
    );
  }
}

// ══ Ca ② · LEADER + FOUNDER seed khớp defaults.ts (M-L + M-F) ════════════
{
  const seed = seedPermissionsForRole('LEADER', DEFAULTS, PERM_KEYS);
  assert(
    seed.length === LEADER_D184.length,
    `Ca ②/M-L · LEADER seed = ${LEADER_D184.length} ô, got ${seed.length}`,
  );
  const seedSet = new Set(seed);
  for (const k of LEADER_D184) {
    assert(
      seedSet.has(k),
      `Ca ②/M-L · LEADER seed CHỨA '${k}'`,
    );
  }
}
{
  const seed = seedPermissionsForRole('FOUNDER', DEFAULTS, PERM_KEYS);
  assert(
    seed.length === 21,
    `Ca ②/M-F · FOUNDER seed = 21 ô (D67·D45 toàn quyền), got ${seed.length}`,
  );
  const seedSet = new Set(seed);
  for (const k of FOUNDER_D184) {
    assert(
      seedSet.has(k),
      `Ca ②/M-F · FOUNDER seed CHỨA '${k}'`,
    );
  }
}

// ══ Ca ③ · Vai lạ ⇒ RỖNG (M-U · fail-safe · role-rank.mjs V1b hỏng-đóng) ═
{
  const cases = [
    { role: 'SYSTEM', why: 'SYSTEM là trạng thái, KHÔNG phải vai (D183)' },
    { role: 'MANAGER', why: 'Vai lạ ngoài 3 bậc K11' },
    { role: '', why: 'Chuỗi rỗng' },
    { role: 'staff', why: 'Case-sensitive · lowercase lạ' },
    { role: null, why: 'null · fail-safe' },
    { role: undefined, why: 'undefined · fail-safe' },
  ];
  for (const { role, why } of cases) {
    const seed = seedPermissionsForRole(role, DEFAULTS, PERM_KEYS);
    assert(
      seed.length === 0,
      `Ca ③/M-U · vai='${String(role)}' ⇒ RỖNG (${why}), got ${seed.length}`,
    );
  }
}

// ══ Ca ④ · Khoá ngoài registry trong defaults ⇒ bị LOẠI (M-R) ════════════
{
  const dirtyDefaults = {
    STAFF: ['perCid', 'FAKE_KEY_XYZ', 'totalBonus'],
    LEADER: [],
    FOUNDER: [],
  };
  const seed = seedPermissionsForRole('STAFF', dirtyDefaults, PERM_KEYS);
  const seedSet = new Set(seed);
  assert(
    !seedSet.has('FAKE_KEY_XYZ'),
    'Ca ④/M-R · khoá NGOÀI registry bị LOẠI (registry là nguồn duy nhất · K6-α)',
  );
  assert(
    seedSet.has('perCid') && seedSet.has('totalBonus'),
    'Ca ④/M-R · khoá HỢP LỆ vẫn xuất hiện',
  );
  assert(
    seed.length === 2,
    `Ca ④/M-R · dirty defaults 3 khoá (1 lạ) ⇒ seed 2 khoá hợp lệ, got ${seed.length}`,
  );
}

// ══ Ca ⑤ 🟥 · STAFF seed KHÔNG có `commission_entry` (M-X · D184 điểm 2) ══
// D184 điểm 2: `CommissionEntry` không gắn người; `/commission` chưa áp
// `visibleAccountsFilter`. Seed `commission_entry` cho STAFF bây giờ = Staff
// nhập được hoa hồng nhưng hoa hồng CHƯA per-person ⇒ ai có ô commission
// thấy toàn dòng nhóm. Chờ chuỗi `§DATA-*`. Kiểm VẮNG MẶT (không kiểm có).
{
  const seed = seedPermissionsForRole('STAFF', DEFAULTS, PERM_KEYS);
  const seedSet = new Set(seed);
  assert(
    !seedSet.has('commission_entry'),
    'Ca ⑤/M-X 🟥 · STAFF seed KHÔNG có `commission_entry` (D184 điểm 2 · hoa hồng chưa per-person · chờ §DATA-*)',
  );
  // Đột biến: thêm `commission_entry` vào STAFF_DEFAULTS ⇒ ca này ĐỎ (khai vắng bị vỡ).
}

// ══ Ca ⑥ 🟥 · STAFF seed KHÔNG có `edit_offer` (M-Y · D184 điểm 3) ══════
// D184: offer là DANH MỤC DỰ ÁN CHUNG (K7e projectCode unique). Rủi ro là
// chất lượng dữ liệu chung — để Leader tick thêm cho từng người khi cần, KHÔNG
// seed sẵn cho mọi STAFF. Kiểm VẮNG MẶT.
{
  const seed = seedPermissionsForRole('STAFF', DEFAULTS, PERM_KEYS);
  const seedSet = new Set(seed);
  assert(
    !seedSet.has('edit_offer'),
    'Ca ⑥/M-Y 🟥 · STAFF seed KHÔNG có `edit_offer` (D184 điểm 3 · Leader tick thêm khi cần)',
  );
  // Đột biến: thêm `edit_offer` vào STAFF_DEFAULTS ⇒ ca này ĐỎ.
}

console.log(`\n▶ kt/HF-GRANT-MODEL · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
