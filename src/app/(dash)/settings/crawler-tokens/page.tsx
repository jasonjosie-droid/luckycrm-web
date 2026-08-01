import { requireRole } from '@/lib/auth';
import TokensForm from './TokensForm';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireRole('OWNER');
  return <TokensForm />;
}
