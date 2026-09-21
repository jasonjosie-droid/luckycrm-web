// K-CAMPAIGN-ESTIMATOR · β · /revenue-planner (Operations · D456).
// Server shell: auth gate only (STAFF-visible · D456), force-dynamic, 0 query.
// All compute is client-side + decoupled (D454): no LKCRM data / prisma / API here.
import { requireSession } from '@/lib/auth';
import RevenuePlannerClient from './RevenuePlannerClient';

export const dynamic = 'force-dynamic';

export default async function RevenuePlannerPage() {
  await requireSession();
  return <RevenuePlannerClient />;
}
