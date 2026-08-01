import { requireSession } from '@/lib/auth';
import SpyHubClient from './SpyHubClient';

export const dynamic = 'force-dynamic';

export default async function SpyHubPage() {
  await requireSession();
  return <SpyHubClient />;
}
