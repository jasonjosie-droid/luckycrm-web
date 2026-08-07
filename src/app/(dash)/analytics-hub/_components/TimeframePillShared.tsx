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
  // Nếu URL không đưa ra kết quả rõ (parseTimeframeParam mặc định '30D' khi
  // trống), dùng defaultActive prop của layout để tab đầu tiên không nhảy.
  const hasHint = search.get('tf') || search.get('from') || search.get('to');
  const active: TimeframeInput = hasHint ? parsed.timeframe : defaultActive;
  return <TimeframeControl active={active} />;
}
