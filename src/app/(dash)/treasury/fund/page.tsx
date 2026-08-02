import { requireSession } from '@/lib/auth';
import { fundRepo, expenseRepo, topupRepo, cashFlowSummary } from '@/lib/treasury';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import FundWorkspace from './FundWorkspace';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function FundPage() {
  const session = await requireSession();

  // P-B.3 fix: EXPLICIT workspace filter (reliable, no ALS dependency). A regular
  // owner sees only their workspace; MASTERMIND (undefined) sees all. This includes
  // the summary/"data tổng" via cashFlowSummary({ workspaceId }).
  const ws = await scopeWorkspaceId(session);
  const [contributions, topups, withdrawals, summary] = await Promise.all([
    fundRepo.list({ workspaceId: ws }),
    topupRepo.list({ workspaceId: ws }),
    expenseRepo.list({ category: 'Rút quỹ', workspaceId: ws }),
    cashFlowSummary({ workspaceId: ws }),
  ]);

  const serialize = (rows: unknown[]) =>
    JSON.parse(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

  return (
    <FundWorkspace
      initialContributions={serialize(contributions)}
      initialTopups={serialize(topups)}
      initialWithdrawals={serialize(withdrawals)}
      initialSummary={JSON.parse(JSON.stringify(summary))}
      sessionRole={session.role}
    />
  );
}
