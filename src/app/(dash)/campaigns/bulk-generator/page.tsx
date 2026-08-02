import { requireFeatureAccess } from '@/lib/entitlements';
import BulkGenerator from './BulkGenerator';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireFeatureAccess('campaigns.bulk-generator');
  return <BulkGenerator />;
}
