// K7a-v2 · V4 · CƯỠNG CHẾ TOÀN VẸN Ở CỬA GHI (D99 vế 1 · D100c).
//
// K5a · D125a (2026-08-17) — MASTER PHÁN QUYẾT LỆCH V3b (worker ACK-1 bắt đúng):
// mở rộng để `decideRenameValue` cascade byValue cho `EXPENSE_CATEGORY` (dòng
// `Expense.category` cũ cập nhật theo tên mới trong CÙNG $transaction). Ba
// ràng buộc không thương lượng — xem `REFERENCED_BY` phía dưới:
//   ① `EXPENSE_CATEGORY` được đăng ký (bịt lỗ R8 đang mở: refCount=0 giả).
//   ② `renameCascade: 'byValue'` là OPT-IN TỪNG ENTRY — `ACCOUNT_TYPE` GIỮ
//      hành vi TỪ CHỐI (accountType là khoá gộp giá vốn `rateOfMonth`, đổi tên
//      là âm thầm gộp lại tỷ giá cả tháng; danh mục chi chỉ là NHÃN).
//   ③ Cascade PHẢI đúng phạm vi workspace (RULE-2) — bất biến này thi hành ở
//      route PATCH (tx.expense.updateMany với filter `workspaceId` khớp cha).
//
// Hàm THUẦN (không I/O · không Prisma) — 3 cửa POST/PATCH/DELETE cùng gọi.
// Cấm ba nhánh `if` rải rác (RULE-3). Cấm khai lại luật ở route.
//
// Luật 8e: file này là `.mjs` + `.d.mts` sidecar; CẤM đặt `catalog-rules.ts` cùng thư mục.
// Luật 8d: hành vi được test trên chính file này, không mirror inline.
//
// Đặt ở `src/lib/taxonomy/` (thư mục mới). Route API import; test hành vi import cùng nguồn.

// ── SỔ DỮ LIỆU ────────────────────────────────────────────────────────────────
// Mở rộng bằng cách THÊM DÒNG, không sửa logic.

/** kind → tên kind cha (khi kind là 2 bậc). K5/K7b/K9b thêm dòng nếu có kind cha mới. */
export const PARENT_KIND = Object.freeze({
  NICHE_MINOR: 'NICHE_MAJOR',
  CRITERIA:    'NICHE_MAJOR',
});

/**
 * kind → danh sách nơi dữ liệu ngoài Taxonomy tham chiếu tới value.
 * K5/K7b/K9b THÊM DÒNG khi wire cột của mình.
 *
 * Trường:
 * - model: tên model Prisma (camelCase)
 * - column: tên cột trong model
 * - byValue: true  → cột lưu chuỗi value (VD `CampaignTopup.accountType = "Ngưỡng"`)
 *            false → cột lưu FK id tới Taxonomy.id (VD `Membership.jobTitleId = 42`)
 * - renameCascade?: 'byValue' → cho đổi tên · cascade `tx.<model>.updateMany`
 *                   để cột value trên dòng cũ chuyển sang tên mới, KHÔNG mồ côi.
 *                   OPT-IN TỪNG ENTRY — vắng mặt hoặc `'reject'` ⇒ TỪ CHỐI
 *                   khi refCount>0 (hành vi mặc định, khuôn ACCOUNT_TYPE giữ nguyên).
 *                   Chỉ áp cho `byValue:true` (byValue:false đã không có bài
 *                   toán cascade — value đổi, FK id không đổi).
 */
export const REFERENCED_BY = Object.freeze({
  ACCOUNT_TYPE: Object.freeze([Object.freeze({
    model: 'campaignTopup',
    column: 'accountType',
    byValue: true,
    // 🟥 GIỮ hành vi TỪ CHỐI — không mở cascade. accountType là khoá gộp của
    // giá vốn (`rateOfMonth` khoá theo THÁNG × LOẠI TK × ĐƠN VỊ × WS); đổi
    // tên nó là âm thầm GỘP LẠI tỷ giá của cả tháng. Đây là chính sách khác
    // với EXPENSE_CATEGORY — có lý do, không phải quên (K5a · D125a note ②).
    renameCascade: 'reject',
  })]),
  JOB_TITLE:    Object.freeze([Object.freeze({ model: 'membership',    column: 'jobTitleId',  byValue: false })]),
  // K7b (2026-08-17 · V3 · D52) — tiêu chí động qua bảng nối AffiliateOfferCriterion.
  // byValue:false vì trỏ Taxonomy bằng ID (cột `taxonomyId`), không phải chuỗi.
  // Xoá 1 tiêu chí đang được offer tick ⇒ decideDelete trả softDelete=true.
  CRITERIA:     Object.freeze([Object.freeze({ model: 'affiliateOfferCriterion', column: 'taxonomyId', byValue: false })]),
  // K5a · D125a · Danh mục chi tham chiếu qua chuỗi ở `Expense.category`.
  // renameCascade:'byValue' — đổi tên OK, dòng cũ cập nhật theo trong CÙNG
  // $transaction (route PATCH). Không đăng ký ⇒ refCount luôn = 0 (R8), đổi
  // tên là mồ côi dòng cũ; đăng ký + reject ⇒ đổi tên bị chặn cứng, không
  // dùng được. Chọn cascade vì danh mục chi CHỈ là NHÃN — không phải khoá
  // gộp phép tính nào (khác ACCOUNT_TYPE).
  EXPENSE_CATEGORY: Object.freeze([Object.freeze({
    model: 'expense',
    column: 'category',
    byValue: true,
    renameCascade: 'byValue',
  })]),
});

// ── HELPERS ───────────────────────────────────────────────────────────────────

/** kind có cha không? Không cha ⇒ trả về null. */
export function parentKindOf(kind) {
  return PARENT_KIND[kind] ?? null;
}

/** Danh sách nơi tham chiếu — [] nếu chưa ai wire. */
export function refConfigOf(kind) {
  return REFERENCED_BY[kind] ?? [];
}

/** Danh sách kind con của một kind cha — [] nếu không phải cha của ai. */
export function childKindsOf(parentKind) {
  const out = [];
  for (const [ck, pk] of Object.entries(PARENT_KIND)) {
    if (pk === parentKind) out.push(ck);
  }
  return out;
}

/**
 * K5a · D125a · Ref byValue cascade config cho một kind — trả entry đầu tiên có
 * `byValue:true` + `renameCascade:'byValue'`, HOẶC null nếu không có.
 * Route PATCH đọc ra để quyết định có `tx.<model>.updateMany` hay không.
 * (Nay chỉ một entry per kind là đủ; nếu về sau có 2+ ref cascade thì route
 *  vòng lặp danh sách — sửa ở đây, không ở route.)
 */
export function byValueCascadeOf(kind) {
  const refs = refConfigOf(kind);
  for (const r of refs) {
    if (r.byValue === true && r.renameCascade === 'byValue') return r;
  }
  return null;
}

// ── QUYẾT ĐỊNH ────────────────────────────────────────────────────────────────
// Kết quả: { ok: true } · { ok: false, reason, hint? } · { ok: true, softDelete: true, ... }
// Route đếm refCount/childCount rồi TRUYỀN số vào — không I/O trong hàm này.

/**
 * TẠO dòng mới.
 * @param {{ kind:string, parentValue:string|null, parentExists:boolean, parentActive:boolean }} args
 */
export function decideCreate({ kind, parentValue, parentExists, parentActive }) {
  const requiredParent = parentKindOf(kind);
  const hasParentValue = parentValue != null && String(parentValue).length > 0;

  if (requiredParent && !hasParentValue) {
    return { ok: false, reason: 'parentValue required', hint: `kind '${kind}' cần cha thuộc '${requiredParent}'` };
  }
  if (!requiredParent && hasParentValue) {
    return { ok: false, reason: 'parentValue not allowed', hint: `kind '${kind}' không có bậc cha` };
  }
  if (requiredParent) {
    if (!parentExists) return { ok: false, reason: 'parent not found', hint: `${requiredParent}='${parentValue}' không tồn tại` };
    if (!parentActive) return { ok: false, reason: 'parent inactive', hint: `${requiredParent}='${parentValue}' đang tắt` };
  }
  return { ok: true };
}

/**
 * ĐỔI TÊN value.
 * @param {{ kind:string, isParent:boolean, refCount:number, childCount:number, changed:boolean }} args
 * @returns { ok:true, cascadeChild?:boolean, cascadeByValue?:boolean, refCount?:number, childCount?:number } | { ok:false, reason, referencedBy?:number }
 *
 * K5a · D125a · Ba nhánh:
 *   1. Có dòng dữ liệu ngoài trỏ BẰNG CHUỖI + kind KHÔNG bật `renameCascade:'byValue'`
 *      ⇒ TỪ CHỐI 409 (hành vi mặc định — ACCOUNT_TYPE).
 *   2. Có dòng dữ liệu ngoài trỏ BẰNG CHUỖI + kind BẬT `renameCascade:'byValue'`
 *      ⇒ CHO PHÉP, kèm cờ `cascadeByValue:true` để route gọi
 *      `tx.<model>.updateMany` trong CÙNG $transaction (EXPENSE_CATEGORY).
 *   3. Là cha, có con ⇒ CHO PHÉP + `cascadeChild:true` (Taxonomy children).
 */
export function decideRenameValue({ kind, isParent, refCount, childCount, changed }) {
  if (!changed) return { ok: true };
  const byValueCascade = byValueCascadeOf(kind) != null;
  // Có dòng dữ liệu ngoài trỏ BẰNG CHUỖI:
  if (refCount > 0) {
    // Không bật cascade ⇒ TỪ CHỐI (mặc định · ACCOUNT_TYPE).
    if (!byValueCascade) {
      return {
        ok: false,
        reason: 'value in use',
        referencedBy: refCount,
        hint: `đang được ${refCount} bản ghi dùng — tạo giá trị mới rồi tắt giá trị này`,
      };
    }
    // Có bật ⇒ CHO PHÉP + cascade byValue (EXPENSE_CATEGORY).
    // (Có thể ĐỒNG THỜI là cha có con — trả cả hai cờ, route lo cả hai.)
    return {
      ok: true,
      cascadeByValue: true,
      refCount,
      ...(isParent && childCount > 0 ? { cascadeChild: true, childCount } : {}),
    };
  }
  // Là cha, có con ⇒ cho phép, kéo con theo (cascade parentValue) trong CÙNG transaction.
  if (isParent && childCount > 0) {
    return { ok: true, cascadeChild: true, childCount };
  }
  return { ok: true };
}

/**
 * XOÁ dòng.
 * @param {{ refCount:number, childCount:number }} args
 * @returns { ok:true, softDelete:boolean, referencedBy?:number, childCount?:number }
 */
export function decideDelete({ refCount, childCount }) {
  if (refCount > 0 || childCount > 0) {
    return { ok: true, softDelete: true, referencedBy: refCount, childCount };
  }
  return { ok: true, softDelete: false };
}
