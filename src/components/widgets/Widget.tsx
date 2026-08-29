'use client';

import Link from 'next/link';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { fmtMoney, fmtNumber, relTime } from '@/lib/format';
import { Icon } from '@/components/shell/icons';

const SEV_COLOR: Record<string, string> = {
  CRITICAL: '#991b1b', URGENT: '#991b1b', HIGH: '#dc2626', ACTION: '#dc2626',
  MEDIUM: '#9a3412', WATCH: '#9a3412', LOW: '#6b7280', INFO: '#6b7280',
};

export function WidgetShell({ title, editing, onRemove, onUp, onDown, children }: {
  title: string; editing: boolean; onRemove?: () => void; onUp?: () => void; onDown?: () => void; children: React.ReactNode;
}) {
  return (
    <div className="card p-5 relative" style={editing ? { outline: '2px dashed var(--border)' } : undefined}>
      <div className="flex items-center justify-between mb-3">
        <div className="font-semibold text-sm">{title}</div>
        {editing && (
          <div className="flex gap-1">
            <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 12 }} onClick={onUp} title="Lên">↑</button>
            <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 12 }} onClick={onDown} title="Xuống">↓</button>
            <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: '#dc2626' }} onClick={onRemove} title="Xoá"><Icon name="close" size={11} /></button>
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

export function StatAccounts({ d }: { d: { total: number; active: number; paused: number; paymentIssue: number } }) {
  return (
    <div>
      <div className="text-3xl font-bold">{fmtNumber(d.total)}</div>
      <div className="text-xs muted mt-1">
        <span style={{ color: '#16a34a' }}>{d.active} active</span> · <span>{d.paused} paused</span> · <span style={{ color: '#dc2626' }}>{d.paymentIssue} payment issue</span>
      </div>
    </div>
  );
}

export function StatAlertsOpen({ d }: { d: { total: number; bySeverity: Record<string, number> } }) {
  return (
    <div>
      <div className="text-3xl font-bold" style={{ color: d.total > 0 ? '#dc2626' : '#16a34a' }}>{d.total}</div>
      <div className="text-xs muted mt-1 flex gap-2 flex-wrap">
        {Object.entries(d.bySeverity).map(([sev, n]) => (
          <span key={sev} style={{ color: SEV_COLOR[sev] || '#6b7280' }}>{n} {sev.toLowerCase()}</span>
        ))}
      </div>
    </div>
  );
}

export function StatSpendToday({ d }: { d: { cost: number; clicks: number; impressions: number } }) {
  return (
    <div>
      <div className="text-3xl font-bold">{fmtMoney(d.cost)}</div>
      <div className="text-xs muted mt-1">{fmtNumber(d.clicks)} clicks · {fmtNumber(d.impressions)} imps</div>
    </div>
  );
}

export function StatActiveCampaigns({ d }: { d: { total: number; active: number } }) {
  return (
    <div>
      <div className="text-3xl font-bold" style={{ color: '#16a34a' }}>{d.active}</div>
      <div className="text-xs muted mt-1">trong tổng {d.total} campaigns</div>
    </div>
  );
}

export function StatDevicesOnline({ d }: { d: { total: number; active: number } }) {
  return (
    <div>
      <div className="text-3xl font-bold" style={{ color: d.active > 0 ? '#16a34a' : '#dc2626' }}>{d.active}</div>
      <div className="text-xs muted mt-1">device online / {d.total} tổng</div>
    </div>
  );
}

export function ChartSpend7d({ d }: { d: { series: { date: string; cost: number; clicks: number }[] } }) {
  return (
    <div style={{ width: '100%', height: 200 }}>
      <ResponsiveContainer>
        <AreaChart data={d.series} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <defs><linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16a34a" stopOpacity={0.3} /><stop offset="100%" stopColor="#16a34a" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Area type="monotone" dataKey="cost" stroke="#16a34a" fill="url(#gs)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChartAlertsSeverity({ d }: { d: { data: { severity: string; count: number }[] } }) {
  if (d.data.length === 0) return <div className="text-xs muted py-6 text-center">Không có alert nào.</div>;
  return (
    <div style={{ width: '100%', height: 200 }}>
      <ResponsiveContainer>
        <BarChart data={d.data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="severity" stroke="var(--muted)" fontSize={10} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Bar dataKey="count" fill="#dc2626" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ListTopSpenders({ d }: { d: { items: { cid: string; name: string; cost: number }[] } }) {
  if (d.items.length === 0) return <div className="text-xs muted py-4 text-center">Chưa có dữ liệu.</div>;
  return (
    <ul className="text-sm space-y-1.5">
      {d.items.map((it, i) => (
        <li key={it.cid} className="flex justify-between items-center">
          <Link href={`/accounts/${it.cid}`} className="hover:underline flex-1 min-w-0">
            <span className="muted mr-2">{i + 1}.</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.name}</span>
          </Link>
          <span className="font-mono text-xs font-semibold">{fmtMoney(it.cost)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ListRecentAlerts({ d }: { d: { items: { id: number; title: string; severity: string; relatedCid: string | null; firstSeenAt: string }[] } }) {
  if (d.items.length === 0) return <div className="text-xs muted py-4 text-center inline-flex items-center justify-center gap-1"><Icon name="check_circle" size={12} /> Không có alert.</div>;
  return (
    <ul className="text-sm space-y-1.5">
      {d.items.map((a) => (
        <li key={a.id} className="flex items-start gap-2">
          <span style={{ width: 6, height: 6, borderRadius: 999, background: SEV_COLOR[a.severity] || '#6b7280', flexShrink: 0, marginTop: 7 }} />
          <div className="flex-1 min-w-0">
            <Link href={a.relatedCid ? `/accounts/${a.relatedCid}` : '/alerts'} className="hover:underline block" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.title}</Link>
            <span className="text-xs muted">{relTime(a.firstSeenAt)}{a.relatedCid && ` · ${a.relatedCid}`}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ListMyTasks({ d }: { d: { items: { id: number; title: string; status: string; priority: string; dueDate: string | null }[] } }) {
  if (d.items.length === 0) return <div className="text-xs muted py-4 text-center">Không có task nào.</div>;
  return (
    <ul className="text-sm space-y-1.5">
      {d.items.map((t) => (
        <li key={t.id} className="flex items-start gap-2">
          <span className="text-xs font-mono muted" style={{ minWidth: 55 }}>{t.priority}</span>
          <Link href="/employees/tasks" className="hover:underline flex-1 min-w-0" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</Link>
          {t.dueDate && <span className="text-xs muted">{new Date(t.dueDate).toLocaleDateString('vi-VN')}</span>}
        </li>
      ))}
    </ul>
  );
}

export function ListOverdueTasks({ d }: { d: { items: { id: number; title: string; priority: string; dueDate: string | null; assignee: string | null }[] } }) {
  if (d.items.length === 0) return <div className="text-xs muted py-4 text-center inline-flex items-center justify-center gap-1"><Icon name="check_circle" size={12} /> Không có task quá hạn.</div>;
  return (
    <ul className="text-sm space-y-1.5">
      {d.items.map((t) => (
        <li key={t.id} className="flex items-start gap-2">
          <span style={{ width: 6, height: 6, borderRadius: 999, background: '#dc2626', flexShrink: 0, marginTop: 7 }} />
          <div className="flex-1 min-w-0">
            <Link href="/employees/tasks" className="hover:underline block" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</Link>
            <span className="text-xs muted">{t.assignee || 'chưa gán'} · {t.dueDate ? relTime(t.dueDate) : 'no due'}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ListRecentSyncs({ d }: { d: { items: { id: number; cid: string | null; source: string; status: string; recordsReceived: number; createdAt: string }[] } }) {
  if (d.items.length === 0) return <div className="text-xs muted py-4 text-center">Chưa có sync nào.</div>;
  return (
    <ul className="text-sm space-y-1.5">
      {d.items.map((s) => (
        <li key={s.id} className="flex justify-between items-center gap-2">
          <span className="flex-1 min-w-0" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span className="text-xs" style={{ color: s.status === 'OK' ? '#16a34a' : '#dc2626' }}>{s.status}</span>
            <span className="font-mono ml-2">{s.cid || '—'}</span>
            <span className="muted ml-1">· {s.recordsReceived}rec · {s.source}</span>
          </span>
          <span className="text-xs muted">{relTime(s.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}
