'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
// K11 (V4): danh sách vai dẫn xuất từ role-rank.mjs — không chép tay, không ràng tên cũ.
import { ROLES_LADDER } from '@/lib/role-rank.mjs';
// K5c V2β-1 · DataTable adoption (opportunistic 3/3 per §MASTER decisions #2 · verdict 0a8259a4)
import DataTable, { type Column } from '@/components/skin/DataTable';

type User = { id: number; email: string; name: string; role: string; status: string; lastLoginAt: string | Date | null; employeeId: number | null };
type Employee = { id: number; name: string; email: string | null };

// K11 (V4): thang 3 bậc FOUNDER/LEADER/STAFF từ sidecar thuần.
const ROLES = ROLES_LADDER;

export default function UsersClient({ initial, employees, sessionRole, sessionUserId }: { initial: User[]; employees: Employee[]; sessionRole: string; sessionUserId: number }) {
  const [users, setUsers] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const isFounder = sessionRole === 'FOUNDER';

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
      {/* K13 · V8 (D122b · D99 vế 3) — MỘT CỬA "cho người này vào làm".
          Trước đây trang này tạo tài khoản kèm "đặt mật khẩu hộ" — bỏ (D122c).
          Đường mới: /workspaces gửi mail mời, người nhận tự đặt mật khẩu. */}
      <div className="card p-5 mb-6" style={{ borderLeft: '3px solid var(--badge-good-bg)' }}>
        <div className="font-semibold mb-1">Cần thêm người mới? → dùng cửa mời</div>
        <div className="text-sm muted mb-3">Vào <Link href="/workspaces" className="hover:underline" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>/workspaces</Link> → tạo <strong>invite link</strong> có gắn email. Người được mời tự đặt mật khẩu qua email — bạn không đặt mật khẩu hộ họ nữa (D122c).</div>
        <Link href="/workspaces" className="lp-btn lp-btn-primary inline-block text-sm">→ Đi đến /workspaces</Link>
        {employees.length > 0 && <div className="text-xs muted mt-3">Có <strong>{employees.length}</strong> hồ sơ nhân sự HR-only ở <Link href="/employees" className="hover:underline">/employees</Link>. Muốn nhân sự đó có tài khoản đăng nhập? Mời họ qua /workspaces với đúng email.</div>}
      </div>

      <UsersTable
        users={users}
        employees={employees}
        isFounder={isFounder}
        sessionUserId={sessionUserId}
        onUpdate={update}
        onDisable={disable}
      />
    </>
  );
}

function UsersTable({
  users,
  employees,
  isFounder,
  sessionUserId,
  onUpdate,
  onDisable,
}: {
  users: User[];
  employees: Employee[];
  isFounder: boolean;
  sessionUserId: number;
  onUpdate: (u: User, patch: Partial<User>) => void;
  onDisable: (u: User) => void;
}) {
  const cols: Column<User>[] = useMemo(() => [
    {
      key: 'email',
      header: 'Email',
      className: 'font-mono text-xs',
      render: (u) => u.email,
    },
    {
      key: 'name',
      header: 'Tên',
      className: 'font-medium',
      render: (u) => (
        <>
          {u.name}
          {u.id === sessionUserId && <span className="muted text-xs ml-1">(bạn)</span>}
        </>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => {
        const isSelf = u.id === sessionUserId;
        const editable = u.role !== 'FOUNDER' || isFounder;
        return (
          <select
            className="lp-input"
            style={{ height: 28, padding: '0 8px', fontSize: 12 }}
            value={u.role}
            disabled={!editable || isSelf}
            onChange={(e) => onUpdate(u, { role: e.target.value })}
          >
            {ROLES.filter((r) => isFounder || r !== 'FOUNDER').map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        );
      },
    },
    {
      key: 'employee',
      header: 'Employee',
      render: (u) => {
        const editable = u.role !== 'FOUNDER' || isFounder;
        return (
          <select
            className="lp-input"
            style={{ height: 28, padding: '0 8px', fontSize: 12 }}
            value={u.employeeId || ''}
            disabled={!editable}
            onChange={(e) => onUpdate(u, { employeeId: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">—</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <span
          className="text-xs font-semibold"
          style={{ color: u.status === 'ACTIVE' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}
        >
          {u.status}
        </span>
      ),
    },
    {
      key: 'lastLogin',
      header: 'Last login',
      className: 'text-xs muted',
      render: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('vi-VN') : '—'),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (u) => {
        const isSelf = u.id === sessionUserId;
        const editable = u.role !== 'FOUNDER' || isFounder;
        return (
          <>
            {editable && !isSelf && u.status === 'ACTIVE' && (
              <button
                className="lp-btn"
                style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }}
                onClick={() => onDisable(u)}
              >
                Vô hiệu hoá
              </button>
            )}
            {editable && u.status !== 'ACTIVE' && (
              <button
                className="lp-btn"
                style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-pos)' }}
                onClick={() => onUpdate(u, { status: 'ACTIVE' })}
              >
                Kích hoạt
              </button>
            )}
          </>
        );
      },
    },
  ], [employees, isFounder, sessionUserId, onUpdate, onDisable]);

  return (
    <DataTable
      columns={cols}
      rows={users}
      getRowKey={(u) => u.id}
    />
  );
}
