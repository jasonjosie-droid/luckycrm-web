// §HF-GRANT-MODEL · V2 · BẢNG SEED THEO VAI — dữ liệu, không logic (D183·D184).
//
// Bối cảnh cách MẠNG (D183·D184 · Jason chốt 22/08):
//   Trước khối này: `ROLE_DEFAULT_GRANTS` là SÀN CỨNG RUNTIME —
//   `computeEffectivePermissions = ROLE_DEFAULT_GRANTS[vai] ∪ Permission-rows`
//   (phép hợp). Hệ quả đo được: FOUNDER_DEFAULTS = 21 ⇒ Mastermind "bỏ tick"
//   trong PC v2 KHÔNG có tác dụng (mâu thuẫn D75 nguyên văn *"tick/bỏ tick"*).
//
//   Sau §HF-GRANT-MODEL: file này thành **BẢNG SEED** — được `seed.mjs` +
//   4 điểm gắn seed đọc lúc TẠO membership / ĐỔI vai. Quyền hiệu dụng =
//   CHỈ hàng `Permission`. `computeEffectivePermissions` KHÔNG còn merge
//   với bảng này (V1 · server.ts).
//
// D184 hai trục rời (viết ra để mọi khối sau khỏi trộn):
//   QUYỀN (registry · ai được xem LOẠI số liệu nào) ⊥
//   PHẠM VI (access.ts · xem được HÀNG nào)
//   Cấp `totalAds` cho STAFF **KHÔNG** mở CID người khác — `roleBasedFilter`
//   ở `access.ts` lọc CID độc lập với quyền.
//
// D67: "FOUNDER trở lên LUÔN THẤY 6 công cụ" — nay diễn đạt như SEED (Founder
// mới TẠO ra sẵn 7 khoá tools; Mastermind bỏ tick sau đó thu được thật).
// D169 vế 3: giữ scope β1 — β2 UI đọc bảng này để pre-fill ma trận.

import type { PermissionKey } from './registry';
import type { Role } from '../auth';

// D184 · Jason chốt STAFF SEED = 5 ô cụ thể (điểm 3 của D183: "STAFF có bộ tối
// thiểu"). Danh sách rút TỪ L11 câu 15 (*"nhân viên thấy Total Bonus của CID
// mình qua Token-LPP"*) và bằng chứng `roleBasedFilter` ở `access.ts`:
// - `perCid` · `totalBonus` · `totalAds` · `totalPay`: 4 metric per-person
//   (CID `ownerUserId = session.sub` HOẶC `assignedEmployeeId = empId` khi
//   không `canViewTeam`) ⇒ STAFF thấy CID CỦA CHÍNH MÌNH, không lộ nhóm.
// - `create_offer`: STAFF nhập được affiliate offer (domain trùng ⇒ gán vào
//   Mã dự án đã tồn tại · projectCode unique K7e).
//
// 🟥 CẤM seed `commission_entry` (D184 điểm 2): `CommissionEntry` không gắn
//   người (chỉ `affiliateOfferId` + `matchedCid`); `/commission` chưa áp
//   `visibleAccountsFilter`. Seed nó bây giờ ⇒ STAFF thấy hoa hồng cả nhóm.
//   Chờ chuỗi `§DATA-*` — mô hình dữ liệu + phạm vi hiển thị riêng.
// 🟥 CẤM seed `edit_offer` (D184 điểm 3): offer là DANH MỤC DỰ ÁN CHUNG (K7e
//   projectCode unique). Rủi ro là CHẤT LƯỢNG dữ liệu chung — để Leader tick
//   thêm cho từng người khi cần, không seed sẵn cho mọi STAFF.
const STAFF_DEFAULTS: readonly PermissionKey[] = [
  'perCid',
  'totalBonus',
  'totalAds',
  'totalPay',
  'create_offer',
] as const;

// LEADER seed = xem sổ trong-nhóm (metrics phần lớn) + tools_menu + các hành
// vi vận hành thường xuyên (create/edit offer, assign CID). CẤM: fund (D40 ·
// FOUNDER+), payroll (D30b · nhạy cảm), blacklist (destructive),
// commission_entry (D36 tỷ giá tay · FOUNDER+), export_sheet (rò dữ liệu ra
// ngoài), Tools 6 (D67 default FOUNDER+).
const LEADER_DEFAULTS: readonly PermissionKey[] = [
  // Metrics — LEADER xem sổ vận hành (không fund, không payroll)
  'commission',
  'totalPay',
  'totalAds',
  'totalBonus',
  'expense',
  'perCid',
  // Features — LEADER thao tác offer + assign CID trong nhóm
  'create_offer',
  'edit_offer',
  'assign_cid',
  // Tools — LEADER thấy menu Tools; công cụ cụ thể do FeatureGrant cấp riêng
  'tools_menu',
] as const;

// FOUNDER seed = toàn bộ 23 quyền (D67 · D45 · D71 · D297 activity_log · D394 enrich-key-approve). Liệt kê tường minh, KHÔNG
// import PERMISSIONS_ALL spread — vì:
//   (a) spread ẩn ý định (đọc file này không biết FOUNDER thật sự có quyền gì
//       mà không phải mở registry);
//   (b) khi cần rút default (VD tách blacklist ra ngoài) ⇒ dễ chỉnh khi
//       tường minh, spread thì phải viết lại.
// Trade-off: thêm 1 dòng ở PERMISSIONS_METRICS/TOOLS/FEATURES ⇒ phải nhớ
// thêm vào đây nếu muốn FOUNDER seed sẵn. Ràng buộc bằng V5 sàn test
// (K6-β1 · V3-P3c-full assert count === 23 sau K-TRAFFIC-V2-β bump).
const FOUNDER_DEFAULTS: readonly PermissionKey[] = [
  // Metrics — 8/8
  'commission',
  'totalPay',
  'totalAds',
  'totalBonus',
  'expense',
  'fund',
  'payroll',
  'perCid',
  // Tools — 7/7 (D67 + D71 tools_menu)
  'tools_menu',
  'campaigns.bulk-generator',
  'metaspy.ads-scanner',
  'metaspy.traffic-analysis',
  'metaspy.affiliate-programs',
  'metaspy.spy-hub',
  'settings.discovery-schedule',
  // Features — 8/8 (K3c-ACT-UI D297·D301 · activity_log seed FOUNDER; LEADER
  // via tick; STAFF không có · D307 no staff notice.
  // K-TRAFFIC-V2-β D394 · enrich-key-approve seed FOUNDER; LEADER phải tick.)
  'create_offer',
  'edit_offer',
  'blacklist_offer',
  'assign_cid',
  'commission_entry',
  'export_sheet',
  'activity_log',
  'enrich-key-approve',
] as const;

export const ROLE_DEFAULT_GRANTS: Record<Role, readonly PermissionKey[]> = {
  STAFF: STAFF_DEFAULTS,
  LEADER: LEADER_DEFAULTS,
  FOUNDER: FOUNDER_DEFAULTS,
};
