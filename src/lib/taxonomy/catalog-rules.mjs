// K7a-v2 · V4 · CƯỠNG CHẾ TOÀN VẸN Ở CỬA GHI (D99 vế 1 · D100c).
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
 */
export const REFERENCED_BY = Object.freeze({
  ACCOUNT_TYPE: Object.freeze([Object.freeze({ model: 'campaignTopup', column: 'accountType', byValue: true })]),
  JOB_TITLE:    Object.freeze([Object.freeze({ model: 'membership',    column: 'jobTitleId',  byValue: false })]),
  // K7b (2026-08-17 · V3 · D52) — tiêu chí động qua bảng nối AffiliateOfferCriterion.
  // byValue:false vì trỏ Taxonomy bằng ID (cột `taxonomyId`), không phải chuỗi.
  // Xoá 1 tiêu chí đang được offer tick ⇒ decideDelete trả softDelete=true.
  CRITERIA:     Object.freeze([Object.freeze({ model: 'affiliateOfferCriterion', column: 'taxonomyId', byValue: false })]),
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
 * @returns { ok:true, cascade?:boolean } | { ok:false, reason, referencedBy?:number }
 */
export function decideRenameValue({ kind, isParent, refCount, childCount, changed }) {
  if (!changed) return { ok: true };
  // Có dòng dữ liệu ngoài trỏ BẰNG CHUỖI ⇒ đổi tên phá tham chiếu ⇒ TỪ CHỐI.
  if (refCount > 0) {
    return {
      ok: false,
      reason: 'value in use',
      referencedBy: refCount,
      hint: `đang được ${refCount} bản ghi dùng — tạo giá trị mới rồi tắt giá trị này`,
    };
  }
  // Là cha, có con ⇒ cho phép, kéo con theo (cascade parentValue) trong CÙNG transaction.
  if (isParent && childCount > 0) {
    return { ok: true, cascade: true, childCount };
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
