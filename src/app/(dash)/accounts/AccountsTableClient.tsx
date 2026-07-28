'use client';

import { useMemo, useState } from 'react';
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
};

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
  const colSpan = canWrite ? 15 : 14;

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

      <div className="flex items-center justify-between mb-2">
        <span className="text-xs muted">{rows.length} tài khoản hiển thị {selected.size > 0 && `· ${selected.size} chọn`}</span>
        <a href={exportUrl} className="lp-btn" style={{ height: 30, padding: '0 12px', fontSize: 12 }}>
          ⬇ Export CSV{queryString && ' (theo filter)'}
        </a>
      </div>

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead>
            <tr>
              {canWrite && (
                <th style={{ width: 32 }}>
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                </th>
              )}
              <th>Status</th><th>CID</th><th>Account</th><th>Login email</th><th>Project</th><th>Employee</th>
              <th>Currency</th><th>Balance</th><th>Threshold</th><th>Total spend</th><th>Billing</th><th>Card</th>
              <th>Last sync</th><th>Camps</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} style={selected.has(a.cid) ? { background: 'var(--surface)' } : undefined}>
                {canWrite && (
                  <td><input type="checkbox" checked={selected.has(a.cid)} onChange={() => toggle(a.cid)} /></td>
                )}
                <td><Badge status={a.computedStatus} /></td>
                <td className="font-mono text-xs"><Link href={`/accounts/${a.cid}`} className="hover:underline">{a.cid}</Link></td>
                <td className="font-medium">{a.accountName || '—'}</td>
                <td className="font-mono text-xs muted">{a.loginEmail?.loginEmail || '—'}</td>
                <td>{a.project?.name || '—'}</td>
                <td>{a.assignedEmployee?.name || '—'}</td>
                <td>{a.currency || '—'}</td>
                <td className="font-mono" style={{ color: (a.balanceAmount || 0) > 0 ? '#16a34a' : '#dc2626' }}>{fmtMoney(a.balanceAmount, a.currency)}</td>
                <td className="font-mono">{fmtMoney(a.currentThresholdAmount, a.currency)}</td>
                <td className="font-mono">{fmtMoney(a.totalSpendAmount, a.currency)}</td>
                <td className="text-xs">{a.billingDate || '—'}{a.billingRemainingDays != null && <span className="muted"> ({a.billingRemainingDays}d)</span>}</td>
                <td className="text-xs">{a.paymentMethodType ? `${a.paymentMethodType} •••• ${a.paymentMethodLast4 || ''}` : '—'}</td>
                <td className="text-xs muted">{relTime(a.lastSyncAt)}</td>
                <td className="text-center">{a._count.campaigns}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={colSpan} className="text-center muted py-8">Không có account phù hợp filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
