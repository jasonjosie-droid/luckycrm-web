// K-TRAFFIC-V2-β · D386 · /settings/enrichment-providers server wrapper.
// K-TRAFFIC-V2-HF-β · β-01 + β-02 · resolve effective workspace role at the
// server-cửa (D275 hai cửa · D386 no-Prisma-in-client), then pass:
//   - canOwn:            gates the CRUD form section (canOwnEnrichmentKey · D386)
//   - viewerRoleForOwn:  gates the Founder-viewer text conditional (β-02 · text
//                        renders ONLY when viewerRoleForOwn === 'LEADER'; SYSTEM
//                        elevation surfaces as 'SYSTEM' via session.isElevated)

import { requireSession, getEffectiveRole } from '@/lib/auth';
import { canOwnEnrichmentKey } from '@/lib/enrichment/key-resolver';
import { EnrichmentProvidersClient } from './EnrichmentProvidersClient';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const session = await requireSession();
  const eff = await getEffectiveRole(session);
  // D458 (Block 2b): elevated's real effective role drives ownership — no synthetic 'SYSTEM'.
  const viewerRoleForOwn = eff.wsRole ?? '';
  const canOwn = canOwnEnrichmentKey(viewerRoleForOwn);
  return <EnrichmentProvidersClient canOwn={canOwn} viewerRoleForOwn={viewerRoleForOwn} />;
}
