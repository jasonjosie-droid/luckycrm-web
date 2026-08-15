// K3a-v2 · V1 — Màn quản lý đơn vị (D89 · Currency dùng chung toàn hệ · FOUNDER+).
// Chỉ FOUNDER+ mới thấy trang này; MEMBER/LEADER dùng qua dropdown ở form nạp topup.

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, hasWsRole } from '@/lib/auth';
import { recordRoleEscalation } from '@/lib/access-alert';
import { prisma } from '@/lib/db';
import CurrenciesClient from './CurrenciesClient';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function Page() {
  const session = await requireSession();
  const allowed = await hasWsRole(session, 'FOUNDER');

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/settings/currencies',
      requiredRole: 'FOUNDER',
      actualRole: session.role,
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-xl border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Quản lý danh mục đơn vị chỉ dành cho FOUNDER trở lên (D89).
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

  const initial = await prisma.currency.findMany({ orderBy: [{ order: 'asc' }, { code: 'asc' }] });
  return <CurrenciesClient initial={JSON.parse(JSON.stringify(initial))} />;
}
