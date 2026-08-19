import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { leaderboard } from '@/lib/gamification';
import GamificationClient from './GamificationClient';

export const dynamic = 'force-dynamic';

export default async function GamificationPage() {
  const session = await requireSession();
  // P2.C: employees scoped by workspace. Badges = global catalog (unchanged).
  // leaderboard() unchanged — its scope depends on employees table so filter downstream.
  const empFilter = await visibleEmployeesFilter(session);
  const [board, badges, employees] = await Promise.all([
    leaderboard(session),
    prisma.badge.findMany({ orderBy: { points: 'asc' } }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  // PERF-01β · V2 · Nâng 2 await hasWsRole ra khỏi JSX inline (D164 · Chặt Chẽ).
  // K11 (D95): canManage + canAdmin cùng bậc LEADER trong thang 3 bậc ⇒ 1 lookup
  // đủ (React cache() V1 vẫn dedupe nếu tách 2 call cùng args, giữ nguyên tên
  // biến để KHÔNG đổi semantics phía GamificationClient).
  const canManage = await hasWsRole(session, 'LEADER');
  const canAdmin = canManage;
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Gamification</h1>
      <p className="muted text-sm mb-6">XP, level, badge — tự compute từ tasks / goals / attendance + manual award + badge auto-rule.</p>
      <GamificationClient
        board={board}
        badges={badges}
        employees={employees}
        canManage={canManage}
        canAdmin={canAdmin}
      />
    </div>
  );
}
