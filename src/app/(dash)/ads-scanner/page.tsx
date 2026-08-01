import { requireSession } from '@/lib/auth';
import AdsScannerClient from './AdsScannerClient';

export const dynamic = 'force-dynamic';

export default async function AdsScannerPage() {
  await requireSession();
  return <AdsScannerClient />;
}
