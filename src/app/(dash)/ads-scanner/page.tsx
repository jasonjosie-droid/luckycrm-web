import { requireFeatureAccess } from '@/lib/entitlements';
import AdsScannerClient from './AdsScannerClient';
import DomainPlanChip from '@/components/tasks/DomainPlanChip';

export const dynamic = 'force-dynamic';

export default async function AdsScannerPage() {
  // §K4b-ACTPLAN · D226: requireFeatureAccess is THIS surface's permission
  // gate; DomainPlanChip below is data-view helper only (no auth of its own).
  await requireFeatureAccess('metaspy.ads-scanner');
  return (
    <>
      <div className="mx-auto max-w-[1560px] px-5 pt-4">
        <DomainPlanChip domain="ads-scanner" />
      </div>
      <AdsScannerClient />
    </>
  );
}
