import { requireRole } from '@/lib/auth';
import ScheduleForm from './ScheduleForm';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireRole('OWNER');   // SYSTEM + OWNER only
  return <ScheduleForm />;
}
