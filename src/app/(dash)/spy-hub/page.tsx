import { requireFeatureAccess } from '@/lib/entitlements';
import SpyHubClient from './SpyHubClient';
import DomainPlanChip from '@/components/tasks/DomainPlanChip';

export const dynamic = 'force-dynamic';

export default async function SpyHubPage() {
  // §K4b-ACTPLAN · D226: requireFeatureAccess is THIS surface's permission
  // gate; DomainPlanChip below is data-view helper only (no auth of its own).
  await requireFeatureAccess('metaspy.spy-hub');
  return (
    <>
      <div className="mx-auto max-w-[1560px] px-5 pt-4">
        <DomainPlanChip domain="spy-hub" />
      </div>
      <SpyHubClient />
    </>
  );
}
