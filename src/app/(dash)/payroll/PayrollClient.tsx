'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
// K5c V2β-3 · DataTable adoption (opportunistic 3/3 · γ substitute for AccountsTable · verdict c8bf6b67)
import DataTable, { type Column } from '@/components/skin/DataTable';

type Payroll = {
  id: number; employeeId: number; period: string;
  salaryType: string; baseSalary: number; workedHours: number; expectedHours: number;
  hourlyRate: number; bonus: number; deduction: number; totalPay: number; currency: string;
  status: string; note: string | null;
  paidAt: string | Date | null;
  approvedBy: string | null; paidBy: string | null;
  employee: { name: string };
};

function statusColor(s: string) {
  if (s === 'PAID') return 'var(--badge-good-bg)';
  if (s === 'APPROVED') return 'var(--text-primary)';
  return 'var(--text-secondary)';
}

function fmtMoney(n: number, currency: string) {
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n) + ' ' + currency;
}

export default function PayrollClient({ initial, period, isManager, isAdmin }: { initial: Payroll[]; period: string; isManager: boolean; isAdmin: boolean }) {
  const router = useRouter();
  const [payrolls, setPayrolls] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function compute() {
    setBusy(true);
    const res = await fetch('/api/payroll/compute', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) { setMsg({ text: `Đã compute ${json.count} nhân sự`, ok: true }); router.refresh(); }
    else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function update(p: Payroll, patch: Partial<Payroll>) {
    const res = await fetch(`/api/payroll/${p.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (res.ok) {
      setPayrolls(payrolls.map((x) => (x.id === p.id ? { ...x, ...json.payroll } : x)));
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  const total = payrolls.reduce((s, p) => s + p.totalPay, 0);
  const summary = payrolls.reduce((s, p) => { s[p.status] = (s[p.status] || 0) + 1; return s; }, {} as Record<string, number>);

  return (
    <>
      <form method="GET" className="card p-3 mb-4 flex gap-2 items-center">
        <span className="text-xs muted">Period:</span>
        <input className="lp-input" name="period" defaultValue={period} pattern="\d{4}-\d{2}" style={{ width: 120 }} />
        <button className="lp-btn lp-btn-primary">Xem</button>
        {isManager && (
          <button type="button" className="lp-btn" onClick={compute} disabled={busy} style={{ marginLeft: 'auto' }}>
            {busy ? 'Đang compute…' : 'Compute payroll ' + period}
          </button>
        )}
        {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
      </form>

      <div className="grid grid-cols-4 gap-2 mb-4">
        <div className="card px-3 py-3">
          <div className="muted text-xs uppercase tracking-wide">Tổng chi trả</div>
          <div className="text-2xl font-bold mt-1 font-mono">{payrolls[0] ? fmtMoney(total, payrolls[0].currency) : '—'}</div>
        </div>
        {['DRAFT', 'APPROVED', 'PAID'].map((s) => (
          <div key={s} className="card px-3 py-3 text-center">
            <div className="text-2xl font-bold font-mono" style={{ color: statusColor(s) }}>{summary[s] || 0}</div>
            <div className="text-xs muted">{s}</div>
          </div>
        ))}
      </div>

      <PayrollTable payrolls={payrolls} isManager={isManager} isAdmin={isAdmin} onUpdate={update} />
    </>
  );
}

function PayrollTable({
  payrolls,
  isManager,
  isAdmin,
  onUpdate,
}: {
  payrolls: Payroll[];
  isManager: boolean;
  isAdmin: boolean;
  onUpdate: (p: Payroll, patch: Partial<Payroll>) => void;
}) {
  const cols: Column<Payroll>[] = useMemo(() => {
    const base: Column<Payroll>[] = [
      { key: 'employee', header: 'Employee', className: 'font-medium', render: (p) => p.employee.name },
      { key: 'salaryType', header: 'Salary type', className: 'text-xs', render: (p) => p.salaryType },
      { key: 'base', header: 'Base', className: 'font-mono text-xs', render: (p) => fmtMoney(p.baseSalary, p.currency) },
      {
        key: 'worked',
        header: 'Worked / Expected',
        className: 'font-mono text-xs',
        render: (p) => `${p.workedHours.toFixed(1)}h / ${p.expectedHours}h`,
      },
      {
        key: 'hourlyRate',
        header: 'Hourly rate',
        className: 'font-mono text-xs',
        render: (p) => p.hourlyRate ? fmtMoney(p.hourlyRate, p.currency) : '—',
      },
      {
        key: 'bonus',
        header: 'Bonus',
        render: (p) => isManager && p.status !== 'PAID' ? (
          <input
            className="lp-input"
            type="number"
            defaultValue={p.bonus}
            style={{ height: 28, padding: '0 6px', fontSize: 12, width: 100 }}
            onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== p.bonus) onUpdate(p, { bonus: v }); }}
          />
        ) : <span className="font-mono text-xs">{fmtMoney(p.bonus, p.currency)}</span>,
      },
      {
        key: 'deduction',
        header: 'Deduction',
        render: (p) => isManager && p.status !== 'PAID' ? (
          <input
            className="lp-input"
            type="number"
            defaultValue={p.deduction}
            style={{ height: 28, padding: '0 6px', fontSize: 12, width: 100 }}
            onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== p.deduction) onUpdate(p, { deduction: v }); }}
          />
        ) : <span className="font-mono text-xs">{fmtMoney(p.deduction, p.currency)}</span>,
      },
      {
        key: 'total',
        header: 'Total',
        className: 'font-mono font-semibold',
        render: (p) => fmtMoney(p.totalPay, p.currency),
      },
      {
        key: 'status',
        header: 'Status',
        render: (p) => (
          <span className="text-xs font-bold" style={{ color: statusColor(p.status) }}>
            {p.status}
          </span>
        ),
      },
      {
        key: 'paidAt',
        header: 'Paid at',
        className: 'text-xs muted',
        render: (p) => p.paidAt ? new Date(p.paidAt).toLocaleDateString('vi-VN') : '—',
      },
    ];
    if (isManager) {
      base.push({
        key: 'actions',
        header: 'Actions',
        render: (p) => (
          <div className="flex gap-1">
            {p.status === 'DRAFT' && (
              <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => onUpdate(p, { status: 'APPROVED' })}>
                Approve
              </button>
            )}
            {p.status === 'APPROVED' && isAdmin && (
              <button className="lp-btn lp-btn-primary" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => onUpdate(p, { status: 'PAID' })}>
                Mark paid
              </button>
            )}
            {p.status === 'APPROVED' && (
              <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => onUpdate(p, { status: 'DRAFT' })}>
                Back to draft
              </button>
            )}
          </div>
        ),
      });
    }
    return base;
  }, [isManager, isAdmin, onUpdate]);

  return (
    <DataTable
      columns={cols}
      rows={payrolls}
      getRowKey={(p) => p.id}
      emptyState={
        <p className="text-center text-secondary">
          Chưa tính lương cho kỳ này.{isManager && ` Bấm "Compute payroll ${period}" ở trên.`}
        </p>
      }
    />
  );
}
