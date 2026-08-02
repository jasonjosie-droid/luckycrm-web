import { requireSystem } from '@/lib/auth';
import FeatureAccessClient from './FeatureAccessClient';

export const dynamic = 'force-dynamic';

// System-identity only. requireSystem 404s (opaque) for everyone else.
export default async function FeatureAccessPage() {
  await requireSystem('/settings/feature-access');
  return <FeatureAccessClient />;
}
