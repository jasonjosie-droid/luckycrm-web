'use client';

import { useState } from 'react';
// K11 (V4): danh sách vai dẫn xuất từ role-rank.mjs — không chép tay, không ràng tên cũ.
import { ROLES_LADDER } from '@/lib/role-rank.mjs';

type User = { id: number; email: string; name: string; role: string; status: string; lastLoginAt: string | Date | null; employeeId: number | null };
type Employee = { id: number; name: string; email: string | null };

// K11 (V4): thang 3 bậc FOUNDER/LEADER/STAFF từ sidecar thuần.
const ROLES = ROLES_LADDER;

export default function UsersClient({ initial, employees, sessionRole, sessionUserId }: { initial: User[]; employees: Employee[]; sessionRole: string; sessionUserId: number }) {
  const [users, setUsers] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'STAFF', employeeId: '' });
  const isFounder = sessionRole === 'FOUNDER';

  async function add() {
    if (!form.email || !form.password || !form.name) { setMsg({ text: 'Thiếu trường', ok: false }); return; }
    const res = await fetch('/api/users', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, employeeId: form.employeeId ? Number(form.employeeId) : null }),
    });
    const json = await res.json();
    if (res.ok) {
      setUsers([...users, { ...json.user, status: 'ACTIVE', lastLoginAt: null, employeeId: form.employeeId ? Number(form.employeeId) : null }]);
      setForm({ email: '', name: '', password: '', role: 'STAFF', employeeId: '' });
      setMsg({ text: 'Đã tạo', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function update(u: User, patch: Partial<User> & { password?: string }) {
    const res = await fetch(`/api/users/${u.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (res.ok) {
      setUsers(users.map((x) => (x.id === u.id ? { ...x, ...patch } : x)));
      setMsg({ text: 'Đã cập nhật', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function disable(u: User) {
    if (!confirm(`Vô hiệu hoá ${u.email}?`)) return;
    const res = await fetch(`/api/users/${u.id}`, { method: 'DELETE' });
    if (res.ok) {
      setUsers(users.map((x) => (x.id === u.id ? { ...x, status: 'DISABLED' } : x)));
    } else setMsg({ text: (await res.json()).error || 'Lỗi', ok: false });
  }

  return (
    <>
      <div className="card p-5 mb-6">
        <h2 className="font-semibold mb-3">Tạo user mới</h2>
        <div className="grid grid-cols-5 gap-2">
          <input className="lp-input" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="lp-input" placeholder="Tên" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="lp-input" placeholder="Mật khẩu" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="lp-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.filter((r) => isFounder || r !== 'FOUNDER').map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select className="lp-input" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
            <option value="">(Không gán employee)</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-3 mt-3">
          <button className="lp-btn lp-btn-primary" onClick={add}>Tạo user</button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead><tr><th>Email</th><th>Tên</th><th>Role</th><th>Employee</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
          <tbody>
            {users.map((u) => {
              const isSelf = u.id === sessionUserId;
              const isFounderTarget = u.role === 'FOUNDER';
              const editable = !isFounderTarget || isFounder;
              return (
                <tr key={u.id}>
                  <td className="font-mono text-xs">{u.email}</td>
                  <td className="font-medium">{u.name}{isSelf && <span className="muted text-xs ml-1">(bạn)</span>}</td>
                  <td>
                    <select className="lp-input" style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                      value={u.role} disabled={!editable || isSelf}
                      onChange={(e) => update(u, { role: e.target.value })}>
                      {ROLES.filter((r) => isFounder || r !== 'FOUNDER').map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td>
                    <select className="lp-input" style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                      value={u.employeeId || ''} disabled={!editable}
                      onChange={(e) => update(u, { employeeId: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">—</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </td>
                  <td><span className="text-xs font-semibold" style={{ color: u.status === 'ACTIVE' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{u.status}</span></td>
                  <td className="text-xs muted">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('vi-VN') : '—'}</td>
                  <td>
                    {editable && !isSelf && u.status === 'ACTIVE' &&
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => disable(u)}>Vô hiệu hoá</button>}
                    {editable && u.status !== 'ACTIVE' &&
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-pos)' }} onClick={() => update(u, { status: 'ACTIVE' })}>Kích hoạt</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
