// K6-β1 · V3 · DEFAULT GRANTS THEO VAI — DỮ LIỆU, không logic (D44 · D67 · D71)
//
// D44: "có nhóm quyền mặc định theo role". Bảng dữ liệu client-safe (chỉ tập
// khoá — 0 import Prisma/auth/db). Cửa server V2 merge default + hàng
// `Permission` bảng vào một tập hiệu dụng — CẤM rải logic ra call-site.
//
// Dễ Mở Rộng (D163 vé 3 · D169 vế 3): thêm/bớt quyền mặc định = SỬA 1 DÒNG DỮ
// LIỆU, 0 dòng logic. Nếu K6-β2 UI cần đổi default cho một vai ⇒ chỉnh mảng
// dưới, cửa server không phải sửa.
//
// 🟥 SYSTEM = BYPASS (§2.3 luật ÂM · RBAC R-D3 auth.ts:44), KHÔNG phải hàng
// dữ liệu. Liệt kê 21 khoá cho SYSTEM = tạo BẢN SAO của registry (LUẬT MẸ
// bản 2 luôn drift). Cửa server (hasPermission/hasPermissionForWorkspace) tự
// return true khi session.isSystem.
//
// D67 nguyên văn: "FOUNDER trở lên LUÔN THẤY 6 công cụ (không cần ai cấp).
// LEADER/STAFF chỉ thấy khi được tick." ⇒ FOUNDER default = full 21 quyền.
// Ranh giới: default per-user KHÁC FeatureGrant per-workspace (D71 hai lớp).
// Nếu workspace chưa được cấp CÔNG CỤ X qua FeatureGrant, KHÔNG AI thấy X
// (D73), kể cả FOUNDER — lớp Feature thắng lớp Permission. Cửa `require*` UI
// đã kiểm cả hai (K6-α + features.ts). Ở tầng dữ liệu Permission chỉ nói
// "user có được cấp quyền này không", KHÔNG nói "workspace có tính năng này
// không" — hai câu hỏi khác nhau, cùng luật ÂM.
//
// D169 vế 3 (K6-α landmine ③): K6-β1 CHỈ dựng data này + hàm hasPermission.
// Rewire 3 helper canWrite/Read/Custody đọc Permission bảng KHÔNG thuộc β1
// (D170: β3 cleanup). Giữ scope.

import type { PermissionKey } from './registry';

// Role là type union hẹp 3 bậc STAFF | LEADER | FOUNDER (K11 · D93·D95 ·
// role-rank.mjs). SYSTEM là TRẠNG THÁI, không lưu ở Membership.role — nên
// không có key SYSTEM ở đây. Import type từ auth.ts an toàn client-safe (Role
// là type erased at runtime, không kéo Prisma/cookies vào bundle).
import type { Role } from '../auth';

// STAFF default = ∅. STAFF là bậc thấp nhất, quyền bổ sung phải được cấp
// tường minh qua PC v2 (D44 delegation).
const STAFF_DEFAULTS: readonly PermissionKey[] = [] as const;

// LEADER default = xem sổ trong-nhóm (metrics phần lớn) + tools_menu + các
// hành vi vận hành thường xuyên (create/edit offer, assign CID). CẤM: fund
// (D40 · FOUNDER+), payroll (D30b · nhạy cảm), blacklist (destructive),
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

// FOUNDER default = toàn bộ 21 quyền (D67: "FOUNDER trở lên LUÔN THẤY 6
// công cụ"; D45: "Founder xem TOÀN BỘ mục quản trị"; D40/D30b/D36 phần tiền
// nhạy cảm ở tầng FOUNDER). Liệt kê tường minh, KHÔNG import PERMISSIONS_ALL
// spread — vì:
//   (a) spread từ PERMISSIONS_ALL ẩn ý định (đọc file này không biết FOUNDER
//       thật sự có quyền gì mà không phải mở registry);
//   (b) khi K6-β2 UI cần rút FOUNDER default (VD tách blacklist ra ngoài
//       default) ⇒ dễ chỉnh khi tường minh, spread thì phải viết lại.
// Trade-off: thêm 1 dòng ở PERMISSIONS_METRICS/TOOLS/FEATURES = phải nhớ
// thêm vào đây nếu muốn FOUNDER default. Ràng buộc bằng V5 sàn test.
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
  // Features — 6/6
  'create_offer',
  'edit_offer',
  'blacklist_offer',
  'assign_cid',
  'commission_entry',
  'export_sheet',
] as const;

export const ROLE_DEFAULT_GRANTS: Record<Role, readonly PermissionKey[]> = {
  STAFF: STAFF_DEFAULTS,
  LEADER: LEADER_DEFAULTS,
  FOUNDER: FOUNDER_DEFAULTS,
};
