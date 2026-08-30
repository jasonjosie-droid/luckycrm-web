'use client';

import { useMemo, useState } from 'react';
// K11 (V4): danh sách vai dẫn xuất từ role-rank.mjs.
import { ROLES_LADDER } from '@/lib/role-rank.mjs';
// K5c V2β-2 · DataTable adoption (opportunistic 2/3 per §MASTER decisions #2 · verdict 0a8259a4)
import DataTable, { type Column } from '@/components/skin/DataTable';

type Employee = {
  id: number; name: string; email: string | null; phone: string | null;
  telegramUserId: string | null; role: string; status: string; note: string | null;
  salaryType: string; baseSalary: number; hourlyRate: number; currency: string;
  departmentId: number | null;
  department?: { name: string; code: string } | null;
  _count: { accounts: number; loginEmails: number };
};

type Department = { id: number; name: string; code: string };

const ROLES = ROLES_LADDER;

export default function EmployeesClient({ initial, departments, canWrite, canDelete }: { initial: Employee[]; departments: Department[]; canWrite: boolean; canDelete: boolean }) {
  const [employees, setEmployees] = useState(initial);
  const [form, setForm] = useState({ name: '', email: '', phone: '', telegramUserId: '', role: 'STAFF', salaryType: 'MONTHLY', baseSalary: '0', hourlyRate: '0', currency: 'VND', departmentId: '' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function add() {
    if (!form.name) { setMsg({ text: 'Thiếu tên', ok: false }); return; }
    const res = await fetch('/api/employees', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        baseSalary: Number(form.baseSalary) || 0,
        hourlyRate: Number(form.hourlyRate) || 0,
        departmentId: form.departmentId ? Number(form.departmentId) : null,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      const dept = departments.find((d) => d.id === Number(form.departmentId));
      setEmployees([...employees, { ...json.employee, _count: { accounts: 0, loginEmails: 0 }, department: dept ? { name: dept.name, code: dept.code } : null }]);
      setForm({ name: '', email: '', phone: '', telegramUserId: '', role: 'STAFF', salaryType: 'MONTHLY', baseSalary: '0', hourlyRate: '0', currency: 'VND', departmentId: '' });
      setMsg({ text: 'Đã tạo', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function update(e: Employee, patch: Partial<Employee>) {
    const res = await fetch(`/api/employees/${e.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) setEmployees(employees.map((x) => (x.id === e.id ? { ...x, ...patch } : x)));
  }

  async function disable(e: Employee) {
    if (!confirm(`Vô hiệu hoá ${e.name}?`)) return;
    const res = await fetch(`/api/employees/${e.id}`, { method: 'DELETE' });
    if (res.ok) setEmployees(employees.map((x) => (x.id === e.id ? { ...x, status: 'DISABLED' } : x)));
  }

  return (
    <>
      {canWrite && (
        <div className="card p-5 mb-6">
          <h2 className="font-semibold mb-3">Thêm employee</h2>
          <div className="grid grid-cols-5 gap-2">
            <input className="lp-input" placeholder="Tên *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="lp-input" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className="lp-input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className="lp-input" placeholder="Telegram user ID" value={form.telegramUserId} onChange={(e) => setForm({ ...form, telegramUserId: e.target.value })} />
            <select className="lp-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-5 gap-2 mt-2">
            <select className="lp-input" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
              <option value="">— Không thuộc dept —</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
            </select>
            <select className="lp-input" value={form.salaryType} onChange={(e) => setForm({ ...form, salaryType: e.target.value })}>
              <option value="MONTHLY">MONTHLY</option>
              <option value="HOURLY">HOURLY</option>
              <option value="COMMISSION">COMMISSION</option>
            </select>
            <input className="lp-input" type="number" placeholder="Base salary" value={form.baseSalary} onChange={(e) => setForm({ ...form, baseSalary: e.target.value })} />
            <input className="lp-input" type="number" placeholder="Hourly rate" value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })} />
            <input className="lp-input" placeholder="Currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
          </div>
          <div className="flex items-center gap-3 mt-3">
            <button className="lp-btn lp-btn-primary" onClick={add}>Thêm</button>
            {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
          </div>
        </div>
      )}

      <EmployeesTable
        employees={employees}
        departments={departments}
        canWrite={canWrite}
        canDelete={canDelete}
        onUpdate={update}
        onDisable={disable}
      />
    </>
  );
}

function EmployeesTable({
  employees,
  departments,
  canWrite,
  canDelete,
  onUpdate,
  onDisable,
}: {
  employees: Employee[];
  departments: Department[];
  canWrite: boolean;
  canDelete: boolean;
  onUpdate: (e: Employee, patch: Partial<Employee>) => void;
  onDisable: (e: Employee) => void;
}) {
  const cols: Column<Employee>[] = useMemo(() => {
    const base: Column<Employee>[] = [
      { key: 'name', header: 'Tên', className: 'font-medium', render: (e) => e.name },
      { key: 'email', header: 'Email', className: 'font-mono text-xs', render: (e) => e.email || '—' },
      {
        key: 'dept',
        header: 'Dept',
        render: (e) => canWrite ? (
          <select
            className="lp-input"
            style={{ height: 28, padding: '0 8px', fontSize: 12 }}
            value={e.departmentId || ''}
            onChange={(ev) => onUpdate(e, { departmentId: ev.target.value ? Number(ev.target.value) : null })}
          >
            <option value="">—</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
        ) : (e.department?.code || '—'),
      },
      {
        key: 'role',
        header: 'Role',
        render: (e) => canWrite ? (
          <select
            className="lp-input"
            style={{ height: 28, padding: '0 8px', fontSize: 12 }}
            value={e.role}
            onChange={(ev) => onUpdate(e, { role: ev.target.value })}
          >
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        ) : e.role,
      },
      {
        key: 'status',
        header: 'Status',
        render: (e) => (
          <span
            className="text-xs font-semibold"
            style={{ color: e.status === 'ACTIVE' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}
          >
            {e.status}
          </span>
        ),
      },
      { key: 'logins', header: 'Logins', className: 'text-center', render: (e) => e._count.loginEmails },
      { key: 'cids', header: 'CIDs', className: 'text-center', render: (e) => e._count.accounts },
    ];
    if (canWrite) {
      base.push({
        key: 'actions',
        header: 'Actions',
        render: (e) => (
          <div className="flex gap-1">
            {canDelete && e.status === 'ACTIVE' && (
              <button
                className="lp-btn"
                style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }}
                onClick={() => onDisable(e)}
              >
                Disable
              </button>
            )}
            {e.status !== 'ACTIVE' && (
              <button
                className="lp-btn"
                style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-pos)' }}
                onClick={() => onUpdate(e, { status: 'ACTIVE' })}
              >
                Active
              </button>
            )}
          </div>
        ),
      });
    }
    return base;
  }, [departments, canWrite, canDelete, onUpdate, onDisable]);

  return (
    <DataTable
      columns={cols}
      rows={employees}
      getRowKey={(e) => e.id}
      emptyState={<p className="text-center text-secondary">Chưa có employee.</p>}
    />
  );
}
