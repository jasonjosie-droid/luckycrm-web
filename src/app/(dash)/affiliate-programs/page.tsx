import { requireFeatureAccess } from '@/lib/entitlements';
import AffiliateProgramsClient from './AffiliateProgramsClient';

export const dynamic = 'force-dynamic';

export default async function AffiliateProgramsPage() {
  await requireFeatureAccess('metaspy.affiliate-programs');
  return <AffiliateProgramsClient />;
}
