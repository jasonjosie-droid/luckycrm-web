// K3a-v2 · V3 · TRÁI TIM KHỐI — GIÁ MUA per tháng × loại TK × đơn vị × workspace.
// Hàm THUẦN, cho phép test hành vi trên hàng thật (luật §0.2 số 8d).
// I/O do wrapper async trong ./rate.ts đảm nhiệm — file này KHÔNG import Prisma.
//
// Công thức (SHEET §1 · V3 · D86 · SHEET §6 điều 2):
//   Rate[tháng, LoạiTK, ĐơnVị, ws] = Σ TT VNĐ ÷ Σ LƯỢNG ĐÍCH   (chia cho "cái VÀO ĐƯỢC")
//   → phí nuốt vào giá vốn (SHEET §1 dòng 34)
//   → cấm chia cho Σ LƯỢNG NGUỒN (Tiền Chuyển) — phí sẽ biến mất
//   → cấm trung bình chéo đơn vị (V3 dòng "Cấm trung bình chéo đơn vị")
//   → không lưu — SUY RA mỗi lần đọc; thêm đợt nạp muộn tháng cũ ⇒ số đổi theo (hồi tố)
// Fallback (V3 dòng "rỗng ⇒ lấy rate THÁNG LIỀN TRƯỚC, lùi tiếp"): kéo vô hạn, không lịch.

/**
 * @param {ReadonlyArray<{ monthKey: string; ttVnd: number | null; dest: number | null }>} rows
 *   Bản ghi đã lọc phạm vi (accountType × currency × workspace) tại caller.
 *   monthKey format "YYYY-MM".
 * @returns {Map<string, number>} monthKey → rate (₫/đơn vị). Bỏ qua tháng có Σ dest = 0.
 */
export function ratesByMonth(rows) {
  const bucket = new Map();
  for (const r of rows) {
    if (r == null) continue;
    if (r.monthKey == null || r.ttVnd == null || r.dest == null) continue;
    const vnd = Number(r.ttVnd);
    const dst = Number(r.dest);
    if (!Number.isFinite(vnd) || !Number.isFinite(dst)) continue;
    const b = bucket.get(r.monthKey) || { sumVnd: 0, sumDest: 0 };
    b.sumVnd += vnd;
    b.sumDest += dst;
    bucket.set(r.monthKey, b);
  }
  const out = new Map();
  for (const [m, b] of bucket) {
    if (b.sumDest === 0) continue;   // tháng rỗng — để pickRateWithFallback lùi
    out.set(m, b.sumVnd / b.sumDest);
  }
  return out;
}

/**
 * Fallback lùi tháng: rỗng ⇒ tháng liền trước; rỗng nhiều tháng liên tiếp ⇒ lùi tiếp.
 * @param {Map<string, number>} ratesByMonthMap
 * @param {string} targetMonth  format "YYYY-MM"
 * @returns {number | null}
 */
export function pickRateWithFallback(ratesByMonthMap, targetMonth) {
  const own = ratesByMonthMap.get(targetMonth);
  if (own != null) return own;
  // Duyệt tháng nhỏ hơn targetMonth theo thứ tự giảm dần, chọn cái đầu tiên có rate.
  // Chuỗi "YYYY-MM" so sánh chuỗi = so sánh thời gian (nhờ zero-padding).
  const priorMonths = [];
  for (const m of ratesByMonthMap.keys()) {
    if (m < targetMonth) priorMonths.push(m);
  }
  priorMonths.sort();
  for (let i = priorMonths.length - 1; i >= 0; i--) {
    const r = ratesByMonthMap.get(priorMonths[i]);
    if (r != null) return r;
  }
  return null;
}

/**
 * Sugar: tính rate cho targetMonth từ rows thô, có fallback lùi.
 * @param {ReadonlyArray<{ monthKey: string; ttVnd: number | null; dest: number | null }>} rows
 * @param {string} targetMonth
 * @returns {number | null}
 */
export function aggregateRateForMonth(rows, targetMonth) {
  return pickRateWithFallback(ratesByMonth(rows), targetMonth);
}

/**
 * K3a-v2-FIX-2 · V-F2-2: rate KÈM sourceMonth để UI phân biệt "rate của chính tháng"
 * và "rate kế thừa từ tháng trước". Ngữ nghĩa, không trang trí — người đọc cần biết
 * số nào là thật, số nào kéo lại.
 *
 * @param {Map<string, number>} ratesByMonthMap
 * @param {string} targetMonth
 * @returns {{ rate: number | null; sourceMonth: string | null }}
 *   - `sourceMonth === targetMonth` ⇒ rate của CHÍNH THÁNG (số thật).
 *   - `sourceMonth < targetMonth`   ⇒ FALLBACK từ tháng đó.
 *   - cả hai null                    ⇒ chưa có dữ liệu (chưa suy ra được).
 */
export function pickRateWithSource(ratesByMonthMap, targetMonth) {
  const own = ratesByMonthMap.get(targetMonth);
  if (own != null) return { rate: own, sourceMonth: targetMonth };
  let latest = null;
  for (const m of ratesByMonthMap.keys()) {
    if (m < targetMonth && (latest == null || m > latest)) latest = m;
  }
  if (latest != null) {
    const r = ratesByMonthMap.get(latest);
    if (r != null) return { rate: r, sourceMonth: latest };
  }
  return { rate: null, sourceMonth: null };
}
