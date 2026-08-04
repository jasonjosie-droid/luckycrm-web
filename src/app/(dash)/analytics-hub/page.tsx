// Analytics Hub · Phase A · root redirect (D18).
// Any request to /analytics-hub (no sub-tab) → /analytics-hub/net-profit.

import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function AnalyticsHubRoot() {
  redirect('/analytics-hub/net-profit');
}
