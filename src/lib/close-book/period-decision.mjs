// §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D237·D203) — pure decision helper
// for AccountStatementPeriod lock/unlock. Runs inside the sync-upsert item loop.
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar. Lý do giống
// `analytics/statement-period.mjs` và `billing-snapshot/dedupe.mjs`: tests
// `*.test.mjs` chạy Node ESM thô, KHÔNG bundle TS — nếu để `.ts` thì test phải
// MIRROR INLINE và drift theo LUẬT MẸ (feedback_second_copy_always_drifts).
// Luật 8e (ARCH §5): CẤM có `period-decision.ts` cùng thư mục.
//
// Bài học §CHOT-SO PHA 1 FIX-1 (`close-book-decision.js` phía ext): tách quyết
// định thành hàm THUẦN thì test có thể chạy trên nguồn thật; đừng dựng mirror
// trong test.
//
// 🟥 CẤM chạm `prisma.*`, `await`, hay I/O nào. Nhận vào TRẠNG THÁI, trả ra
// QUYẾT ĐỊNH. Chạm I/O = hết thuần = test lại phải dựng giả lập.

/**
 * @typedef {object} CloseBookPeriodInput
 * @property {'manual' | 'auto' | null | undefined} [closeBookSource]
 *   — envelope's `item.closeBookSource` (see lucky-player-ext sync-client:293).
 *   `undefined`/absent means older ext bản; treat as non-manual (D237 an toàn).
 * @property {boolean} [opaque]
 *   — sync-upsert `opts.opaque`. Opaque sync (stealth) has no ws to lock into.
 * @property {number | null | undefined} [workspaceId]
 *   — sync-upsert `opts.workspaceId`. Null ⇒ no scope; skip entirely.
 */

/**
 * Decide what the sync-upsert period hook should do for one envelope item.
 *
 *   'lock'   — source is 'manual' AND workspaceId + non-opaque: LOCK all
 *              AccountStatementPeriod rows for (cid, workspaceId). D271·D273.
 *   'unlock' — source is anything else (including 'auto', null, undefined)
 *              AND workspaceId + non-opaque: UNLOCK any manual-locked periods.
 *              D203 vế đối — "Mở lại bằng tay" xuyên xuống server. D273 hàm ẩn:
 *              chỉ có nhánh này set closedAt ⇒ mọi period.closedAt != null đều
 *              là manual-lock nào đó; NULL chúng là an toàn.
 *   null     — opaque sync OR workspaceId null: không đủ scope để làm gì.
 *
 * @param {CloseBookPeriodInput} input
 * @returns {'lock' | 'unlock' | null}
 */
export function decideCloseBookPeriodAction({ closeBookSource, opaque, workspaceId }) {
  if (opaque === true) return null;
  if (workspaceId == null) return null;
  if (closeBookSource === 'manual') return 'lock';
  return 'unlock';
}

/**
 * §CHOT-SO-SERVER · D288 (2026-08-28) — RECORDS PATH (envelope.closeBookRecords[]).
 *
 * Precedence với items path (F3 · §6-CHAM): ext CẤM set `item.closeBookSource
 * = 'manual-reopen'`. `manual-reopen` CHỈ đến qua envelope.closeBookRecords[]
 * ĐỘC LẬP-ITEM (CID không có snapshot pending vẫn chở được cờ). Hai writer
 * TÁCH THẬT — hàm này gate riêng cho records path.
 *
 * D288 GUARD vế 1: absence ⇒ null (reinstall/mất data KHÔNG gỡ khoá).
 * D288 GUARD vế 3: opaque ⇒ null (không có ws, không có identity).
 * D277: "manual" trên records path KHÔNG khoá lại (khoá là chuyện items path
 * đã lo — records path chỉ mang UNLOCK-REQUEST). Nếu record source='manual'
 * đi lạc vào đây ⇒ null (bỏ qua, không double-lock).
 *
 *   'unlock-request' — record.source === 'manual-reopen' AND workspaceId + non-opaque.
 *                      Người gọi CÒN phải qua canClearCloseBookLock trước khi
 *                      thi hành — quyết định của hàm thuần này KHÔNG bao gồm
 *                      quyền, chỉ nói "đây là ý định hợp lệ trên đường này".
 *   null             — mọi cái khác (opaque · null ws · source ≠ manual-reopen).
 *
 * @param {{source?: string | null | undefined, opaque?: boolean, workspaceId?: number | null | undefined}} input
 * @returns {'unlock-request' | null}
 */
export function decideCloseBookReopen({ source, opaque, workspaceId }) {
  if (opaque === true) return null;
  if (workspaceId == null) return null;
  if (source === 'manual-reopen') return 'unlock-request';
  return null;
}

/**
 * §CHOT-SO-SERVER · FIX-C rev3 (2026-08-28) — RECORDS PATH VẾ LOCK ĐỐI XỨNG.
 *
 * BUG PHA B (Jason KIEM_TAY QUICK PATH phát hiện 28/08): records path chỉ
 * handle unlock, không handle lock. Chốt sổ tay CHỈ xuyên xuống server khi
 * CID có snapshot pending trong items path — panel Chốt sổ + không quét lại
 * = miss hoàn toàn.
 *
 * FIX: thêm hàm riêng (tách khỏi `decideCloseBookReopen` để phân biệt semantic).
 *
 * Precedence F3 giữ nguyên: items path lo 'manual' KHI CÓ snapshot; records
 * path lo 'manual' KHI KHÔNG CÓ snapshot. Cùng CID/cùng flush thì writer 'lock'
 * idempotent qua COALESCE first-lock-wins (writeCloseBookPeriodAction khối ②).
 *
 * KHÔNG cần cửa quyền (canClear) cho lock: ai có ext + LppToken authenticated
 * đều chốt được CID mình đang xem; ext KHÔNG hiển thị CID người khác nên không
 * có đường lock CID người khác. D277 GUARD opaque đã chặn ở opaque check.
 *
 *   'lock-request' — record.source === 'manual' AND workspaceId + non-opaque.
 *                    Người gọi thi hành writer action='lock' NGAY (không gate).
 *   null           — mọi cái khác (opaque · null ws · source ≠ manual).
 *                    'manual-reopen' RƠI vào đây ⇒ decideCloseBookReopen xử.
 *
 * @param {{source?: string | null | undefined, opaque?: boolean, workspaceId?: number | null | undefined}} input
 * @returns {'lock-request' | null}
 */
export function decideCloseBookLockRecord({ source, opaque, workspaceId }) {
  if (opaque === true) return null;
  if (workspaceId == null) return null;
  if (source === 'manual') return 'lock-request';
  return null;
}
