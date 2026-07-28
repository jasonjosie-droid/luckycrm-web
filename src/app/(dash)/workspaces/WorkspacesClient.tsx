'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

type Membership = { role: string; isDefault: boolean; workspace: { id: number; slug: string; name: string } };
type Member = { id: number; role: string; user: { id: number; email: string; name: string; role: string; status: string } };

export default function WorkspacesClient({ activeId, memberships, canCreate, currentUserId }: { activeId: number | null; memberships: Membership[]; canCreate: boolean; currentUserId: number }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<number | null>(activeId);
  const [members, setMembers] = useState<Member[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (selected) loadMembers(selected); }, [selected]);

  async function loadMembers(id: number) {
    const res = await fetch(`/api/workspaces/${id}/members`);
    if (!res.ok) return;
    const j = await res.json();
    setMembers(j.items || []);
    setCanManage(!!j.canManage);
  }

  async function create() {
    if (!name.trim()) { setMsg({ text: 'Nhập tên workspace', ok: false }); return; }
    setBusy(true); setMsg(null);
    const res = await fetch('/api/workspaces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setMsg({ text: `✓ Đã tạo "${j.workspace.name}"`, ok: true }); setName(''); router.refresh(); }
    else setMsg({ text: j.error || 'Fail', ok: false });
  }

  async function switchTo(id: number) {
    setBusy(true);
    await fetch('/api/workspaces/switch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId: id }) });
    setBusy(false);
    window.location.reload();
  }

  async function invite() {
    if (!selected || !inviteEmail.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/workspaces/${selected}/members`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setMsg({ text: `✓ Đã invite ${inviteEmail}`, ok: true }); setInviteEmail(''); loadMembers(selected); }
    else setMsg({ text: j.error || 'Fail', ok: false });
  }

  async function removeMember(userId: number) {
    if (!selected || !confirm('Xoá member khỏi workspace?')) return;
    setBusy(true);
    const res = await fetch(`/api/workspaces/${selected}/members`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    setBusy(false);
    if (res.ok) { loadMembers(selected); }
    else { const j = await res.json(); setMsg({ text: j.error || 'Fail', ok: false }); }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div>
        <div className="card overflow-hidden mb-4">
          <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border)' }}>My workspaces ({memberships.length})</div>
          <table className="lp-table">
            <thead><tr><th></th><th>Name</th><th>Role</th><th>Actions</th></tr></thead>
            <tbody>
              {memberships.map((m) => (
                <tr key={m.workspace.id} onClick={() => setSelected(m.workspace.id)} style={{ cursor: 'pointer', background: selected === m.workspace.id ? 'var(--surface)' : undefined }}>
                  <td><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 999, background: m.workspace.id === activeId ? '#16a34a' : 'var(--border)' }} /></td>
                  <td className="font-medium">{m.workspace.name}<div className="text-xs muted">{m.workspace.slug}</div></td>
                  <td className="text-xs">{m.role}{m.isDefault && ' · default'}</td>
                  <td>{m.workspace.id !== activeId && <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={(e) => { e.stopPropagation(); switchTo(m.workspace.id); }} disabled={busy}>Switch</button>}</td>
                </tr>
              ))}
              {memberships.length === 0 && <tr><td colSpan={4} className="text-center muted py-8">Bạn chưa là member workspace nào.</td></tr>}
            </tbody>
          </table>
        </div>

        {canCreate && (
          <div className="card p-4">
            <div className="font-semibold mb-2 text-sm">Tạo workspace mới</div>
            <div className="flex gap-2">
              <input className="lp-input flex-1" placeholder="Ví dụ: Acme Media Group" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="lp-btn lp-btn-primary" onClick={create} disabled={busy}>Tạo</button>
            </div>
            <div className="text-xs muted mt-2">Chỉ role OWNER (system-wide) mới tạo được workspace mới.</div>
          </div>
        )}
      </div>

      <div>
        {selected ? (
          <div className="card overflow-hidden">
            <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border)' }}>
              Members ({members.length}) {canManage && <span className="text-xs muted font-normal">— bạn quản lý được workspace này</span>}
            </div>
            <table className="lp-table">
              <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="text-xs">{m.user.email}</td>
                    <td className="text-xs">{m.user.name}</td>
                    <td className="text-xs font-mono">{m.role}</td>
                    <td className="text-xs muted">{m.user.status}</td>
                    <td>{canManage && m.user.id !== currentUserId && <button className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11, color: '#dc2626' }} onClick={() => removeMember(m.user.id)}>Xoá</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {canManage && (
              <div style={{ borderTop: '1px solid var(--border)', padding: 12 }}>
                <div className="text-xs muted mb-2">Invite member (user phải đã có account trong hệ thống):</div>
                <div className="flex gap-2">
                  <input className="lp-input flex-1" placeholder="user@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
                  <select className="lp-input" style={{ width: 130 }} value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    <option value="MEMBER">MEMBER</option>
                    <option value="MANAGER">MANAGER</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="OWNER">OWNER</option>
                    <option value="VIEWER">VIEWER</option>
                  </select>
                  <button className="lp-btn" onClick={invite} disabled={busy}>Invite</button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="card p-8 text-center muted text-sm">Chọn 1 workspace bên trái để xem members.</div>
        )}
      </div>

      {msg && <div className="lg:col-span-2 card-soft p-3 text-sm" style={{ color: msg.ok ? '#16a34a' : '#dc2626' }}>{msg.text}</div>}
    </div>
  );
}
