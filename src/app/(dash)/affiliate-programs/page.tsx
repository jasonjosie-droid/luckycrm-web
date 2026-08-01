import { requireSession } from '@/lib/auth';
import AffiliateProgramsClient from './AffiliateProgramsClient';

export const dynamic = 'force-dynamic';

export default async function AffiliateProgramsPage() {
  await requireSession();
  return <AffiliateProgramsClient />;
}
