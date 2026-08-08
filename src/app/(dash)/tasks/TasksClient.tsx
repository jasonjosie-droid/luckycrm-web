'use client';

import { useState } from 'react';

type Task = {
  id: number; title: string; description: string | null;
  status: string; priority: string;
  assignedEmployeeId: number | null;
  assignedEmployee: { name: string } | null;
  relatedCid: string | null;
  dueDate: string | null;
  completedAt: string | Date | null;
};
type Employee = { id: number; name: string };

const STATUS = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELED'];
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const STATUS_LABEL: Record<string, string> = { TODO: 'TODO', IN_PROGRESS: 'In progress', DONE: 'Done', CANCELED: 'Canceled' };

function statusColor(s: string) {
  if (s === 'DONE') return { bg: 'var(--status-good-bg)', fg: 'var(--badge-good-bg)' };
  if (s === 'CANCELED') return { bg: 'var(--surface-raised)', fg: 'var(--text-secondary)' };
  if (s === 'IN_PROGRESS') return { bg: '#fff', fg: '#111' };
  return { bg: 'var(--status-bad-bg)', fg: 'var(--badge-bad-bg)' };
}
function priorityColor(p: string) {
  if (p === 'URGENT' || p === 'HIGH') return 'var(--badge-bad-bg)';
  if (p === 'MEDIUM') return '#111';
  return 'var(--text-secondary)';
}

export default function TasksClient({ initial, employees, canWrite, isAdmin, countMap, sp }: {
  initial: Task[]; employees: Employee[]; canWrite: boolean; isAdmin: boolean;
  countMap: Record<string, number>; sp: { status?: string; employee?: string };
}) {
  const [tasks, setTasks] = useState(initial);
  const [form, setForm] = useState({ title: '', priority: 'MEDIUM', assignedEmployeeId: '', relatedCid: '', dueDate: '' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function add() {
    if (!form.title) { setMsg({ text: 'Thiếu title', ok: false }); return; }
    const res = await fetch('/api/tasks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: form.title,
        priority: form.priority,
        assignedEmployeeId: form.assignedEmployeeId ? Number(form.assignedEmployeeId) : null,
        relatedCid: form.relatedCid || null,
        dueDate: form.dueDate || null,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      const owner = employees.find((e) => e.id === Number(form.assignedEmployeeId));
      setTasks([{ ...json.task, assignedEmployee: owner ? { name: owner.name } : null }, ...tasks]);
      setForm({ title: '', priority: 'MEDIUM', assignedEmployeeId: '', relatedCid: '', dueDate: '' });
      setMsg({ text: 'Đã tạo', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function update(t: Task, patch: Partial<Task>) {
    const res = await fetch(`/api/tasks/${t.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const next = { ...t, ...patch } as Task;
      if (patch.assignedEmployeeId !== undefined) {
        const owner = employees.find((e) => e.id === patch.assignedEmployeeId);
        next.assignedEmployee = owner ? { name: owner.name } : null;
      }
      if (patch.status === 'DONE' && !t.completedAt) next.completedAt = new Date().toISOString();
      if (patch.status && patch.status !== 'DONE') next.completedAt = null;
      setTasks(tasks.map((x) => (x.id === t.id ? next : x)));
    }
  }

  async function del(t: Task) {
    if (!confirm(`Xoá task "${t.title}"?`)) return;
    const res = await fetch(`/api/tasks/${t.id}`, { method: 'DELETE' });
    if (res.ok) setTasks(tasks.filter((x) => x.id !== t.id));
  }

  return (
    <>
      <div className="grid grid-cols-4 gap-2 mb-4">
        {STATUS.map((s) => {
          const c = statusColor(s);
          return (
            <a key={s} href={`/tasks?status=${s}`} className="card px-3 py-3 text-center hover:opacity-90" style={{ borderColor: sp.status === s ? c.fg : undefined }}>
              <div className="text-2xl font-bold font-mono" style={{ color: c.fg }}>{countMap[s] || 0}</div>
              <div className="text-xs muted">{STATUS_LABEL[s]}</div>
            </a>
          );
        })}
      </div>

      <form method="GET" className="card p-3 flex gap-2 items-center mb-4">
        <select name="status" defaultValue={sp.status || ''} className="lp-input" style={{ width: 180 }}>
          <option value="">All statuses</option>
          {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {isAdmin && (
          <select name="employee" defaultValue={sp.employee || ''} className="lp-input" style={{ width: 200 }}>
            <option value="">All assignees</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <button className="lp-btn lp-btn-primary">Lọc</button>
        <a href="/tasks" className="lp-btn flex items-center">Clear</a>
      </form>

      {canWrite && (
        <div className="card p-4 mb-4">
          <h2 className="font-semibold mb-2 text-sm">Tạo task mới</h2>
          <div className="grid grid-cols-5 gap-2">
            <input className="lp-input col-span-2" placeholder="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <select className="lp-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {PRIORITY.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <select className="lp-input" value={form.assignedEmployeeId} onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}>
              <option value="">Assign…</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input className="lp-input" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <input className="lp-input" placeholder="CID liên quan (vd 348-992-7562)" value={form.relatedCid} onChange={(e) => setForm({ ...form, relatedCid: e.target.value })} />
            <div className="flex gap-2 items-center">
              <button className="lp-btn lp-btn-primary" onClick={add}>Tạo task</button>
              {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
            </div>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead><tr><th>Status</th><th>Priority</th><th>Title</th><th>Assignee</th><th>CID</th><th>Due</th><th>Done at</th>{canWrite && <th>Actions</th>}</tr></thead>
          <tbody>
            {tasks.map((t) => {
              const sc = statusColor(t.status);
              return (
                <tr key={t.id}>
                  <td>
                    {canWrite ? (
                      <select className="lp-input" style={{ height: 28, padding: '0 6px', fontSize: 12, color: sc.fg, fontWeight: 600 }}
                        value={t.status} onChange={(e) => update(t, { status: e.target.value })}>
                        {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                    ) : <span style={{ color: sc.fg, fontWeight: 600 }}>{STATUS_LABEL[t.status]}</span>}
                  </td>
                  <td><span className="text-xs font-bold" style={{ color: priorityColor(t.priority) }}>{t.priority}</span></td>
                  <td>
                    <div className="font-medium">{t.title}</div>
                    {t.description && <div className="text-xs muted mt-0.5">{t.description}</div>}
                  </td>
                  <td>
                    {canWrite && isAdmin ? (
                      <select className="lp-input" style={{ height: 28, padding: '0 6px', fontSize: 12 }}
                        value={t.assignedEmployeeId || ''} onChange={(e) => update(t, { assignedEmployeeId: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">—</option>
                        {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                      </select>
                    ) : t.assignedEmployee?.name || '—'}
                  </td>
                  <td className="font-mono text-xs muted">{t.relatedCid || '—'}</td>
                  <td className="text-xs">{t.dueDate || '—'}</td>
                  <td className="text-xs muted">{t.completedAt ? new Date(t.completedAt).toLocaleDateString('vi-VN') : '—'}</td>
                  {canWrite && (
                    <td>
                      {isAdmin && <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(t)}>Xoá</button>}
                    </td>
                  )}
                </tr>
              );
            })}
            {tasks.length === 0 && <tr><td colSpan={canWrite ? 8 : 7} className="text-center muted py-8">Không có task phù hợp.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
