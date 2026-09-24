import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { fmtDateTime } from '@/lib/format';

export const dynamic = 'force-dynamic';

type FilterParams = { action?: string; userEmail?: string };
type LogRow = {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  target: string | null;
  targetId: string | null;
  metaJson: string | null;
  ipAddress: string | null;
  createdAt: Date;
};

// D78 (2026-08-14): trang mở cho FOUNDER trở lên. Block 3 (D466): chạm DUY NHẤT
// `prisma.auditLog` — sổ audit DUY NHẤT; nhánh SystemAuditLog (Mastermind-only) đã bỏ.
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<FilterParams> }) {
  await requireRole('FOUNDER');
  const sp = await searchParams;
  const logs: LogRow[] = await prisma.auditLog.findMany({
    where: {
      action: sp.action ? { contains: sp.action } : undefined,
      userEmail: sp.userEmail ? { contains: sp.userEmail } : undefined,
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Audit Log</h1>
      <p className="muted text-sm mb-6">200 dòng gần nhất.</p>

      <form method="GET" className="flex gap-2 mb-4">
        <input name="action" defaultValue={sp.action || ''} className="lp-input flex-1" placeholder="Filter action (AUTH / ALERT / USER / TELEGRAM…)" />
        <input name="userEmail" defaultValue={sp.userEmail || ''} className="lp-input flex-1" placeholder="Filter user email" />
        <button className="lp-btn lp-btn-primary">Lọc</button>
        <a href="/audit-log" className="lp-btn flex items-center">Clear</a>
      </form>

      <LogTable rows={logs} />
    </div>
  );
}

function LogTable({ rows }: { rows: LogRow[] }) {
  return (
    <div className="card overflow-hidden">
      <table className="lp-table hidden md:table">
        <thead><tr><th>Khi nào</th><th>Người dùng</th><th>Hành động</th><th>Đối tượng</th><th>IP</th><th>Chi tiết</th></tr></thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td className="text-xs muted">{fmtDateTime(l.createdAt)}</td>
              <td className="font-mono text-xs">{l.userEmail || <span className="muted">(anon)</span>}</td>
              <td><code className="text-xs" style={{ color: l.action.startsWith('AUTH.LOGIN_FAIL') ? 'var(--badge-bad-bg)' : undefined }}>{l.action}</code></td>
              <td className="text-xs">{l.target ? `${l.target}#${l.targetId || ''}` : '—'}</td>
              <td className="font-mono text-xs muted">{l.ipAddress || '—'}</td>
              <td className="font-mono text-xs muted" style={{ maxWidth: 400 }}><pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{l.metaJson || ''}</pre></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="text-center muted py-8">Không có log phù hợp.</td></tr>}
        </tbody>
      </table>
      <ul className="lp-mobile-card-list md:hidden">
        {rows.map((l) => (
          <li key={l.id} className="lp-mobile-card">
            <div className="lp-mobile-card-header">
              <span>{fmtDateTime(l.createdAt)}</span>
              <code className="text-xs" style={{ color: l.action.startsWith('AUTH.LOGIN_FAIL') ? 'var(--badge-bad-bg)' : undefined }}>{l.action}</code>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Người dùng</span>
              <span className="lp-mobile-card-value font-mono text-xs">{l.userEmail || <span className="muted">(anon)</span>}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Đối tượng</span>
              <span className="lp-mobile-card-value text-xs">{l.target ? `${l.target}#${l.targetId || ''}` : '—'}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">IP</span>
              <span className="lp-mobile-card-value font-mono text-xs muted">{l.ipAddress || '—'}</span>
            </div>
            {l.metaJson ? (
              <div className="lp-mobile-card-row lp-mobile-card-row--stack">
                <span className="lp-mobile-card-label">Chi tiết</span>
                <pre className="font-mono text-xs muted" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{l.metaJson}</pre>
              </div>
            ) : null}
          </li>
        ))}
        {rows.length === 0 && <li className="lp-mobile-card muted text-center py-8">Không có log phù hợp.</li>}
      </ul>
    </div>
  );
}

// Block 3 (D466): the Mastermind-only `MastermindSection` reader (its
// `prisma.systemAuditLog.findMany`) is removed together with the SystemAuditLog
// table — /audit-log now shows the one AuditLog surface for FOUNDER+.
