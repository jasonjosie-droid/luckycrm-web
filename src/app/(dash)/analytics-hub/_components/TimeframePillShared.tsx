'use client';

// Analytics Hub · shared timeframe control.
// Timeframe v2 · Phase B — dùng TimeframeControl (7 nút + panel tuỳ chọn +
// dual-month calendar + quý + so kỳ trước). Trước Phase B: TimeframePillW1
// (10 pill). TimeframePillW1 giờ là re-export shim của TimeframeControl,
// nhưng trỏ trực tiếp để rõ điểm dùng.

import { useSearchParams } from 'next/navigation';
import TimeframeControl from '@/app/(dash)/dashboard/widgets/TimeframeControl';
import type { TimeframeInput } from '@/lib/dashboard/timeframe';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';

// Phase C · prop nới lên `TimeframeInput` — strategy-matrix/page.tsx:94
// truyền `tf` (giờ là TimeframeInput sau khi bỏ narrow ở page). layout.tsx
// truyền Timeframe string cũng vẫn hợp lệ (subtype của TimeframeInput).
export default function TimeframePillShared({ defaultActive }: { defaultActive: TimeframeInput }) {
  const search = useSearchParams();
  const parsed = parseTimeframeParam(search);
  // Nếu URL không đưa ra kết quả rõ (parseTimeframeParam mặc định 'MTD' khi
  // trống · §HF-2 · V5 · D241), dùng defaultActive prop của layout để tab đầu tiên không nhảy.
  const hasHint = search.get('tf') || search.get('from') || search.get('to');
  const active: TimeframeInput = hasHint ? parsed.timeframe : defaultActive;
  // FIX-D (2026-08-07) · analytics-hub + strategy-matrix chưa nối 8 call site
  // fetchDashboardData(..., compare) nên checkbox "So với kỳ trước" tick sẽ đổi
  // URL nhưng không đổi số. Ẩn tránh hứa hẹn dối. Phase E: gỡ `showCompare={false}`
  // sau khi wire 8 call site + render delta ở hero của tab.
  return <TimeframeControl active={active} showCompare={false} />;
}
