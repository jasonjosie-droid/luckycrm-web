// §HF-3 · HF-ACCOUNT-SET-PARITY (28/08) — helper takeWithWarn dùng chung.
//
// 🟥 NHÀ CHUNG (ARCH §5 · D148 THỪA KẾ): trước HF-3 sống ở cockpit/fetch-data.ts
// (bản duy nhất), dashboard KHÔNG có → 7 site dashboard cắt IM LẶNG khi chạm
// trần (bệnh vế 3 · D211 hai vế). Chuyển ra đây → cả hai miền cùng đọc; giá
// trị NGỮ NGHĨA cảnh báo chạm trần đứng ở MỘT chỗ (RULE-3 second-copy-drifts).
//
// 🟥 SERVER-ONLY: gói `withTimeoutFallback` (Prisma-touching). D275 hai cửa.

import 'server-only';
import { withTimeoutFallback, type TxClient } from './timeout';

/**
 * Chạy findMany với timeout + cảnh báo khi kết quả CHẠM TRẦN `take`.
 *
 * 🟥 So sánh `rows.length >= limit` (không `===`) — Prisma đôi khi trả về
 * đúng `take` items khi có sẵn đúng số đó, nhưng nếu >= thì chắc chắn đã
 * cắt. Cảnh báo là dấu hiệu "cần tăng `take` hoặc paginate", KHÔNG phải
 * lỗi runtime — nên `console.warn`, không throw (giữ dashboard render).
 *
 * D211: một truy vấn cắt mà không mang orderBy tất định là bất định.
 * Helper này đóng vế cảnh báo; caller đóng vế orderBy (D203 hai vế).
 */
export async function takeWithWarn<T>(
  label: string,
  limit: number,
  fetch: (tx: TxClient) => Promise<T[]>,
): Promise<T[]> {
  const rows = await withTimeoutFallback(fetch, [] as T[]);
  if (rows.length >= limit) {
    console.warn(
      `[query/${label}] rows.length=${rows.length} >= take limit ${limit} — có thể cắt âm thầm, cân nhắc tăng take hoặc paginate`,
    );
  }
  return rows;
}
