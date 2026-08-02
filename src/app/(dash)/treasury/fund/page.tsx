import { requireSession } from '@/lib/auth';
import { fundRepo, expenseRepo, topupRepo, cashFlowSummary } from '@/lib/treasury';
import { withWorkspaceScope } from '@/lib/ws-scope';
import FundWorkspace from './FundWorkspace';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function FundPage() {
  const session = await requireSession();

  // P-B.3 fix: server component fetches directly (bypasses the wrapped API route),
  // so it must scope here too — else a regular owner sees MASTERMIND_ROOT data.
  const [contributions, topups, withdrawals, summary] = await withWorkspaceScope(session, () => Promise.all([
    fundRepo.list({}),
    topupRepo.list({}),
    expenseRepo.list({ category: 'Rút quỹ' }),
    cashFlowSummary({}),
  ]));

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
