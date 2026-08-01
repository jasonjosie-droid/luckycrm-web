import { requireSession } from '@/lib/auth';
import TrafficAnalysisClient from './TrafficAnalysisClient';

export const dynamic = 'force-dynamic';

export default async function TrafficAnalysisPage() {
  await requireSession();
  return <TrafficAnalysisClient />;
}
