'use client';

// Analytics Hub · Phase A · shared timeframe pill.
// D15 · single instance drives ?tf sync across 7 tabs. Reuses the Phase C
// TimeframePillW1 component directly — no re-implementation to keep the
// canonical URL contract (Timeframe enum + tf query param) in ONE place.
//
// The wrapper reads ?tf from URL (client-side) and passes the current
// value to the inner pill. Falls back to `defaultActive` prop when the
// query is absent or invalid (defensive; usually 4W from server layout).

import { useSearchParams } from 'next/navigation';
import TimeframePillW1 from '@/app/(dash)/dashboard/widgets/TimeframePillW1';
import { isTimeframe, type Timeframe } from '@/lib/dashboard/timeframe';

export default function TimeframePillShared({ defaultActive }: { defaultActive: Timeframe }) {
  const search = useSearchParams();
  const raw = search.get('tf');
  const active: Timeframe = isTimeframe(raw) ? raw : defaultActive;
  return <TimeframePillW1 active={active} />;
}
