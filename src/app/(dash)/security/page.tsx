import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import SecurityClient from './SecurityClient';
import { recentAttempts } from '@/lib/login-history';

export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  const session = await requireSession();
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { totpEnabled: true, totpEnabledAt: true, totpBackupCodes: true, email: true },
  });
  if (!user) return null;
  const history = await recentAttempts(user.email, 20);
  const backupRemaining = user.totpBackupCodes ? (JSON.parse(user.totpBackupCodes) as string[]).length : 0;
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Bảo mật tài khoản</h1>
      <p className="muted text-sm mb-6">Quản lý xác thực 2 lớp (TOTP) và xem login history của tài khoản <code>{session.email}</code>.</p>
      <SecurityClient
        totpEnabled={user.totpEnabled}
        totpEnabledAt={user.totpEnabledAt?.toISOString() || null}
        backupRemaining={backupRemaining}
        loginHistory={history.map((h) => ({ ...h, createdAt: h.createdAt.toISOString() }))}
      />
    </div>
  );
}
