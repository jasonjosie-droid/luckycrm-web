import { requireElevated } from '@/lib/auth';
import FounderPowersClient from './FounderPowersClient';

export const dynamic = 'force-dynamic';

// System-identity only. requireElevated 404s (opaque) + probe log for anyone else.
export default async function FounderPowersPage() {
  await requireElevated('/settings/founder-powers');
  return <FounderPowersClient />;
}
