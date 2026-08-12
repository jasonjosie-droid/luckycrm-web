// Timeframe v2 · Phase B · badge granularity (PLAN §5.6).
// KHÔNG ẩn widget — CANON §B9: RPC hoa hồng/P&L trả theo tháng, kỳ ngày
// lẻ chỉ tin cột chi tiêu. Ẩn = giấu số ⇒ user hoang mang. Badge giải
// thích nguyên nhân + hướng chuyển sang preset kỳ để đọc đúng.
// Chip xám ổn định, không thay đổi layout khi granularity = PERIOD.

import type { TimeframeGranularity } from '@/lib/dashboard/timeframe';
import { Icon } from '@/components/shell/icons';

export default function GranularityBadge({ granularity }: { granularity: TimeframeGranularity }) {
  if (granularity !== 'DAY') return null;
  return (
    <div
      role="note"
      aria-label="Ghi chú granularity"
      className="mb-3 inline-flex items-center gap-2 text-[11px] px-2.5 py-1 rounded-full bg-nav-active text-nav-active-fg border border-decorative"
    >
      <Icon name="info" size={11} />
      <span>Kỳ theo ngày — chỉ số hoa hồng/lợi nhuận tính theo tháng, xem ở kỳ Tháng/Quý.</span>
    </div>
  );
}
