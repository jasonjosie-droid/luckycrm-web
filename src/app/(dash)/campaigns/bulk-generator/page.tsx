import { requireRole } from '@/lib/auth';
import BulkGenerator from './BulkGenerator';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireRole('MANAGER');   // MASTERMIND+OWNER+ADMIN+MANAGER
  return <BulkGenerator />;
}
