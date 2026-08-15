import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import ReportsClient from './ReportsClient';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  await requireRole('FOUNDER');
  const [reports, users, telegramConfigs, recentRuns] = await Promise.all([
    prisma.scheduledReport.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.user.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, email: true } }),
    prisma.telegramConfig.findMany({ where: { enabled: true }, select: { id: true, name: true, chatId: true } }),
    prisma.reportRun.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Scheduled reports</h1>
      <p className="muted text-sm mb-6">Tự gửi daily/weekly/monthly summary qua Email + Telegram + In-app. Setup cron external gọi <code>POST /api/cron/reports</code> với Bearer token.</p>
      <ReportsClient reports={reports} users={users} telegramConfigs={telegramConfigs} recentRuns={recentRuns} />
    </div>
  );
}
