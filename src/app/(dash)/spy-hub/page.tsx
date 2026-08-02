import { requireFeatureAccess } from '@/lib/entitlements';
import SpyHubClient from './SpyHubClient';

export const dynamic = 'force-dynamic';

export default async function SpyHubPage() {
  await requireFeatureAccess('metaspy.spy-hub');
  return <SpyHubClient />;
}
