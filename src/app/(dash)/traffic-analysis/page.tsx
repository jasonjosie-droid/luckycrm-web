import { requireFeatureAccess } from '@/lib/entitlements';
import TrafficAnalysisClient from './TrafficAnalysisClient';

export const dynamic = 'force-dynamic';

export default async function TrafficAnalysisPage() {
  await requireFeatureAccess('metaspy.traffic-analysis');
  return <TrafficAnalysisClient />;
}
