'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Badge from '@/components/Badge';
import { fmtMoney, relTime } from '@/lib/format';

type Row = {
  id: number; cid: string; accountName: string | null; currency: string | null;
  computedStatus: string | null;
  balanceAmount: number | null; currentThresholdAmount: number | null; totalSpendAmount: number | null;
  billingDate: string | null; billingRemainingDays: number | null;
  paymentMethodType: string | null; paymentMethodLast4: string | null;
  lastSyncAt: string | Date | null;
  loginEmail: { loginEmail: string } | null;
  project: { name: string } | null;
  assignedEmployee: { name: string } | null;
  _count: { campaigns: number };
  // v1.0.108 Expert fields:
  country?: string | null;
  isManager?: boolean | null;
  alertsTotal?: number | null;
  businessName?: string | null;
  uniqueDomains?: string | null;      // JSON string
  spendTotal?: number | null;
  paymentsTotal?: number | null;
  timezone?: string | null;
};

const VIEW_MODE_KEY = 'lp-accounts-view';
type ViewMode = 'standard' | 'expert';

function parseDomains(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.slice(0, 3) : [];
  } catch { return []; }
}

type Option = { id: number; name: string; code?: string };

export default function AccountsTableClient({
  rows, projects, employees, canWrite, canDelete, queryString,
}: {
  rows: Row[]; projects: Option[]; employees: Option[]; canWrite: boolean; canDelete: boolean; queryString: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [pickProject, setPickProject] = useState('');
  const [pickEmployee, setPickEmployee] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('standard');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_KEY);
      if (saved === 'expert' || saved === 'standard') setViewMode(saved);
    } catch { /* ignore */ }
  }, []);
  function changeView(m: ViewMode) {
    setViewMode(m);
    try { localStorage.setItem(VIEW_MODE_KEY, m); } catch { /* ignore */ }
  }

  const allVisible = rows.map((r) => r.cid);
  const allSelected = allVisible.length > 0 && allVisible.every((c) => selected.has(c));

  function toggle(cid: string) {
    const next = new Set(selected);
    if (next.has(cid)) next.delete(cid); else next.add(cid);
    setSelected(next);
  }

  function toggleAll() {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(allVisible));
  }

  async function bulk(action: string, value?: unknown) {
    if (selected.size === 0) return;
    setBusy(true);
    const res = await fetch('/api/accounts/bulk', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cids: [...selected], action, value }),
    });
    const j = await res.json();
    setBusy(false);
    if (res.ok) {
      setMsg({ text: `Đã update ${j.affected} CID${j.skipped?.length ? ` (skip ${j.skipped.length})` : ''}`, ok: true });
      setSelected(new Set());
      setPickProject(''); setPickEmployee('');
      router.refresh();
    } else setMsg({ text: j.error || 'Lỗi', ok: false });
  }

  async function bulkDelete() {
    if (!confirm(`Xoá ${selected.size} CID? Hành động này không reverse được.`)) return;
    await bulk('delete');
  }

  async function bulkNote() {
    const note = prompt('Note áp dụng cho tất cả CID đã chọn (để trống = clear):');
    if (note === null) return;
    await bulk('set-note', note || null);
  }

  const exportUrl = `/api/export/accounts${queryString ? '?' + queryString : ''}`;
  const isExpert = viewMode === 'expert';
  const colSpan = (canWrite ? 15 : 14) + (isExpert ? 7 : 0);

  return (
    <>
      {selected.size > 0 && canWrite && (
        <div className="card p-3 mb-3 flex items-center gap-2 flex-wrap" style={{ borderColor: 'var(--ink)' }}>
          <span className="text-sm font-semibold">{selected.size} đã chọn</span>
          <select className="lp-input" value={pickProject} onChange={(e) => setPickProject(e.target.value)} style={{ height: 32, width: 180 }} disabled={busy}>
            <option value="">— Project —</option>
            <option value="null">(bỏ gán)</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ''}{p.name}</option>)}
          </select>
          <button className="lp-btn" disabled={busy || !pickProject} onClick={() => bulk('assign-project', pickProject === 'null' ? null : Number(pickProject))}>Áp dụng project</button>

          <select className="lp-input" value={pickEmployee} onChange={(e) => setPickEmployee(e.target.value)} style={{ height: 32, width: 180 }} disabled={busy}>
            <option value="">— Employee —</option>
            <option value="null">(bỏ gán)</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <button className="lp-btn" disabled={busy || !pickEmployee} onClick={() => bulk('assign-employee', pickEmployee === 'null' ? null : Number(pickEmployee))}>Áp dụng employee</button>

          <button className="lp-btn" disabled={busy} onClick={bulkNote}>Set note</button>
          <button className="lp-btn" disabled={busy} onClick={() => bulk('recompute-status')}>Recompute status</button>
          {canDelete && <button className="lp-btn" disabled={busy} style={{ color: '#dc2626' }} onClick={bulkDelete}>Xoá</button>}

          <div className="flex-1" />
          <button className="lp-btn" onClick={() => setSelected(new Set())} disabled={busy}>Huỷ chọn</button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? '#16a34a' : '#dc2626' }}>{msg.text}</span>}
        </div>
      )}

      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <span className="text-xs muted">{rows.length} tài khoản hiển thị {selected.size > 0 && `· ${selected.size} chọn`}</span>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded border" style={{ borderColor: 'var(--border)', overflow: 'hidden' }}>
            <button
              onClick={() => changeView('standard')}
              className="text-xs px-3 py-1"
              style={{
                background: !isExpert ? 'var(--ink)' : 'transparent',
                color: !isExpert ? 'var(--bg)' : 'var(--muted)',
                border: 0, cursor: 'pointer',
              }}
              title="14 cột — ops daily"
            >Standard</button>
            <button
              onClick={() => changeView('expert')}
              className="text-xs px-3 py-1"
              style={{
                background: isExpert ? 'var(--ink)' : 'transparent',
                color: isExpert ? 'var(--bg)' : 'var(--muted)',
                border: 0, cursor: 'pointer',
              }}
              title="+ Country, Manager, Business, Domain, Spend/Payments, Alerts. Scroll ngang."
            >Expert</button>
          </div>
          <a href={exportUrl} className="lp-btn" style={{ height: 30, padding: '0 12px', fontSize: 12 }}>
            ⬇ Export CSV{queryString && ' (theo filter)'}
          </a>
        </div>
      </div>

      <div className="card" style={{ overflow: 'auto' }}>
        <table className="lp-table">
          <thead>
            <tr>
              {canWrite && (
                <th style={{ width: 32 }}>
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                </th>
              )}
              <th>Status</th>
              <th>CID</th>
              {isExpert && <th title="Manager account từ UserCustomerAccessService/List[6]">Type</th>}
              <th>Account</th>
              {isExpert && <th>Business</th>}
              <th>Login email</th>
              <th>Project</th>
              <th>Employee</th>
              {isExpert && <th>Country</th>}
              <th>Currency</th>
              {isExpert && <th>Timezone</th>}
              <th>Balance</th>
              <th>Threshold</th>
              <th>Total spend</th>
              {isExpert && <th title="Spend total from billingAccounting">Spend</th>}
              {isExpert && <th title="Payments total from billingAccounting">Payments</th>}
              <th>Billing</th>
              <th>Card</th>
              {isExpert && <th title="Primary landing domain">Domain</th>}
              {isExpert && <th title="Alerts từ InsightService/GetDiagnostics">Alerts</th>}
              <th>Last sync</th>
              <th>Camps</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const domains = parseDomains(a.uniqueDomains);
              return (
              <tr key={a.id} style={selected.has(a.cid) ? { background: 'var(--surface)' } : undefined}>
                {canWrite && (
                  <td><input type="checkbox" checked={selected.has(a.cid)} onChange={() => toggle(a.cid)} /></td>
                )}
                <td><Badge status={a.computedStatus} /></td>
                <td className="font-mono text-xs"><Link href={`/accounts/${a.cid}`} className="hover:underline">{a.cid}</Link></td>
                {isExpert && (
                  <td>{a.isManager ? <span className="text-xs" style={{ background: '#7c3aed', color: '#fff', padding: '1px 6px', borderRadius: 4 }}>MCC</span> : <span className="muted text-xs">—</span>}</td>
                )}
                <td className="font-medium">{a.accountName || '—'}</td>
                {isExpert && <td className="text-xs muted">{a.businessName || '—'}</td>}
                <td className="font-mono text-xs muted">{a.loginEmail?.loginEmail || '—'}</td>
                <td>{a.project?.name || '—'}</td>
                <td>{a.assignedEmployee?.name || '—'}</td>
                {isExpert && <td className="text-xs">{a.country || '—'}</td>}
                <td>{a.currency || '—'}</td>
                {isExpert && <td className="text-xs muted">{a.timezone || '—'}</td>}
                <td className="font-mono" style={{ color: (a.balanceAmount || 0) > 0 ? '#16a34a' : '#dc2626' }}>{fmtMoney(a.balanceAmount, a.currency)}</td>
                <td className="font-mono">{fmtMoney(a.currentThresholdAmount, a.currency)}</td>
                <td className="font-mono">{fmtMoney(a.totalSpendAmount, a.currency)}</td>
                {isExpert && <td className="font-mono">{fmtMoney(a.spendTotal, a.currency)}</td>}
                {isExpert && <td className="font-mono">{fmtMoney(a.paymentsTotal, a.currency)}</td>}
                <td className="text-xs">{a.billingDate || '—'}{a.billingRemainingDays != null && <span className="muted"> ({a.billingRemainingDays}d)</span>}</td>
                <td className="text-xs">{a.paymentMethodType ? `${a.paymentMethodType} •••• ${a.paymentMethodLast4 || ''}` : '—'}</td>
                {isExpert && (
                  <td className="text-xs" title={domains.join(', ')}>
                    {domains[0] ? (
                      <a href={`https://${domains[0]}/`} target="_blank" rel="noreferrer" className="hover:underline" style={{ color: 'var(--ink)' }}>
                        {domains[0]}{domains.length > 1 ? <span className="muted"> +{domains.length - 1}</span> : null}
                      </a>
                    ) : <span className="muted">—</span>}
                  </td>
                )}
                {isExpert && (
                  <td className="text-center">
                    {a.alertsTotal ? (
                      <span className="text-xs" style={{ background: (a.alertsTotal || 0) > 0 ? '#dc2626' : 'transparent', color: (a.alertsTotal || 0) > 0 ? '#fff' : 'inherit', padding: '1px 6px', borderRadius: 4, fontFamily: 'monospace' }}>
                        {a.alertsTotal}
                      </span>
                    ) : <span className="muted text-xs">0</span>}
                  </td>
                )}
                <td className="text-xs muted">{relTime(a.lastSyncAt)}</td>
                <td className="text-center">{a._count.campaigns}</td>
              </tr>
            );})}
            {rows.length === 0 && <tr><td colSpan={colSpan} className="text-center muted py-8">Không có account phù hợp filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
