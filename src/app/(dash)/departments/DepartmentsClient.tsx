'use client';

import { useState } from 'react';

type Dept = {
  id: number; name: string; code: string; description: string | null;
  roleDefault: string; status: string;
  _count: { employees: number };
};

// K11 (V4): danh sách vai dẫn xuất từ role-rank.mjs.
import { ROLES_LADDER } from '@/lib/role-rank.mjs';
const ROLES = ROLES_LADDER;

export default function DepartmentsClient({ initial, canWrite }: { initial: Dept[]; canWrite: boolean }) {
  const [departments, setDepartments] = useState(initial);
  const [form, setForm] = useState({ code: '', name: '', description: '', roleDefault: 'STAFF' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function add() {
    if (!form.code || !form.name) { setMsg({ text: 'Code và Name bắt buộc', ok: false }); return; }
    const res = await fetch('/api/departments', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (res.ok) {
      setDepartments([...departments, { ...json.department, _count: { employees: 0 } }]);
      setForm({ code: '', name: '', description: '', roleDefault: 'STAFF' });
      setMsg({ text: 'Đã tạo', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function update(d: Dept, patch: Partial<Dept>) {
    const res = await fetch(`/api/departments/${d.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) setDepartments(departments.map((x) => (x.id === d.id ? { ...x, ...patch } : x)));
  }

  async function del(d: Dept) {
    if (!confirm(`Xoá department "${d.name}"? Mọi employee thuộc dept này sẽ bị bỏ gán.`)) return;
    const res = await fetch(`/api/departments/${d.id}`, { method: 'DELETE' });
    if (res.ok) setDepartments(departments.filter((x) => x.id !== d.id));
  }

  return (
    <>
      {canWrite && (
        <div className="card p-5 mb-6">
          <h2 className="font-semibold mb-3">Thêm department</h2>
          <div className="grid grid-cols-4 gap-2">
            <input className="lp-input" placeholder="Code (DEPT-X) *" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            <input className="lp-input" placeholder="Tên *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className="lp-input" value={form.roleDefault} onChange={(e) => setForm({ ...form, roleDefault: e.target.value })}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <input className="lp-input" placeholder="Mô tả" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex items-center gap-3 mt-3">
            <button className="lp-btn lp-btn-primary" onClick={add}>Thêm</button>
            {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead><tr><th>Code</th><th>Tên</th><th>Role default</th><th>Employees</th><th>Status</th>{canWrite && <th>Actions</th>}</tr></thead>
          <tbody>
            {departments.map((d) => (
              <tr key={d.id}>
                <td className="font-mono">{d.code}</td>
                <td className="font-medium">{d.name}</td>
                <td>
                  {canWrite ? (
                    <select className="lp-input" style={{ height: 28, padding: '0 6px', fontSize: 12 }}
                      value={d.roleDefault} onChange={(e) => update(d, { roleDefault: e.target.value })}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  ) : d.roleDefault}
                </td>
                <td className="text-center">{d._count.employees}</td>
                <td><span className="text-xs font-semibold" style={{ color: d.status === 'ACTIVE' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{d.status}</span></td>
                {canWrite && (
                  <td>
                    <div className="flex gap-1">
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                        onClick={() => update(d, { status: d.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}>
                        {d.status === 'ACTIVE' ? 'Disable' : 'Active'}
                      </button>
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(d)}>Xoá</button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {departments.length === 0 && <tr><td colSpan={canWrite ? 6 : 5} className="text-center muted py-8">Chưa có department.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
