// K7a-v2 · HOTFIX-1 · H2 — Hàm THUẦN tính order mới khi user gõ STT (1..n).
//
// Client gọi `computeOrderForPosition(rows, movedId, targetPosition)`, dùng kết quả để PATCH.
// Route KHÔNG cần biết logic — chỉ nhận `PATCH { id, order }` như V4 đã làm.
//
// Ranh giới: phạm vi tính TRONG CÙNG (kind, parentValue, global|ws). Cấm trộn nhánh —
// người gọi lọc trước khi truyền.
//
// Luật 8d: hàm thuần trong `.mjs` + `.d.mts` sidecar; test hành vi trên chính file này.
// Luật 8e: `src/lib/taxonomy/` cấm có `.ts`.

/**
 * @param {ReadonlyArray<{ id: number, order: number }>} rows
 * @param {number} movedId
 * @param {number} targetPosition  1-indexed; ngoài [1..n] ⇒ kẹp biên
 * @returns {{ mode: 'single', id: number, order: number }
 *         | { mode: 'renumber', updates: Array<{ id: number, order: number }> }}
 */
export function computeOrderForPosition(rows, movedId, targetPosition) {
  const n = rows.length;
  if (n === 0) return { mode: 'single', id: movedId, order: 100 };

  // Sort theo order hiện tại (thứ tự user đang thấy).
  const sorted = [...rows].sort((a, b) => a.order - b.order);
  const movedIdx = sorted.findIndex((r) => r.id === movedId);
  if (movedIdx < 0) throw new Error(`computeOrderForPosition: movedId=${movedId} không có trong rows`);

  // Kẹp biên [1..n]
  const pos = Math.max(1, Math.min(n, Math.floor(targetPosition)));

  // Nếu đã đúng vị trí ⇒ không cần đổi (idempotent).
  if (movedIdx === pos - 1) {
    return { mode: 'single', id: movedId, order: sorted[movedIdx].order };
  }

  // Dựng danh sách sau khi di dời (không thực thi, chỉ dùng để tra hàng xóm).
  const withoutMoved = sorted.filter((_, i) => i !== movedIdx);
  const targetList = [
    ...withoutMoved.slice(0, pos - 1),
    sorted[movedIdx],
    ...withoutMoved.slice(pos - 1),
  ];

  const targetIdx = pos - 1;
  const before = targetIdx > 0 ? targetList[targetIdx - 1] : null;
  const after = targetIdx < n - 1 ? targetList[targetIdx + 1] : null;

  if (before == null && after != null) {
    // Về đầu — order = after.order - 10 (giữ khoảng thưa).
    return { mode: 'single', id: movedId, order: after.order - 10 };
  }
  if (after == null && before != null) {
    // Về cuối.
    return { mode: 'single', id: movedId, order: before.order + 10 };
  }
  // Chèn giữa: nếu hết khoảng (chênh < 2) ⇒ RENUMBER cả nhóm theo bước 10.
  const gap = after.order - before.order;
  if (gap < 2) {
    const updates = targetList.map((r, i) => ({ id: r.id, order: (i + 1) * 10 }));
    return { mode: 'renumber', updates };
  }
  const mid = Math.floor((before.order + after.order) / 2);
  return { mode: 'single', id: movedId, order: mid };
}
