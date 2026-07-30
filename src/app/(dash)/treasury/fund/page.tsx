import { requireSession } from '@/lib/auth';
import { fundRepo, expenseRepo, topupRepo, cashFlowSummary } from '@/lib/treasury';
import FundWorkspace from './FundWorkspace';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function FundPage() {
  const session = await requireSession();

  const [contributions, topups, withdrawals, summary] = await Promise.all([
    fundRepo.list({}),
    topupRepo.list({}),
    expenseRepo.list({ category: 'Rút quỹ' }),
    cashFlowSummary({}),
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
