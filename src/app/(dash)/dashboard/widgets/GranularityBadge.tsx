// Timeframe v2 · Phase B · badge granularity (PLAN §5.6).
// KHÔNG ẩn widget — CANON §B9: RPC hoa hồng/P&L trả theo tháng, kỳ ngày
// lẻ chỉ tin cột chi tiêu. Ẩn = giấu số ⇒ user hoang mang. Badge giải
// thích nguyên nhân + hướng chuyển sang preset kỳ để đọc đúng.
// Chip xám ổn định, không thay đổi layout khi granularity = PERIOD.

import type { TimeframeGranularity } from '@/lib/dashboard/timeframe';

export default function GranularityBadge({ granularity }: { granularity: TimeframeGranularity }) {
  if (granularity !== 'DAY') return null;
  return (
    <div
      role="note"
      aria-label="Ghi chú granularity"
      className="mb-3 inline-flex items-center gap-2 text-[11px] px-2.5 py-1 rounded-full bg-dash-pill-bg text-dash-muted-2 border border-dash-border"
    >
      <span aria-hidden>ⓘ</span>
      <span>Kỳ theo ngày — chỉ số hoa hồng/lợi nhuận tính theo tháng, xem ở kỳ Tháng/Quý.</span>
    </div>
  );
}
