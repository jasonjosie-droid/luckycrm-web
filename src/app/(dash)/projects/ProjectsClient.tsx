'use client';

import { useState } from 'react';

type Project = {
  id: number; code: string; name: string; status: string; note: string | null;
  ownerEmployeeId: number | null;
  ownerEmployee: { name: string } | null;
  _count: { accounts: number };
};
type Employee = { id: number; name: string };

export default function ProjectsClient({ initial, employees, canWrite, canDelete }: { initial: Project[]; employees: Employee[]; canWrite: boolean; canDelete: boolean }) {
  const [projects, setProjects] = useState(initial);
  const [form, setForm] = useState({ code: '', name: '', ownerEmployeeId: '' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function add() {
    if (!form.code || !form.name) { setMsg({ text: 'Code và Name bắt buộc', ok: false }); return; }
    const res = await fetch('/api/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, ownerEmployeeId: form.ownerEmployeeId ? Number(form.ownerEmployeeId) : null }),
    });
    const json = await res.json();
    if (res.ok) {
      const owner = employees.find((e) => e.id === Number(form.ownerEmployeeId));
      setProjects([...projects, { ...json.project, ownerEmployee: owner ? { name: owner.name } : null, _count: { accounts: 0 } }]);
      setForm({ code: '', name: '', ownerEmployeeId: '' });
      setMsg({ text: 'Đã tạo', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function update(p: Project, patch: Partial<Project>) {
    const res = await fetch(`/api/projects/${p.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) setProjects(projects.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
  }

  async function disable(p: Project) {
    if (!confirm(`Disable project ${p.code}?`)) return;
    const res = await fetch(`/api/projects/${p.id}`, { method: 'DELETE' });
    if (res.ok) setProjects(projects.map((x) => (x.id === p.id ? { ...x, status: 'DISABLED' } : x)));
  }

  return (
    <>
      {canWrite && (
        <div className="card p-5 mb-6">
          <h2 className="font-semibold mb-3">Thêm project</h2>
          <div className="grid grid-cols-3 gap-2">
            <input className="lp-input" placeholder="Code (PRJ-X) *" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            <input className="lp-input" placeholder="Tên *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className="lp-input" value={form.ownerEmployeeId} onChange={(e) => setForm({ ...form, ownerEmployeeId: e.target.value })}>
              <option value="">Chọn owner…</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-3 mt-3">
            <button className="lp-btn lp-btn-primary" onClick={add}>Thêm</button>
            {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead><tr><th>Code</th><th>Tên</th><th>Owner</th><th>CIDs</th><th>Status</th>{canWrite && <th>Actions</th>}</tr></thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td className="font-mono">{p.code}</td>
                <td className="font-medium">{p.name}</td>
                <td>
                  {canWrite ? (
                    <select className="lp-input" style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                      value={p.ownerEmployeeId || ''} onChange={(e) => update(p, { ownerEmployeeId: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">—</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  ) : p.ownerEmployee?.name || '—'}
                </td>
                <td className="text-center">{p._count.accounts}</td>
                <td><span className="text-xs font-semibold" style={{ color: p.status === 'ACTIVE' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{p.status}</span></td>
                {canWrite && (
                  <td>
                    <div className="flex gap-1">
                      {canDelete && p.status === 'ACTIVE' &&
                        <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => disable(p)}>Disable</button>}
                      {p.status !== 'ACTIVE' &&
                        <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-pos)' }} onClick={() => update(p, { status: 'ACTIVE' })}>Active</button>}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {projects.length === 0 && <tr><td colSpan={canWrite ? 6 : 5} className="text-center muted py-8">Chưa có project.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
