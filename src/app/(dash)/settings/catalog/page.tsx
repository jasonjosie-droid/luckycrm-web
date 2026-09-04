// K7a-v2 · V5 — Route /settings/catalog · FOUNDER+ · gác ở MÁY CHỦ (D89).
//
// Load initial data cho các tab:
//   - NICHE_MAJOR active → sinh 16 mục tab Database (E12a).
//   - Currency list → tab Đơn vị tiền.
// Các tab khác tự fetch qua /api/admin/taxonomy.

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, hasWsRole } from '@/lib/auth';
import { recordRoleEscalation } from '@/lib/access-alert';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { buildDatabaseItems, activeNicheMajorsQuery } from './database-items';
import CatalogClient from './CatalogClient';
// K7c-γ · V1 · SYNC_TARGET_META pass xuống client tab để render nút từ bảng
// khai (§0.1e luật 2 · D133b · guard γ (h): số nút render == số meta).
import { SYNC_TARGET_META } from '@/lib/aos-sheet/sync-targets';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function Page() {
  const session = await requireSession();
  const allowed = await hasWsRole(session, 'FOUNDER');

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/settings/catalog',
      requiredRole: 'FOUNDER',
      actualRole: session.role,
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-box border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary">
            <Icon name="lock" size={36} />
          </div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">Quản lý Catalog chỉ dành cho FOUNDER trở lên (D89 · D101a).</p>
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

  const ws = (await scopeWorkspaceId(session)) ?? null;
  const [nicheMajorRows, currencies, wsRow] = await Promise.all([
    prisma.taxonomy.findMany({ ...activeNicheMajorsQuery(ws), select: { value: true } }),
    prisma.currency.findMany({ orderBy: [{ order: 'asc' }, { code: 'asc' }] }),
    ws != null
      ? prisma.workspace.findUnique({
          where: { id: ws },
          // K7c-γ · V2 · D128c — pass sheetLinkChangedAt + dismissedAt xuống
          // client để render dải đỏ. Cờ SỐNG ở DB (không state/session).
          select: {
            name: true,
            sheetId: true,
            sheetLinkChangedAt: true,
            sheetLinkAlertDismissedAt: true,
          },
        })
      : Promise.resolve(null),
  ]);
  const databaseItems = buildDatabaseItems(nicheMajorRows.map((r) => r.value));

  return (
    <CatalogClient
      databaseItems={databaseItems}
      currencies={JSON.parse(JSON.stringify(currencies))}
      workspaceName={wsRow?.name ?? null}
      currentSheetId={wsRow?.sheetId ?? null}
      sheetLinkChangedAt={wsRow?.sheetLinkChangedAt?.toISOString() ?? null}
      sheetLinkAlertDismissedAt={wsRow?.sheetLinkAlertDismissedAt?.toISOString() ?? null}
      syncTargets={SYNC_TARGET_META}
    />
  );
}
