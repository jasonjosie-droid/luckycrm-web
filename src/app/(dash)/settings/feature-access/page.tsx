import { requireMastermind } from '@/lib/auth';
import FeatureAccessClient from './FeatureAccessClient';

export const dynamic = 'force-dynamic';

// System-identity only. requireMastermind 404s (stealth) for everyone else.
export default async function FeatureAccessPage() {
  await requireMastermind('/settings/feature-access');
  return <FeatureAccessClient />;
}
