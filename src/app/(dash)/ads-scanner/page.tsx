import { requireFeatureAccess } from '@/lib/entitlements';
import AdsScannerClient from './AdsScannerClient';

export const dynamic = 'force-dynamic';

export default async function AdsScannerPage() {
  await requireFeatureAccess('metaspy.ads-scanner');
  return <AdsScannerClient />;
}
