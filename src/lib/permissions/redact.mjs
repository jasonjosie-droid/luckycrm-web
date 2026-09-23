// K6-β2a · V1 · REDACT · Hàm thuần cắt ma trận PC v2 tại nguồn (D62·D75·D44·D175).
// §HF-GRANT-MODEL · V6 (D183·D184 · 22/08): bỏ tham số `roleDefaults`. Sau khi
// `computeEffectivePermissions` không còn merge với `ROLE_DEFAULT_GRANTS`
// (V1 · server.ts) và 4 điểm gắn seed ghi hàng `Permission` (`grantedBy=null`
// cho seed · V4), nguồn CELLS chỉ đến từ hàng `Permission`. Source suy từ
// `grantedBy`: `null` ⇒ `'default'` (seed theo vai) · có giá trị ⇒ `'grant'`
// (cấp tay · D44 label).
//
// Bối cảnh (D175 · GIỮ NGUYÊN): GET /api/permissions ở K6-β1 trả TOÀN BỘ
// `members[]` kèm `grants[]` và `role` từng người cho mọi caller LEADER+.
// D62 (ẩn ô ngoài thẩm quyền) và D75 (Founder rows KHÔNG TỒN TẠI với Founder
// thường) là mệnh đề SERVER — ẩn UI/CSS ở β2b vô nghĩa (DevTools thấy đủ).
// Cắt tại nguồn: đẩy phần QUYẾT ĐỊNH ra hàm THUẦN này, GET chỉ *lấy → gọi
// hàm → trả*.
//
// Lối thoát trần D174 (chuỗi 3 vòng FIX β1): logic quyết định lẫn trong hàm
// chạm Prisma ⇒ chỉ khoá được bằng regex (trần). Hàm thuần ⇒ test HÀNH VI
// thật (`tests/kt-k6b2a-redact.test.mjs` import thẳng file này).
//
// RÀNG BUỘC (luật 8d · 8e):
//   - `.mjs` + `.d.mts` sidecar ⇒ CẤM có `redact.ts` cùng thư mục.
//   - CẤM import prisma/auth/next/db · client-safe tuyệt đối.
//   - Bậc vai đi qua `canDelegateToRole` từ `delegation.mjs` (D181 · một luật
//     một chỗ · CẤM điều kiện thứ hai song song · D169). `delegation.mjs`
//     cũng client-safe.
//
// 3 LUẬT QUYẾT ĐỊNH (D175(b) — không rải `if` khắp thân):
//   Lọc DÒNG (D75 + D181) · Lọc Ô (D62) · Cấp được (D44)
// Chi tiết trong `redact.d.mts` JSDoc và inline dưới.

import { canDelegateToRole } from './delegation.mjs';

/**
 * @param {import('./redact.d.mts').RedactInput} input
 * @returns {import('./redact.d.mts').RedactOutput}
 */
export function redact(input) {
  const { caller, members, permKeys } = input;
  const registrySet = new Set(permKeys);
  const grantedSet = new Set(caller.granted);

  // ── LỌC Ô (D62) — cột nào caller thấy được ──────────────────────────
  // SYSTEM thấy tất; thường: chỉ permKey caller đã có (∈ granted). Khoá không
  // thuộc registry bị loại (whitelist). Kết quả = danh sách cột hiện ở output.
  // KHÔNG lộ khoá caller không có (ẨN, không khoá + tooltip · D62 nguyên văn).
  const visibleKeys = permKeys.filter(
    (k) => registrySet.has(k) && (caller.isElevated || grantedSet.has(k)),
  );

  // ── LỌC DÒNG (D75) + dựng cells ──────────────────────────────────
  const outMembers = [];
  for (const m of members) {
    // D75 + D181: caller CHỈ thấy dòng bậc THẤP HƠN HẲN mình — LEADER không
    // còn thấy dòng LEADER khác (D181 đảo nghĩa ca ⑤ β2a: LEADER-thấy-LEADER
    // vô nghĩa sau §HF-DELEG-LADDER vì mọi ô của dòng đó là ô-không-cấp-được,
    // mà D62 chốt ẨN chứ không khoá). Bậc lạ ⇒ bỏ (fail-safe · `canDelegateToRole`
    // trả false — khuôn `hasAtLeastRank` V1b). Dùng CHÍNH hàm V1 của
    // §HF-DELEG-LADDER cho phần RANK — CẤM điều kiện thứ hai song song (D169).
    // 🟥 D458 (Block 2b · Option A STRICT): lọc DÒNG theo VAI THẬT
    // (canDelegateToRole · caller.role) — elevated KHÔNG override rank (không có
    // tier trên FOUNDER). Founder thấy LEADER/STAFF, KHÔNG thấy Founder khác
    // (D75). Elevated vẫn thấy toàn Ô (L47 · all-permissions capability).
    if (!canDelegateToRole(caller.role, m.role)) continue;

    // Cấp được (D44) là IMPLICIT ở đây: nếu k ∈ visibleKeys thì caller cấp
    // được (vì visible ⇔ caller có). β2b UI vẽ dựa vào entry tồn tại của
    // cells[k]: có ⇒ tick, không có ⇒ ô trống chờ cấp.
    /** @type {Record<string, import('./redact.d.mts').CellState>} */
    const cells = {};

    // Explicit grants — filter khoá ngoài registry (grants ⑥ sàn: khoá lạ bị loại).
    // Map permKey → grantedBy để tra nhanh (member có thể có N grants).
    const grantByKey = new Map();
    for (const g of m.grants) {
      if (registrySet.has(g.permKey)) {
        grantByKey.set(g.permKey, g.grantedBy ?? null);
      }
    }

    // §HF-GRANT-MODEL · V6 · source suy từ grantedBy của hàng Permission:
    //   grantedBy === null  ⇒ 'default' (seed theo vai · V4 điểm 1-4)
    //   grantedBy có giá trị ⇒ 'grant'   (cấp tay · D44 label ai cấp)
    // Không còn `defaultsSet` — bỏ tham số `roleDefaults`. Nay chỉ 1 nguồn
    // sự thật cho ma trận = hàng `Permission`. Nếu member không có hàng
    // Permission cho k ⇒ cells[k] VẮNG MẶT (ô trống ở UI, chờ cấp).
    for (const k of visibleKeys) {
      if (grantByKey.has(k)) {
        const gb = grantByKey.get(k);
        cells[k] = {
          source: gb === null ? 'default' : 'grant',
          grantedBy: gb,
        };
      }
      // else: member chưa có hàng Permission cho k ⇒ cells[k] VẮNG MẶT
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
