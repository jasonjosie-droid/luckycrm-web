// project-cockpit khối S · S1 (2026-08-11) — HELPER LATEST-PER-CAMPAIGN.
//
// 🟥 VÌ SAO TỒN TẠI:
// `CampaignDailyMetric.cost/clicks/impressions` KHÔNG phải chi tiêu TRONG NGÀY.
// Nó là TỔNG LUỸ KẾ của campaign, được GHI LẶP mỗi lần sync dưới một `date`
// khác nhau. Cơ chế: LPP RPC gọi với `'7': job.createdMs` = stats từ ngày tạo
// account tới nay; `parsers/campaign.js:79` gắn nhãn `dateRange: 'TODAY'` (sai
// ngữ nghĩa); `sync-upsert.ts:1169` upsert theo (campaignId, date=today).
//
// ⇒ Mỗi lần sync ghi cùng một tổng luỹ kế dưới một `date` mới.
// ⇒ SUM chéo N ngày = NHÂN số lần sync (khác nhau theo CID, tăng dần — KHÔNG
//    sửa được bằng chia hằng số).
//
// Bằng chứng đóng đinh (prod 2026-08-11, CID 161-715-9691 · R1-Arcads):
//   2026-08-02  142392.568067
//   2026-08-03  142392.568067
//   ...
//   giống hệt 6 chữ số thập phân; tỷ lệ per-CID `rollup/snapshot` ra số nguyên
//   chính xác = SỐ LẦN SYNC. Xem [[campaign-daily-metric-is-snapshot]].
//
// ĐÚNG: với mỗi campaign trong khoảng ngày, chỉ lấy DÒNG MỚI NHẤT
// (tương đương SQL `DISTINCT ON (campaignId) ORDER BY campaignId, date DESC`).
// `SUM(latest per campaign)` = tổng luỹ kế thật của tập campaign trong khoảng.
//
// 🟥 CẤM chép logic này ra nhiều bản ở các call-site — luật mẹ
// [[second-copy-always-drifts]]. Một hàm, cả 4 nơi IMPORT.
// Tiền lệ trong repo: `commission-usd.ts` (cùng thư mục · cùng lớp lỗi vòng R).
//
// PHẠM VI ÁP DỤNG:
//   ✅ `cost` · `clicks` · `impressions` (đều là snapshot lặp — cùng bệnh)
//   ❌ KHÔNG dùng cho biểu đồ theo ngày (dùng helper này → mất chiều "ngày";
//      phần đó cần nguồn khác — xem 6 nơi 🟡 ghi nợ ở [[campaign-daily-metric-is-snapshot]])
//
// KHÔNG PHỦ (defer sang khối biên KỲ THÁNG):
//   Chi phí theo KỲ (đối soát tháng / chia tiền đối tác) phải đọc
//   `AccountStatementPeriod.campaigns[]` (root[6] khối B đã ship, chưa consumer)
//   — do Google chốt trong kỳ sao kê, cùng trục với `spendTotal`/`paymentsTotal`
//   và `earnedMonth` (commission theo tháng). Xem
//   [[campaign-daily-metric-is-snapshot]] §"Hệ quả kiến trúc".

/**
 * Trả về danh sách CHỈ dòng CampaignDailyMetric mới nhất theo từng campaign.
 *
 * Row type generic — chỉ cần có `.date: string` (YYYY-MM-DD, sortable lexically).
 * Lấy campaignId qua callback vì cấu trúc select ở mỗi call-site khác nhau:
 *   - rollup.ts:      row.campaign.id       (nested select)
 *   - reports.ts:     row.campaignId        (top-level column)
 *   - widget-data.ts: row.campaignId        (top-level column)
 *
 * Nếu 2 dòng cùng campaign có `date` giống hệt (edge case đồng thời), giữ
 * dòng gặp SAU — chấp nhận được vì các dòng cùng `date` là cùng snapshot
 * (unique key `campaignId_date` cấm trùng khoá, nên trường hợp này không xảy
 * ra trong DB; comment chỉ để rõ hành vi).
 */
export function latestMetricPerCampaign<T extends { date: string }>(
  rows: T[],
  getCampaignId: (row: T) => number,
): T[] {
  const byCampaign = new Map<number, T>();
  for (const row of rows) {
    const cid = getCampaignId(row);
    const prev = byCampaign.get(cid);
    if (!prev || row.date > prev.date) byCampaign.set(cid, row);
  }
  return [...byCampaign.values()];
}
