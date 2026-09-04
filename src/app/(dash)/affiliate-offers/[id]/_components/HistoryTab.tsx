// IA/N1b-2 (2026-08-12) · Tab 6 · History
//
// §4.5 hàng 6: AuditLog lọc theo offer (target = 'AffiliateOffer' hoặc
// 'affiliate_offer', targetId = String(offerId)).

import { prisma } from '@/lib/db';

export type HistoryTabProps = {
  offerId: number;
};

function fmtDT(d: Date | null | undefined): string {
  if (!d) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

export async function HistoryTab({ offerId }: HistoryTabProps) {
  // Filter AuditLog cho offer — schema có `target` + `targetId` (không phải
  // `targetType`/`entity`). v1: match cả 2 dạng target string.
  const logs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { target: 'AffiliateOffer', targetId: String(offerId) },
        { target: 'affiliate_offer', targetId: String(offerId) },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      createdAt: true,
      action: true,
      userId: true,
      userEmail: true,
      metaJson: true,
    },
  });

  // Lookup actor names (soft FK — cùng pattern createdBy trong offers/list.ts).
  const actorIds = Array.from(new Set(logs.map((l) => l.userId).filter((v): v is number => v != null)));
  const users = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.name || u.email || `user#${u.id}`]));

  return (
    <section className="rounded-box border border-decorative bg-surface-panel">
      <header className="px-4 py-3 border-b border-decorative">
        <h2 className="text-sm font-semibold text-primary">
          Audit log · <span className="text-secondary font-normal">{logs.length}</span>
        </h2>
        <div className="text-xs text-secondary mt-0.5">
          Nhật ký thay đổi trên offer này (100 hành động gần nhất).
        </div>
      </header>
      {logs.length === 0 ? (
        <div className="px-4 py-6 text-center text-secondary text-sm">
          Chưa có sự kiện audit nào cho offer này.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="lp-table w-full text-sm">
            <thead>
              <tr className="bg-surface-raised text-secondary text-xs uppercase tracking-wide">
                <th className="text-left px-3 py-2 font-medium">Time</th>
                <th className="text-left px-3 py-2 font-medium">Actor</th>
                <th className="text-left px-3 py-2 font-medium">Action</th>
                <th className="text-left px-3 py-2 font-medium">Meta</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => {
                const actor = l.userId != null
                  ? (userMap.get(l.userId) ?? `user#${l.userId}`)
                  : (l.userEmail ?? '—');
                const meta = l.metaJson ?? '—';
                return (
                  <tr key={l.id} className="border-t border-subtle">
                    <td className="px-3 py-2 font-mono text-xs text-secondary">{fmtDT(l.createdAt)}</td>
                    <td className="px-3 py-2 text-sm">{actor}</td>
                    <td className="px-3 py-2 font-mono text-xs">{l.action}</td>
                    <td className="px-3 py-2 text-xs text-secondary max-w-md truncate" title={meta}>
                      {meta === '—' ? '—' : meta.slice(0, 120)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
