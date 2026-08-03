import { requireSystem } from '@/lib/auth';
import FounderPowersClient from './FounderPowersClient';

export const dynamic = 'force-dynamic';

// System-identity only. requireSystem 404s (opaque) + probe log for anyone else.
export default async function FounderPowersPage() {
  await requireSystem('/settings/founder-powers');
  return <FounderPowersClient />;
}
