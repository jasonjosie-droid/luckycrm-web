import { requireRole } from '@/lib/auth';
import { listJobDefinitions } from '@/lib/cron/job-registry';
import ScheduleForm from './ScheduleForm';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireRole('FOUNDER');   // SYSTEM + FOUNDER only
  // money-backlog · M6 (2026-08-07) — nguồn jobs lấy từ registry, không hardcode
  // PLATFORMS trong ScheduleForm. Server-side lookup để tránh dynamic import
  // trong client bundle.
  const jobs = listJobDefinitions();
  return <ScheduleForm jobs={jobs} />;
}
