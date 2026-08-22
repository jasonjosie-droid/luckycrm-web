// K6-β2a · V1 · REDACT · Hàm thuần cắt ma trận PC v2 tại nguồn (D62·D75·D44·D175).
//
// Bối cảnh (D175): GET /api/permissions ở K6-β1 trả TOÀN BỘ `members[]` kèm
// `grants[]` và `role` từng người cho mọi caller LEADER+. D62 (ẩn ô ngoài
// thẩm quyền) và D75 (Founder rows KHÔNG TỒN TẠI với Founder thường) là
// mệnh đề SERVER — ẩn UI/CSS ở β2b vô nghĩa (DevTools thấy đủ). Cắt tại
// nguồn: đẩy phần QUYẾT ĐỊNH ra hàm THUẦN này, GET chỉ *lấy → gọi hàm → trả*.
//
// Lối thoát trần D174 (chuỗi 3 vòng FIX β1): logic quyết định lẫn trong hàm
// chạm Prisma ⇒ chỉ khoá được bằng regex (trần). Hàm thuần ⇒ test HÀNH VI
// thật (`tests/kt-k6b2a-redact.test.mjs` import thẳng file này).
//
// RÀNG BUỘC (luật 8d · 8e):
//   - `.mjs` + `.d.mts` sidecar ⇒ CẤM có `redact.ts` cùng thư mục.
//   - CẤM import prisma/auth/next/db · client-safe tuyệt đối (test hành vi
//     phụ thuộc điều này · repo có ≥5 tiền lệ: pick-prev/key-resolver-policy/
//     commission-usd-context-math/settled-payments/sheet-total-formula).
//   - Bậc vai đi qua `canDelegateToRole` từ `delegation.mjs` (D181 · một luật
//     một chỗ · CẤM điều kiện thứ hai song song · D169). `delegation.mjs`
//     cũng client-safe, chỉ dùng `ROLE_RANK` của `role-rank.mjs` (K11).
//     CẤM tự chế thang vai.
//
// 3 LUẬT QUYẾT ĐỊNH KHAI THÀNH DỮ LIỆU (D175(b) — không rải `if` khắp thân):
//   Lọc DÒNG (D75 + D181) · Lọc Ô (D62) · Cấp được (D44)
// Chi tiết trong `redact.d.mts` JSDoc và inline dưới.

import { canDelegateToRole } from './delegation.mjs';

/**
 * @param {import('./redact.d.mts').RedactInput} input
 * @returns {import('./redact.d.mts').RedactOutput}
 */
export function redact(input) {
  const { caller, members, permKeys, roleDefaults } = input;
  const registrySet = new Set(permKeys);
  const grantedSet = new Set(caller.granted);

  // ── LỌC Ô (D62) — cột nào caller thấy được ──────────────────────────
  // SYSTEM thấy tất; thường: chỉ permKey caller đã có (∈ granted). Khoá không
  // thuộc registry bị loại (whitelist). Kết quả = danh sách cột hiện ở output.
  // KHÔNG lộ khoá caller không có (ẨN, không khoá + tooltip · D62 nguyên văn).
  const visibleKeys = permKeys.filter(
    (k) => registrySet.has(k) && (caller.isSystem || grantedSet.has(k)),
  );
  const visibleSet = new Set(visibleKeys);

  // ── LỌC DÒNG (D75) + dựng cells ──────────────────────────────────
  const outMembers = [];
  for (const m of members) {
    // D75 + D181: caller CHỈ thấy dòng bậc THẤP HƠN HẲN mình — LEADER không
    // còn thấy dòng LEADER khác (D181 đảo nghĩa ca ⑤ β2a: LEADER-thấy-LEADER
    // vô nghĩa sau §HF-DELEG-LADDER vì mọi ô của dòng đó là ô-không-cấp-được,
    // mà D62 chốt ẨN chứ không khoá). SYSTEM đi qua chính hàm (`ROLE_RANK
    // .SYSTEM=9` > mọi bậc ⇒ D75 giữ nguyên). Bậc lạ ⇒ bỏ (fail-safe ·
    // `canDelegateToRole` trả false — khuôn `hasAtLeastRank` V1b). Dùng
    // CHÍNH hàm V1 của §HF-DELEG-LADDER — CẤM điều kiện thứ hai song song
    // (D169 · một nguồn sự thật).
    if (!canDelegateToRole(caller.isSystem ? 'SYSTEM' : caller.role, m.role)) continue;

    // Cấp được (D44) là IMPLICIT ở đây: nếu k ∈ visibleKeys thì caller cấp
    // được (vì visible ⇔ caller có). β2b UI vẽ dựa vào entry tồn tại của
    // cells[k]: có ⇒ tick, không có ⇒ ô trống chờ cấp.
    /** @type {Record<string, import('./redact.d.mts').CellState>} */
    const cells = {};

    // Tra "member có đã có k chưa" = grant explicit HOẶC default-by-role.
    // roleDefaults chỉ lấy khi m.role là MemberRole hợp lệ (STAFF/LEADER/FOUNDER).
    // Bậc lạ đã bị Lọc DÒNG chặn ở trên; nếu vẫn xuống đây (SYSTEM caller thấy
    // tất) và m.role không hợp lệ ⇒ defaults rỗng (fail-safe không vỡ).
    const defaults =
      (roleDefaults && Object.prototype.hasOwnProperty.call(roleDefaults, m.role)
        ? roleDefaults[m.role]
        : []) || [];
    const defaultsSet = new Set(defaults);

    // Explicit grants — filter khoá ngoài registry (grants ⑥ sàn: khoá lạ bị loại).
    // Map permKey → grantedBy để tra nhanh (member có thể có N grants).
    const grantByKey = new Map();
    for (const g of m.grants) {
      if (registrySet.has(g.permKey)) {
        grantByKey.set(g.permKey, g.grantedBy ?? null);
      }
    }

    for (const k of visibleKeys) {
      const hasGrant = grantByKey.has(k);
      const hasDefault = defaultsSet.has(k);
      if (hasGrant) {
        cells[k] = { source: 'grant', grantedBy: grantByKey.get(k) ?? null };
      } else if (hasDefault) {
        cells[k] = { source: 'default', grantedBy: null };
      }
      // else: member chưa có k ⇒ cells[k] VẮNG MẶT (ô trống ở UI, chưa tick)
    }

    outMembers.push({
      userId: m.userId,
      name: m.name,
      email: m.email,
      role: m.role,
      cells,
    });
  }

  return { permKeys: visibleKeys, members: outMembers };
}
