// K3a-v2 · V-FIX-1 — Màn quản lý Loại TK (kind='ACCOUNT_TYPE'), FOUNDER+ (D89).
// Khuôn theo /settings/currencies. K7a mở rộng list-all-kinds ở /settings/taxonomy (chưa dựng).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, hasWsRole } from '@/lib/auth';
import { recordRoleEscalation } from '@/lib/access-alert';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import AccountTypesClient from './AccountTypesClient';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function Page() {
  const session = await requireSession();
  const allowed = await hasWsRole(session, 'FOUNDER');

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/settings/account-types',
      requiredRole: 'FOUNDER',
      actualRole: session.role,
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-xl border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Quản lý Loại TK chỉ dành cho FOUNDER trở lên (D89).
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ws = await scopeWorkspaceId(session);
  const initial = await prisma.taxonomy.findMany({
    where: {
      kind: 'ACCOUNT_TYPE',
      OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])],
    },
    orderBy: [{ order: 'asc' }, { value: 'asc' }],
  });
  return <AccountTypesClient initial={JSON.parse(JSON.stringify(initial))} />;
}
