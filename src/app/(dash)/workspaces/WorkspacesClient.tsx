'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/shell/icons';
import { allowedInviteTargets } from '@/lib/invite-ladder.mjs';

type Membership = { role: string; isDefault: boolean; workspace: { id: number; slug: string; name: string } };
type Member = {
  id: number;
  role: string;
  canViewTeam: boolean;
  jobTitleId: number | null; // K7a-v2 · V6 (D100b) — chức vụ đọc từ Taxonomy kind='JOB_TITLE'
  user: { id: number; email: string; name: string; role: string; status: string };
};
type JobTitle = { id: number; value: string; workspaceId: number | null };
type Invite = {
  code: string; invitedRole: string; maxUses: number; usedCount: number;
  expiresAt: string; revokedAt: string | null; createdAt: string;
  invitedBy: { id: number; name: string; email: string };
};
type AllWorkspace = { id: number; slug: string; name: string; status: string; createdAt: string; memberCount: number };
type LppToken = {
  id: number; tokenPrefix: string; label: string | null;
  lastUsedAt: string | null; ipLastSeen: string | null; usageCount: number;
  revokedAt: string | null; createdAt: string;
};

export default function WorkspacesClient({
  activeId, memberships, allWorkspaces = [], isElevated = false, canCreate, currentUserId,
}: {
  activeId: number | null;
  memberships: Membership[];
  allWorkspaces?: AllWorkspace[];
  isElevated?: boolean;
  canCreate: boolean;
  currentUserId: number;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<number | null>(activeId);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [canManage, setCanManage] = useState(false);
  // K13 · V6 — vai người đang xem trong workspace hiện tại (SYSTEM bypass = 'FOUNDER').
  const [myRoleInWs, setMyRoleInWs] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('STAFF');
  const [newInviteRole, setNewInviteRole] = useState('STAFF');
  const [newInviteMaxUses, setNewInviteMaxUses] = useState(1);
  const [newInviteTtlDays, setNewInviteTtlDays] = useState(14);
  // K13 · V5 · V9 — email cho invite (tuỳ chọn) + chế độ mời (V4).
  const [newInviteEmail, setNewInviteEmail] = useState('');
  const [newInviteWsMode, setNewInviteWsMode] = useState<'this-ws' | 'new-ws'>('this-ws');
  const [lppTokens, setLppTokens] = useState<LppToken[]>([]);
  const [newTokenLabel, setNewTokenLabel] = useState('');
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // K7a-v2 · V6 (D100b) — chức vụ dropdown (Taxonomy kind='JOB_TITLE').
  const [jobTitles, setJobTitles] = useState<JobTitle[]>([]);

  useEffect(() => { if (selected) { loadMembers(selected); loadInvites(selected); loadLppTokens(selected); } }, [selected]);
  useEffect(() => { loadJobTitles(); }, []);

  async function loadJobTitles() {
    const res = await fetch('/api/admin/taxonomy?kind=JOB_TITLE');
    if (!res.ok) return;
    const j = await res.json();
    if (j.ok) setJobTitles((j.rows as Array<{ id: number; value: string; workspaceId: number | null; active: boolean }>).filter((r) => r.active));
  }

  async function loadMembers(id: number) {
    const res = await fetch(`/api/workspaces/${id}/members`);
    if (!res.ok) return;
    const j = await res.json();
    setMembers(j.items || []);
    setCanManage(!!j.canManage);
    setMyRoleInWs(j.myRoleInWs || null); // K13 · V6
  }

  async function loadInvites(id: number) {
    const res = await fetch(`/api/workspaces/${id}/invites`);
    if (!res.ok) { setInvites([]); return; }
    const j = await res.json();
    setInvites(j.items || []);
  }

  async function createInvite() {
    if (!selected) return;
    setBusy(true); setMsg(null);
    const payload: Record<string, unknown> = {
      invitedRole: newInviteRole,
      maxUses: newInviteMaxUses,
      ttlDays: newInviteTtlDays,
    };
    // K13 · V5 — email tuỳ chọn (rỗng ⇒ mã chuyển tay giữ hành vi cũ).
    const em = newInviteEmail.trim();
    if (em) payload.email = em;
    // K13 · V4 — chế độ mời không gắn nhóm (chỉ hợp lệ khi bậc = FOUNDER).
    if (newInviteWsMode === 'new-ws') payload.workspaceMode = 'new-ws';
    const res = await fetch(`/api/workspaces/${selected}/invites`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) {
      // K13 · V5 — báo trạng thái gửi mail để user biết có phải copy link tay hay không.
      const emailNote = em
        ? (j.emailSent ? ` · đã gửi mail tới ${em}` : ` · CHƯA gửi được mail (${j.emailError || 'unknown'}) — copy link ở dưới`)
        : '';
      setMsg({ text: 'Đã tạo invite.' + emailNote, ok: true });
      setNewInviteEmail('');
      loadInvites(selected);
    } else {
      setMsg({ text: j.error || 'Fail', ok: false });
    }
  }

  async function revokeInvite(code: string) {
    if (!selected || !confirm('Thu hồi invite? Link sẽ ngừng hoạt động ngay.')) return;
    setBusy(true);
    const res = await fetch(`/api/invites/${code}`, { method: 'DELETE' });
    setBusy(false);
    if (res.ok) { loadInvites(selected); setMsg({ text: 'Đã thu hồi.', ok: true }); }
    else { const j = await res.json(); setMsg({ text: j.error || 'Fail', ok: false }); }
  }

  function copyInviteLink(code: string) {
    const url = `${window.location.origin}/invite/${code}`;
    navigator.clipboard.writeText(url).then(() => setMsg({ text: `Đã copy: ${url}`, ok: true }));
  }

  function inviteStatus(inv: Invite): { label: string; color: string } {
    if (inv.revokedAt) return { label: 'REVOKED', color: 'var(--data-neg)' };
    if (new Date(inv.expiresAt) < new Date()) return { label: 'EXPIRED', color: 'var(--text-secondary)' };
    if (inv.usedCount >= inv.maxUses) return { label: 'EXHAUSTED', color: 'var(--text-secondary)' };
    return { label: 'ACTIVE', color: 'var(--data-pos)' };
  }

  async function loadLppTokens(id: number) {
    const res = await fetch(`/api/workspaces/${id}/lpp-tokens`);
    if (!res.ok) { setLppTokens([]); return; }
    const j = await res.json();
    setLppTokens(j.items || []);
  }

  async function createLppToken() {
    if (!selected) return;
    setBusy(true); setMsg(null); setNewlyCreatedToken(null);
    const res = await fetch(`/api/workspaces/${selected}/lpp-tokens`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: newTokenLabel || null }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) {
      setNewlyCreatedToken(j.token); // plaintext, SHOW 1 LẦN
      setNewTokenLabel('');
      loadLppTokens(selected);
    } else {
      setMsg({ text: j.error || 'Fail', ok: false });
    }
  }

  async function revokeLppToken(tokenId: number) {
    if (!confirm('Revoke LPP token? LPP client dùng token này sẽ ngừng sync.')) return;
    setBusy(true);
    const res = await fetch(`/api/lpp-tokens/${tokenId}`, { method: 'DELETE' });
    setBusy(false);
    if (res.ok && selected) { loadLppTokens(selected); setMsg({ text: 'Đã revoke.', ok: true }); }
    else { const j = await res.json(); setMsg({ text: j.error || 'Fail', ok: false }); }
  }

  function copyToken(t: string) {
    navigator.clipboard.writeText(t).then(() => setMsg({ text: 'Đã copy token vào clipboard.', ok: true }));
  }

  async function create() {
    if (!name.trim()) { setMsg({ text: 'Nhập tên workspace', ok: false }); return; }
    setBusy(true); setMsg(null);
    const res = await fetch('/api/workspaces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setMsg({ text: `Đã tạo "${j.workspace.name}"`, ok: true }); setName(''); router.refresh(); }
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
    if (res.ok) { setMsg({ text: `Đã invite ${inviteEmail}`, ok: true }); setInviteEmail(''); loadMembers(selected); }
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

  async function toggleCanViewTeam(userId: number, next: boolean) {
    if (!selected) return;
    setBusy(true);
    const res = await fetch(`/api/workspaces/${selected}/members`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, canViewTeam: next }),
    });
    setBusy(false);
    if (res.ok) loadMembers(selected);
    else { const j = await res.json(); setMsg({ text: j.error || 'Fail', ok: false }); }
  }

  // K7a-v2 · V6 (D100b) — gán chức vụ (Taxonomy kind='JOB_TITLE'). Chấp nhận null để bỏ (D95).
  async function changeJobTitle(userId: number, jobTitleId: number | null) {
    if (!selected) return;
    setBusy(true);
    const res = await fetch(`/api/workspaces/${selected}/members`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, jobTitleId }),
    });
    setBusy(false);
    if (res.ok) loadMembers(selected);
    else { const j = await res.json(); setMsg({ text: j.error || 'Fail', ok: false }); }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div>
        <div className="card overflow-hidden mb-4">
          <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)' }}>My workspaces ({memberships.length})</div>
          <table className="lp-table">
            <thead><tr><th></th><th>Tên</th><th>Vai trò</th><th>Hành động</th></tr></thead>
            <tbody>
              {memberships.map((m) => (
                <tr key={m.workspace.id} onClick={() => setSelected(m.workspace.id)} style={{ cursor: 'pointer', background: selected === m.workspace.id ? 'var(--surface)' : undefined }}>
                  <td><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 999, background: m.workspace.id === activeId ? 'var(--badge-good-bg)' : 'var(--border-decorative)' }} /></td>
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
            <div className="text-xs muted mt-2">Bạn sẽ là FOUNDER của workspace vừa tạo.</div>
          </div>
        )}

        {isElevated && allWorkspaces.length > 0 && (
          <div className="card overflow-hidden mt-4">
            <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Icon name="verified_user" size={14} /> All workspaces (SYSTEM view) — {allWorkspaces.length}
            </div>
            <table className="lp-table">
              <thead><tr><th>Tên</th><th>Slug</th><th>Thành viên</th><th>Trạng thái</th><th>Tạo lúc</th><th>Hành động</th></tr></thead>
              <tbody>
                {allWorkspaces.map((ws) => {
                  const isMember = memberships.some((m) => m.workspace.id === ws.id);
                  return (
                    <tr key={ws.id} onClick={() => setSelected(ws.id)} style={{ cursor: 'pointer', background: selected === ws.id ? 'var(--surface)' : undefined }}>
                      <td className="font-medium">{ws.name}</td>
                      <td className="text-xs font-mono muted">{ws.slug}</td>
                      <td className="text-xs">{ws.memberCount}</td>
                      <td className="text-xs">{ws.status}</td>
                      <td className="text-xs muted">{new Date(ws.createdAt).toLocaleDateString('vi-VN')}</td>
                      <td>
                        {!isMember && ws.id !== activeId && (
                          <button className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }} onClick={(e) => { e.stopPropagation(); switchTo(ws.id); }} disabled={busy} title="Xem workspace này (SYSTEM bypass)">
                            Xem
                          </button>
                        )}
                        {ws.id === activeId && <span className="text-xs muted">active</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="text-xs muted p-2" style={{ borderTop: '1px solid var(--border-decorative)' }}>SYSTEM thấy tất cả workspaces trong hệ thống. Owner khác không thấy list này.</div>
          </div>
        )}
      </div>

      <div>
        {selected ? (
          <div className="card overflow-hidden">
            <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              Members ({members.length}) {canManage && <span className="text-xs muted font-normal">— bạn quản lý được workspace này</span>}
            </div>
            <table className="lp-table">
              <thead><tr><th>Email</th><th>Tên</th><th>Vai trò</th><th>Chức vụ</th><th>Xem đội</th><th>Trạng thái</th><th>Hành động</th></tr></thead>
              <tbody>
                {members.map((m) => {
                  const isFounderOrLeader = m.role === 'FOUNDER' || m.role === 'LEADER';
                  return (
                    <tr key={m.id}>
                      <td className="text-xs">{m.user.email}</td>
                      <td className="text-xs">{m.user.name}</td>
                      <td className="text-xs font-mono">{m.role}</td>
                      <td className="text-xs">
                        {canManage ? (
                          <select
                            className="lp-input"
                            style={{ height: 24, padding: '0 4px', fontSize: 11, maxWidth: 160 }}
                            value={m.jobTitleId ?? ''}
                            onChange={(e) => changeJobTitle(m.user.id, e.target.value === '' ? null : Number(e.target.value))}
                            disabled={busy}
                            title="Chức vụ (D93·D95 · Taxonomy kind=JOB_TITLE · không quyết định quyền)"
                          >
                            <option value="">— (chưa gán) —</option>
                            {jobTitles.map((jt) => (
                              <option key={jt.id} value={jt.id}>{jt.value}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="muted">{jobTitles.find((jt) => jt.id === m.jobTitleId)?.value ?? '—'}</span>
                        )}
                      </td>
                      <td className="text-xs">
                        {isFounderOrLeader ? (
                          <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>auto <Icon name="check" size={11} /></span>
                        ) : canManage ? (
                          <label style={{ cursor: 'pointer' }}>
                            <input type="checkbox" className="lp-checkbox" checked={!!m.canViewTeam} onChange={(e) => toggleCanViewTeam(m.user.id, e.target.checked)} disabled={busy} />
                            <span className="ml-1">{m.canViewTeam ? 'ON' : 'OFF'}</span>
                          </label>
                        ) : (
                          <span className="muted">{m.canViewTeam ? 'ON' : 'OFF'}</span>
                        )}
                      </td>
                      <td className="text-xs muted">{m.user.status}</td>
                      <td>{canManage && m.user.id !== currentUserId && <button className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => removeMember(m.user.id)}>Xoá</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {/* K13 · V6 (D121a) — STAFF hoặc vai không hợp lệ ⇒ ẩn khu "Add trực tiếp". */}
            {canManage && allowedInviteTargets(myRoleInWs || '').length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-decorative)', padding: 12 }}>
                <div className="text-xs muted mb-2">Add trực tiếp (user phải đã có account):</div>
                <div className="flex gap-2">
                  <input className="lp-input flex-1" placeholder="user@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
                  <select className="lp-input" style={{ width: 130 }} value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    {/* K13 · V6 — lọc theo canInviteRole của vai đang xem, không hardcode. */}
                    {allowedInviteTargets(myRoleInWs || '').map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <button className="lp-btn" onClick={invite} disabled={busy}>Add</button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="card p-8 text-center muted text-sm">Chọn 1 workspace bên trái để xem members.</div>
        )}

        {selected && (
          <div className="card overflow-hidden mt-4">
            <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Icon name="key" size={14} /> LPP tokens của tôi ({lppTokens.filter((t) => !t.revokedAt).length} active)
            </div>
            <div style={{ padding: 12, borderBottom: '1px solid var(--border-decorative)' }}>
              <div className="text-xs muted mb-2">Tạo token mới để paste vào <code className="font-mono">config.js</code> của LPP Extension:</div>
              <div className="flex gap-2">
                <input className="lp-input flex-1" placeholder="Label (vd: 'Antidetect batch 1')" value={newTokenLabel} onChange={(e) => setNewTokenLabel(e.target.value)} maxLength={60} />
                <button className="lp-btn lp-btn-primary" onClick={createLppToken} disabled={busy}>Tạo token</button>
              </div>
              {newlyCreatedToken && (
                <div className="mt-3 p-3" style={{ background: 'var(--status-warn-bg)', border: '1px solid var(--badge-warn-bg)', borderRadius: 6 }}>
                  <div className="text-xs font-semibold mb-1" style={{ color: 'var(--status-warn-fg)', display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="warning" size={12} /> Token plaintext — SHOW 1 LẦN, copy ngay:</div>
                  <code className="text-xs font-mono block break-all" style={{ background: 'var(--surface-panel)', padding: 8, borderRadius: 4 }}>{newlyCreatedToken}</code>
                  <div className="flex gap-2 mt-2">
                    <button className="lp-btn" style={{ height: 26, fontSize: 11 }} onClick={() => copyToken(newlyCreatedToken)}>Copy</button>
                    <button className="lp-btn" style={{ height: 26, fontSize: 11 }} onClick={() => setNewlyCreatedToken(null)}>Đã lưu, ẩn</button>
                  </div>
                </div>
              )}
            </div>
            <table className="lp-table">
              <thead><tr><th>Prefix</th><th>Label</th><th>Last used</th><th>Usage</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {lppTokens.map((t) => {
                  const revoked = !!t.revokedAt;
                  return (
                    <tr key={t.id}>
                      <td className="text-xs font-mono">{t.tokenPrefix}…</td>
                      <td className="text-xs">{t.label || <span className="muted">—</span>}</td>
                      <td className="text-xs muted">{t.lastUsedAt ? new Date(t.lastUsedAt).toLocaleString('vi-VN') : 'never'}</td>
                      <td className="text-xs">{t.usageCount}</td>
                      <td className="text-xs font-semibold" style={{ color: revoked ? 'var(--badge-bad-bg)' : 'var(--badge-good-bg)' }}>{revoked ? 'REVOKED' : 'ACTIVE'}</td>
                      <td>{!revoked && <button className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => revokeLppToken(t.id)}>Revoke</button>}</td>
                    </tr>
                  );
                })}
                {lppTokens.length === 0 && <tr><td colSpan={6} className="text-center muted py-6 text-xs">Chưa có token nào.</td></tr>}
              </tbody>
            </table>
            <div className="text-xs muted p-2" style={{ borderTop: '1px solid var(--border-decorative)' }}>1 token = 1 workspace. LPP sync với token này sẽ tag data vào workspace hiện tại.</div>
          </div>
        )}

        {/* K13 · V6 (D121a) — STAFF không thấy khu vực mời. */}
        {selected && canManage && allowedInviteTargets(myRoleInWs || '').length > 0 && (
          <div className="card overflow-hidden mt-4">
            <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              Invite links ({invites.length})
            </div>
            <div style={{ padding: 12, borderBottom: '1px solid var(--border-decorative)' }}>
              <div className="text-xs muted mb-2">Tạo invite link mới. Nhập email → hệ thống gửi mail tự động; để trống → chỉ sinh mã copy tay.</div>
              <div className="flex gap-2 flex-wrap items-center">
                <input className="lp-input" style={{ flex: '1 1 200px', minWidth: 180 }} type="email" placeholder="Email (tuỳ chọn)" value={newInviteEmail} onChange={(e) => setNewInviteEmail(e.target.value)} />
                <select className="lp-input" style={{ width: 110 }} value={newInviteRole} onChange={(e) => setNewInviteRole(e.target.value)}>
                  {/* K13 · V6 — lọc theo canInviteRole. */}
                  {allowedInviteTargets(myRoleInWs || '').map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                {/* K13 · V4 (D121c) — chế độ mời không gắn nhóm chỉ hợp lệ khi role = FOUNDER. */}
                <select className="lp-input" style={{ width: 170 }} value={newInviteWsMode} onChange={(e) => setNewInviteWsMode(e.target.value as 'this-ws' | 'new-ws')} disabled={newInviteRole !== 'FOUNDER'} title={newInviteRole !== 'FOUNDER' ? 'Chỉ mời FOUNDER mới cho tự mở nhóm' : ''}>
                  <option value="this-ws">Vào nhóm này</option>
                  <option value="new-ws">Tự mở nhóm riêng</option>
                </select>
                <input className="lp-input" style={{ width: 80 }} type="number" min={1} max={100} value={newInviteMaxUses} onChange={(e) => setNewInviteMaxUses(Number(e.target.value) || 1)} title="Số lượt dùng" />
                <input className="lp-input" style={{ width: 80 }} type="number" min={1} max={90} value={newInviteTtlDays} onChange={(e) => setNewInviteTtlDays(Number(e.target.value) || 14)} title="Số ngày valid" />
                <button className="lp-btn lp-btn-primary" onClick={createInvite} disabled={busy}>Tạo link</button>
              </div>
              <div className="text-xs muted mt-1">Email · Vai · Chế độ · Max uses · TTL (ngày)</div>
            </div>
            <table className="lp-table">
              <thead><tr><th>Code</th><th>Role</th><th>Uses</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {invites.map((inv) => {
                  const st = inviteStatus(inv);
                  return (
                    <tr key={inv.code}>
                      <td className="text-xs font-mono">{inv.code.slice(0, 12)}…</td>
                      <td className="text-xs">{inv.invitedRole}</td>
                      <td className="text-xs">{inv.usedCount}/{inv.maxUses}</td>
                      <td className="text-xs muted">{new Date(inv.expiresAt).toLocaleDateString('vi-VN')}</td>
                      <td className="text-xs font-semibold" style={{ color: st.color }}>{st.label}</td>
                      <td>
                        {st.label === 'ACTIVE' && (
                          <>
                            <button className="lp-btn mr-1" style={{ height: 24, padding: '0 8px', fontSize: 11 }} onClick={() => copyInviteLink(inv.code)}>Copy link</button>
                            <button className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => revokeInvite(inv.code)}>Revoke</button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {invites.length === 0 && <tr><td colSpan={6} className="text-center muted py-6 text-xs">Chưa có invite link nào.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {msg && <div className="lg:col-span-2 card-soft p-3 text-sm" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</div>}
    </div>
  );
}
