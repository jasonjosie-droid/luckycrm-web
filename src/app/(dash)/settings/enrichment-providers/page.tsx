// K-TRAFFIC-V2-β · D386 · /settings/enrichment-providers server wrapper.
// SSR gate: requireSession. EnrichmentProvidersClient renders role-aware
// tabs (STAFF sees own requests · LEADER+/FOUNDER sees workspace inbox +
// own personal keys manager).

import { requireSession } from '@/lib/auth';
import { EnrichmentProvidersClient } from './EnrichmentProvidersClient';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireSession();
  return <EnrichmentProvidersClient />;
}
