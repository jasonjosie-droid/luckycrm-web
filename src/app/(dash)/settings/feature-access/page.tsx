import { requireElevated } from '@/lib/auth';
import FeatureAccessClient from './FeatureAccessClient';

export const dynamic = 'force-dynamic';

// System-identity only. requireElevated 404s (opaque) for everyone else.
export default async function FeatureAccessPage() {
  await requireElevated('/settings/feature-access');
  return <FeatureAccessClient />;
}
