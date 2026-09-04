'use client';

import { useMemo, useState, useCallback, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Icon } from '@/components/shell/icons';
import SortableTh from '@/components/table/SortableTh';

type Assignment = {
  id: number;
  targetType: 'USER' | 'DEPT';
  assignedRole: 'FOUNDER' | 'LEADER' | 'STAFF' | 'DEPT';
  userId: number | null;
  departmentId: number | null;
  user: { id: number; name: string; email: string; role: string } | null;
  department: { id: number; name: string; code: string } | null;
};
type MailResource = {
  id: number;
  seller: string | null;
  ownerName: string | null;
  profileName: string | null;
  createdDay: string | null;
  email: string;
  password: string | null;
  totpSecret: string | null;
  recoveryEmail: string | null;
  helloAlias: string | null;
  progress: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  assignments: Assignment[];
};
type User = { id: number; name: string; email: string; role: string };
type Department = { id: number; name: string; code: string };

type Props = {
  initialItems: MailResource[];
  users: User[];
  departments: Department[];
  sessionRole: string;
  canWrite: boolean;
};

// Sheet Mail xlsx column → MailResource field mapping (Jason spec 2026-07-31).
// Key normalized: lowercase + collapse whitespace (defensive vs \r\n, tab, multi-space).
const XLSX_COL_MAP: Record<string, keyof MailResource> = {
  'seller': 'seller',
  'người dùng': 'ownerName',
  'nguoi dung': 'ownerName',
  'profile': 'profileName',
  'created day': 'createdDay',
  'email': 'email',
  'password': 'password',
  '2fa': 'totpSecret',
  '2fa secret': 'totpSecret',
  'totp': 'totpSecret',
  'recovery email': 'recoveryEmail',
  'hello_': 'helloAlias',
  'hello': 'helloAlias',
  'progress': 'progress',
  'note': 'note',
};

function normalizeHeader(h: string): string {
  return String(h || '').replace(/\s+/g, ' ').trim().toLowerCase();
}
function mapHeaderToField(h: string): keyof MailResource | string {
  const norm = normalizeHeader(h);
  return XLSX_COL_MAP[norm] || norm;
}

function labelForRole(role: 'FOUNDER' | 'LEADER' | 'STAFF' | 'DEPT'): string {
  return { FOUNDER: 'Founder', LEADER: 'Leader', STAFF: 'Staff', DEPT: 'Dept' }[role];
}

function assignNamesForRole(item: MailResource, role: 'FOUNDER' | 'LEADER' | 'STAFF' | 'DEPT'): string {
  return item.assignments
    .filter((a) => a.assignedRole === role)
    .map((a) => a.user?.name || a.department?.name || '?')
    .join(', ');
}

export default function MailResourcesWorkspace(props: Props) {
  const [items, setItems] = useState<MailResource[]>(props.initialItems);
  const [msg, setMsg] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<MailResource | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const refresh = useCallback(async () => {
    const r = await fetch('/api/mail-resources');
    const j = await r.json();
    if (j?.ok) setItems(j.items);
  }, []);

  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  function toggleSort(key: string) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('desc'); }
  }

  type ColSpec = {
    label: string;
    sortId?: string;
    width: number;
    render: (r: MailResource) => React.ReactNode;
    getValue?: (r: MailResource) => string | number | null;
    pinned?: boolean;
    className?: string;
  };
  const monoStyle: React.CSSProperties = { fontFamily: 'JetBrains Mono, monospace', fontSize: 12 };
  const monoSecretStyle: React.CSSProperties = { fontFamily: 'JetBrains Mono, monospace', fontSize: 11 };
  const cols = useMemo<ColSpec[]>(() => [
    { label: 'ID', sortId: 'id', width: 70, pinned: true, render: (r) => r.id, getValue: (r) => r.id },
    { label: 'Seller', sortId: 'seller', width: 130, render: (r) => r.seller ?? '', getValue: (r) => r.seller },
    { label: 'Người Dùng', sortId: 'ownerName', width: 110, render: (r) => r.ownerName ?? '', getValue: (r) => r.ownerName },
    { label: 'Profile', sortId: 'profileName', width: 100, render: (r) => r.profileName ?? '', getValue: (r) => r.profileName },
    { label: 'Created Day', sortId: 'createdDay', width: 110, render: (r) => r.createdDay ?? '', getValue: (r) => r.createdDay },
    { label: 'Email', sortId: 'email', width: 240, pinned: true, render: (r) => <span style={monoStyle}>{r.email}</span>, getValue: (r) => r.email },
    { label: 'Password', sortId: 'password', width: 130, render: (r) => <span style={monoStyle}>{r.password ?? ''}</span>, getValue: (r) => r.password },
    {
      label: '2FA Secret', sortId: 'totpSecret', width: 260,
      render: (r) => (
        <span style={{ ...monoSecretStyle, ...(r.totpSecret ? { opacity: 0.85 } : { color: 'var(--status-bad-fg)' }) }}>
          {r.totpSecret ? String(r.totpSecret) : '—'}
        </span>
      ),
      getValue: (r) => r.totpSecret,
    },
    { label: 'Recovery Email', sortId: 'recoveryEmail', width: 220, render: (r) => <span style={monoStyle}>{r.recoveryEmail ?? ''}</span>, getValue: (r) => r.recoveryEmail },
    { label: 'hello_', sortId: 'helloAlias', width: 130, render: (r) => r.helloAlias ?? '', getValue: (r) => r.helloAlias },
    { label: 'Progress', sortId: 'progress', width: 220, render: (r) => r.progress ?? '', getValue: (r) => r.progress },
    { label: 'NOTE', sortId: 'note', width: 180, render: (r) => r.note ?? '', getValue: (r) => r.note },
    { label: 'Label Founder', width: 130, render: (r) => assignNamesForRole(r, 'FOUNDER'), getValue: (r) => assignNamesForRole(r, 'FOUNDER') },
    { label: 'Label Leader', width: 130, render: (r) => assignNamesForRole(r, 'LEADER'), getValue: (r) => assignNamesForRole(r, 'LEADER') },
    { label: 'Label Staff', width: 130, render: (r) => assignNamesForRole(r, 'STAFF'), getValue: (r) => assignNamesForRole(r, 'STAFF') },
    { label: 'Label Dept', width: 130, render: (r) => assignNamesForRole(r, 'DEPT'), getValue: (r) => assignNamesForRole(r, 'DEPT') },
  ], []);

  const sortedItems = useMemo(() => {
    if (!sortKey) return items;
    const spec = cols.find((c) => c.sortId === sortKey);
    if (!spec?.getValue) return items;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => {
      const va = spec.getValue!(a);
      const vb = spec.getValue!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [items, sortKey, sortDir, cols]);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)', marginBottom: 'var(--sp-4)' }}>
        <h1 className="text-2xl font-strong">Mail Resources</h1>
        <span className="muted text-sm">
          {items.length} dòng{props.canWrite ? '' : ' · chỉ đọc'}
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--sp-3)' }}>
          <button className="btn" onClick={refresh} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="refresh" size={14} /> Reload</button>
          {props.canWrite && (
            <>
              <button className="btn" onClick={() => setShowCreate(true)}>+ Tạo mới</button>
              <button className="btn btn-primary" onClick={() => setShowImport(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="upload" size={14} /> Import CSV / XLSX</button>
            </>
          )}
        </div>
      </div>

      {msg && <div className="card p-3 mb-3" style={{ background: 'var(--status-warn-bg)' }}>{msg}</div>}

      <div className="th-plain-table-wrap" style={{ height: 'calc(100vh - 200px)', width: '100%', overflow: 'auto', border: '1px solid var(--border-decorative)', borderRadius: 4 }}>
        <table className="lp-table th-plain-table" style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'auto', width: 'max-content', minWidth: '100%' }}>
          <thead>
            <tr>
              {cols.map((c, i) => (
                c.sortId ? (
                  <SortableTh
                    key={c.label}
                    label={c.label}
                    sortId={c.sortId}
                    activeKey={sortKey}
                    activeDir={sortDir}
                    onToggle={toggleSort}
                    className={c.pinned ? 'th-pinned-left' : undefined}
                  />
                ) : (
                  <th key={c.label} className={c.pinned ? 'th-pinned-left' : undefined} style={{ minWidth: c.width }}>{c.label}</th>
                )
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((r) => (
              <tr key={r.id} onClick={() => setSelectedRow(r)} style={{ cursor: 'pointer' }}>
                {cols.map((c) => (
                  <td key={c.label} className={c.pinned ? 'th-pinned-left' : undefined} style={{ minWidth: c.width, padding: 'var(--sp-2) var(--sp-3)', fontSize: 12 }}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedRow && (
        <RowEditor
          row={selectedRow}
          users={props.users}
          departments={props.departments}
          canWrite={props.canWrite}
          onClose={() => setSelectedRow(null)}
          onSaved={async () => { await refresh(); setSelectedRow(null); setMsg('Đã lưu'); setTimeout(() => setMsg(null), 2000); }}
          onDeleted={async () => { await refresh(); setSelectedRow(null); setMsg('Đã xoá'); setTimeout(() => setMsg(null), 2000); }}
        />
      )}

      {showCreate && (
        <RowCreate
          onClose={() => setShowCreate(false)}
          onSaved={async () => { await refresh(); setShowCreate(false); setMsg('Đã tạo'); setTimeout(() => setMsg(null), 2000); }}
        />
      )}

      {showImport && (
        <ImportWizard
          users={props.users}
          departments={props.departments}
          sessionRole={props.sessionRole}
          onClose={() => setShowImport(false)}
          onDone={async (stats) => {
            setShowImport(false);
            setMsg(`Import xong: +${stats.inserted} mới · ${stats.updated} update · ${stats.assignmentsCreated} labels · lỗi ${stats.errorCount}. Reload để refresh grid…`);
            // Hard reload để guarantee grid load fresh data (tránh state stale hoặc filter cache).
            setTimeout(() => window.location.reload(), 1500);
          }}
        />
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// TOTP LIVE TESTER — compute code REAL-TIME dùng cùng algo với LPP.
// Jason mở bảng → copy secret → paste vào 2fa.live → so 2 code cùng lúc.
// Nếu KHỚP: algo LKCRM = LPP = 2fa.live → bug ở fetch/data.
// Nếu KHÁC: algo có bug → tôi fix.
// ────────────────────────────────────────────────────────────

function Totp2FATester({ mailResourceId, secret }: { mailResourceId: number; secret: string | null }) {
  const [code, setCode] = useState<string>('—');
  const [remaining, setRemaining] = useState<number>(0);
  const [err, setErr] = useState<string | null>(null);
  const [nowStr, setNowStr] = useState<string>('');
  const [source, setSource] = useState<string>('');

  useEffect(() => {
    if (!secret) { setCode('—'); setErr('secret trống'); return; }
    let cancel = false;
    async function tick() {
      try {
        // v1.0.190: server compute TOTP (NTP-synced) thay vì client compute (dễ lệch clock máy).
        const r = await fetch('/api/extension/2fa-code', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mailResourceId }),
        });
        const j = await r.json();
        if (cancel) return;
        if (!j?.ok) {
          setErr(j?.error || ('http-' + r.status));
          setCode('—');
          return;
        }
        setCode(j.code);
        setRemaining(j.remainingSeconds ?? 0);
        setSource(j.source || '');
        const serverUnix = j.serverUnixSec ?? Math.floor(Date.now() / 1000);
        setNowStr(new Date(serverUnix * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' UTC · server unix=' + serverUnix);
        setErr(null);
      } catch (e) {
        if (!cancel) setErr(String((e as Error)?.message || e));
      }
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => { cancel = true; clearInterval(id); };
  }, [secret, mailResourceId]);

  if (!secret) return <div style={{ padding: 'var(--sp-3)', background: 'var(--surface-raised)', borderRadius: 4, fontSize: 12, color: 'var(--text-secondary)' }}>Chưa có totpSecret</div>;

  const copySecret = () => navigator.clipboard.writeText(secret.replace(/\s/g, '')).then(() => alert('Đã copy secret (không space) — paste vào 2fa.live'));

  return (
    <div style={{ padding: 'var(--sp-3)', background: 'var(--action-quiet-bg)', borderRadius: 4, border: '1px solid var(--status-info-border)', fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)' }}>
        <div>
          <div style={{ opacity: 0.7, marginBottom: 'var(--sp-1)' }}>Code (server-computed, NTP-synced):</div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)', fontFamily: 'JetBrains Mono, monospace', fontSize: 28, fontWeight: 600, letterSpacing: 4, color: err ? 'var(--status-bad-fg)' : 'var(--status-info-fg)' }}>{err ? (<><Icon name="warning" size={24} /> {err}</>) : code}</div>
        </div>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <div style={{ opacity: 0.7 }}>Còn {remaining}s</div>
          <div style={{ width: 100, height: 6, background: 'var(--surface-sunken)', borderRadius: 'var(--radius-selector)', overflow: 'hidden', marginTop: 'var(--sp-1)' }}>
            <div style={{ width: `${(remaining / 30) * 100}%`, height: '100%', background: 'var(--state-info)', transition: 'width 1s linear' }} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: 'var(--sp-3)', opacity: 0.6 }}>{nowStr}{source ? ' · match=' + source : ''}</div>
      <div style={{ marginTop: 'var(--sp-2b)', display: 'flex', gap: 'var(--sp-2b)' }}>
        <button className="btn btn-sm" onClick={copySecret} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="description" size={12} /> Copy secret</button>
        <a href="https://2fa.live" target="_blank" rel="noreferrer" className="btn btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="link" size={12} /> Open 2fa.live</a>
        <a href="https://totp.danhersam.com/" target="_blank" rel="noreferrer" className="btn btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="link" size={12} /> Open totp.danhersam</a>
      </div>
      <div style={{ marginTop: 'var(--sp-2b)', opacity: 0.7 }}>
        Code trên = code LPP fill (cùng server compute). Nếu KHÁC 2fa.live/Google Auth → bug data hoặc secret có ký tự lạ.
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// ROW EDITOR (view + edit + delete + assignment CRUD)
// ────────────────────────────────────────────────────────────

function RowEditor({ row, users, departments, canWrite, onClose, onSaved, onDeleted }: {
  row: MailResource; users: User[]; departments: Department[]; canWrite: boolean;
  onClose: () => void; onSaved: () => void | Promise<void>; onDeleted: () => void | Promise<void>;
}) {
  const [form, setForm] = useState(row);
  const [saving, setSaving] = useState(false);
  const [assignments, setAssignments] = useState<Assignment[]>(row.assignments);
  const [newAssignRole, setNewAssignRole] = useState<'FOUNDER' | 'LEADER' | 'STAFF' | 'DEPT'>('LEADER');
  const [newAssignUserId, setNewAssignUserId] = useState<number | null>(null);
  const [newAssignDeptId, setNewAssignDeptId] = useState<number | null>(null);

  async function save() {
    setSaving(true);
    const r = await fetch('/api/mail-resources/' + row.id, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const j = await r.json();
    setSaving(false);
    if (j?.ok) await onSaved();
    else alert('Lỗi: ' + (j?.error || 'unknown'));
  }
  async function del() {
    if (!confirm('Xoá row ID ' + row.id + ' (' + row.email + ')?')) return;
    const r = await fetch('/api/mail-resources/' + row.id, { method: 'DELETE' });
    const j = await r.json();
    if (j?.ok) await onDeleted();
    else alert('Lỗi: ' + (j?.error || 'unknown'));
  }
  async function addAssign() {
    const body = {
      assignedRole: newAssignRole,
      targetType: newAssignRole === 'DEPT' ? 'DEPT' : 'USER',
      userId: newAssignRole !== 'DEPT' ? newAssignUserId : undefined,
      departmentId: newAssignRole === 'DEPT' ? newAssignDeptId : undefined,
    };
    if (body.targetType === 'USER' && !body.userId) { alert('Chọn user'); return; }
    if (body.targetType === 'DEPT' && !body.departmentId) { alert('Chọn dept'); return; }
    const r = await fetch('/api/mail-resources/' + row.id + '/assignments', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const j = await r.json();
    if (j?.ok) setAssignments([...assignments, j.assignment]);
    else alert('Lỗi: ' + (j?.error || 'unknown'));
  }
  async function delAssign(assignId: number) {
    const r = await fetch('/api/mail-resources/' + row.id + '/assignments?assignId=' + assignId, { method: 'DELETE' });
    const j = await r.json();
    if (j?.ok) setAssignments(assignments.filter((a) => a.id !== assignId));
    else alert('Lỗi: ' + (j?.error || 'unknown'));
  }

  return (
    <div style={backdropStyle} onClick={onClose}>
      <div style={{ ...modalStyle, maxWidth: 900 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 'var(--sp-4)' }}>Row #{row.id} · {row.email}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 'var(--sp-3)', marginBottom: 'var(--sp-5)' }}>
          {(['seller', 'ownerName', 'profileName', 'createdDay', 'email', 'password', 'totpSecret', 'recoveryEmail', 'helloAlias', 'progress', 'note'] as const).map((f) => (
            <label key={f} style={{ display: 'flex', flexDirection: 'column', fontSize: 12 }}>
              <span style={{ opacity: .7 }}>{f}</span>
              <input value={form[f] || ''} disabled={!canWrite}
                onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                style={{ padding: 'var(--sp-2b)', border: '1px solid var(--border-input)', borderRadius: 4, fontFamily: f === 'totpSecret' || f === 'email' || f === 'password' ? 'JetBrains Mono, monospace' : 'inherit', fontSize: 12 }} />
            </label>
          ))}
        </div>

        <hr style={{ margin: 'var(--sp-5) var(--sp-0)' }} />
        <h3 style={{ marginBottom: 'var(--sp-3)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)' }}><Icon name="lock" size={16} /> TOTP Live Tester</h3>
        <Totp2FATester mailResourceId={row.id} secret={form.totpSecret} />

        <hr style={{ margin: 'var(--sp-5) var(--sp-0)' }} />
        <h3 style={{ marginBottom: 'var(--sp-3)' }}>Labels (RBAC assignments)</h3>
        <table className="lp-table" style={{ width: '100%', fontSize: 12, marginBottom: 'var(--sp-4)' }}>
          <thead><tr><th align="left">Role</th><th align="left">Target</th><th align="left">Name</th>{canWrite && <th></th>}</tr></thead>
          <tbody>
            {assignments.length === 0 && <tr><td colSpan={4} style={{ opacity: .5, padding: 'var(--sp-3)' }}>Chưa có assignment</td></tr>}
            {assignments.map((a) => (
              <tr key={a.id}>
                <td>{labelForRole(a.assignedRole)}</td>
                <td>{a.targetType}</td>
                <td>{a.user?.name || a.department?.name || '?'}</td>
                {canWrite && <td><button className="btn btn-sm" onClick={() => delAssign(a.id)}><Icon name="close" size={11} /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>

        {canWrite && (
          <div style={{ display: 'flex', gap: 'var(--sp-2b)', alignItems: 'center', marginBottom: 'var(--sp-5)' }}>
            <select value={newAssignRole} onChange={(e) => setNewAssignRole(e.target.value as 'FOUNDER' | 'LEADER' | 'STAFF' | 'DEPT')}>
              <option value="FOUNDER">Founder</option>
              <option value="LEADER">Leader</option>
              <option value="STAFF">Staff</option>
              <option value="DEPT">Dept</option>
            </select>
            {newAssignRole === 'DEPT' ? (
              <select value={newAssignDeptId ?? ''} onChange={(e) => setNewAssignDeptId(Number(e.target.value) || null)}>
                <option value="">— chọn dept —</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}
              </select>
            ) : (
              <select value={newAssignUserId ?? ''} onChange={(e) => setNewAssignUserId(Number(e.target.value) || null)}>
                <option value="">— chọn user —</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role} · {u.email}</option>)}
              </select>
            )}
            <button className="btn btn-primary btn-sm" onClick={addAssign}>+ Gán</button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 'var(--sp-3)', justifyContent: 'flex-end' }}>
          {canWrite && <button className="btn" onClick={del} style={{ color: 'var(--status-bad-fg)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="delete" size={14} /> Xoá</button>}
          <button className="btn" onClick={onClose}>Đóng</button>
          {canWrite && <button className="btn btn-primary" onClick={save} disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>{saving ? '…' : (<><Icon name="save" size={14} /> Lưu</>)}</button>}
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// ROW CREATE (single)
// ────────────────────────────────────────────────────────────

function RowCreate({ onClose, onSaved }: { onClose: () => void; onSaved: () => void | Promise<void> }) {
  const [form, setForm] = useState<Partial<MailResource>>({});
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!form.email) { alert('Email bắt buộc'); return; }
    setSaving(true);
    const r = await fetch('/api/mail-resources', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
    });
    const j = await r.json();
    setSaving(false);
    if (j?.ok) await onSaved();
    else alert('Lỗi: ' + (j?.error || 'unknown'));
  }
  return (
    <div style={backdropStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 'var(--sp-4)' }}>Tạo Mail Resource</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 'var(--sp-3)' }}>
          {(['seller', 'ownerName', 'profileName', 'createdDay', 'email', 'password', 'totpSecret', 'recoveryEmail', 'helloAlias', 'progress', 'note'] as const).map((f) => (
            <label key={f} style={{ display: 'flex', flexDirection: 'column', fontSize: 12 }}>
              <span style={{ opacity: .7 }}>{f}{f === 'email' ? ' *' : ''}</span>
              <input value={(form as Record<string, string>)[f] || ''}
                onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                style={{ padding: 'var(--sp-2b)', border: '1px solid var(--border-input)', borderRadius: 4 }} />
            </label>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-3)', justifyContent: 'flex-end', marginTop: 'var(--sp-5)' }}>
          <button className="btn" onClick={onClose}>Huỷ</button>
          <button className="btn btn-primary" onClick={save} disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>{saving ? '…' : (<><Icon name="save" size={14} /> Tạo</>)}</button>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// IMPORT WIZARD (CSV paste + XLSX upload + default labels)
// ────────────────────────────────────────────────────────────

function ImportWizard({ users, departments, sessionRole, onClose, onDone }: {
  users: User[]; departments: Department[]; sessionRole: string;
  onClose: () => void; onDone: (stats: { inserted: number; updated: number; assignmentsCreated: number; errorCount: number }) => void | Promise<void>;
}) {
  const [source, setSource] = useState<'csv' | 'xlsx'>('xlsx');
  const [csvText, setCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [labelOwnerUserId, setLabelOwnerUserId] = useState<number | null>(null);
  const [labelLeaderUserId, setLabelLeaderUserId] = useState<number | null>(null);
  const [labelStaffUserId, setLabelStaffUserId] = useState<number | null>(null);
  const [labelDeptId, setLabelDeptId] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);

  function parseCsv(text: string): Record<string, string>[] {
    // Simple TSV/CSV parse: cột A=header, cột B=value dạng key-value pair per row.
    // Format nhiều rows: header row 1 = tên cột, rows 2+ = values (giống xlsx).
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const sep = lines[0].includes('\t') ? '\t' : ',';
    const headers = splitCsvLine(lines[0], sep);
    const rows: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = splitCsvLine(lines[i], sep);
      const row: Record<string, string> = {};
      headers.forEach((h, j) => {
        const field = mapHeaderToField(h);
        row[field] = (vals[j] || '').trim();
      });
      if (row.email) rows.push(row);
    }
    return rows;
  }
  function splitCsvLine(line: string, sep: string): string[] {
    const out: string[] = [];
    let cur = '', inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') { inQuote = !inQuote; continue; }
      if (c === sep && !inQuote) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    out.push(cur);
    return out;
  }
  const [xlsxDebug, setXlsxDebug] = useState<string>('');
  async function onXlsxFile(file: File) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    // Prefer sheet 'Mail' if exists, else first sheet.
    const sname = wb.SheetNames.find((n) => /^mail$/i.test(n)) || wb.SheetNames[0];
    const ws = wb.Sheets[sname];
    const raw: Record<string, unknown>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
    const rows: Record<string, string>[] = [];
    let skippedNoEmail = 0;
    const headerSample = raw[0] ? Object.keys(raw[0]) : [];
    for (const r of raw) {
      const row: Record<string, string> = {};
      for (const [k, v] of Object.entries(r)) {
        const field = mapHeaderToField(k);
        row[field] = String(v ?? '').trim();
      }
      if (row.email) rows.push(row);
      else skippedNoEmail++;
    }
    setParsedRows(rows);
    setXlsxDebug(
      `Sheet: "${sname}" · Total rows: ${raw.length} · Có email: ${rows.length} · Skip (empty email): ${skippedNoEmail}\n` +
      `Headers detected: ${headerSample.map((h) => `"${h}" → ${mapHeaderToField(h)}`).join(', ')}`
    );
  }
  function preview() {
    if (source === 'csv') setParsedRows(parseCsv(csvText));
  }
  async function run() {
    if (!parsedRows.length) { alert('Chưa có rows để import'); return; }
    setImporting(true);
    const r = await fetch('/api/mail-resources/import', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rows: parsedRows,
        defaults: { labelOwnerUserId, labelLeaderUserId, labelStaffUserId, labelDeptId },
      }),
    });
    const j = await r.json();
    setImporting(false);
    if (j?.ok) await onDone(j.stats);
    else alert('Lỗi: ' + (j?.error || 'unknown'));
  }

  return (
    <div style={backdropStyle} onClick={onClose}>
      <div style={{ ...modalStyle, maxWidth: 900 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 'var(--sp-4)' }}>Import Mail Resources</h2>
        <div style={{ marginBottom: 'var(--sp-4)' }}>
          <label style={{ marginRight: 'var(--sp-4)' }}><input type="radio" checked={source === 'xlsx'} onChange={() => setSource('xlsx')} /> XLSX upload</label>
          <label><input type="radio" checked={source === 'csv'} onChange={() => setSource('csv')} /> CSV/TSV paste</label>
        </div>

        {source === 'xlsx' ? (
          <div style={{ marginBottom: 'var(--sp-4)' }}>
            <input type="file" accept=".xlsx,.xls" onChange={(e) => e.target.files?.[0] && onXlsxFile(e.target.files[0])} />
            <span className="muted text-sm" style={{ marginLeft: 'var(--sp-3)' }}>Ưu tiên sheet tên "Mail". Column names khớp sheet gốc (Seller, Người Dùng, Profile, Email, Password, 2FA, ...)</span>
          </div>
        ) : (
          <div style={{ marginBottom: 'var(--sp-4)' }}>
            <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV/TSV (row 1 = headers)..."
              style={{ width: '100%', height: 120, fontFamily: 'JetBrains Mono, monospace', fontSize: 11, padding: 'var(--sp-2b)' }} />
            <button className="btn btn-sm" onClick={preview} style={{ marginTop: 'var(--sp-2)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="visibility" size={12} /> Parse preview</button>
          </div>
        )}

        <div style={{ marginBottom: 'var(--sp-4)', fontSize: 13 }}>
          <strong>Preview:</strong> {parsedRows.length} rows sẽ import.
          {parsedRows[0] && (
            <div className="muted text-xs" style={{ marginTop: 'var(--sp-2)' }}>Sample: {parsedRows[0].email} · profile={parsedRows[0].profileName || '—'} · totpSecret={parsedRows[0].totpSecret ? 'có' : '—'}</div>
          )}
          {xlsxDebug && (
            <pre style={{ marginTop: 'var(--sp-2b)', fontSize: 10, padding: 'var(--sp-2b)', background: 'var(--surface-raised)', borderRadius: 4, whiteSpace: 'pre-wrap', maxHeight: 120, overflow: 'auto' }}>{xlsxDebug}</pre>
          )}
        </div>

        <hr style={{ margin: 'var(--sp-4) var(--sp-0)' }} />
        <h3 style={{ marginBottom: 'var(--sp-3)' }}>Default labels (áp cho MỌI row import)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 'var(--sp-3)', marginBottom: 'var(--sp-5)' }}>
          {[
            { label: 'Owner', setter: setLabelOwnerUserId, val: labelOwnerUserId, isDept: false },
            { label: 'Leader', setter: setLabelLeaderUserId, val: labelLeaderUserId, isDept: false },
            { label: 'Staff', setter: setLabelStaffUserId, val: labelStaffUserId, isDept: false },
            { label: 'Dept', setter: setLabelDeptId, val: labelDeptId, isDept: true },
          ].map((f) => (
            <label key={f.label} style={{ display: 'flex', flexDirection: 'column', fontSize: 12 }}>
              <span style={{ opacity: .7 }}>{f.label}</span>
              <select value={f.val ?? ''} onChange={(e) => f.setter(Number(e.target.value) || null)}>
                <option value="">— skip —</option>
                {(f.isDept ? departments : users).map((x) =>
                  <option key={x.id} value={x.id}>{'name' in x ? x.name : ''}{'role' in x ? ' · ' + x.role : ''}{'code' in x ? ' (' + x.code + ')' : ''}</option>
                )}
              </select>
            </label>
          ))}
        </div>

        {sessionRole !== 'SYSTEM' && parsedRows.length > 0 && (
          <div style={{ display: 'flex', gap: 'var(--sp-2b)', alignItems: 'flex-start', background: 'var(--status-info-bg)', color: 'var(--status-info-fg)', padding: 'var(--sp-3)', borderRadius: 4, marginBottom: 'var(--sp-4)', fontSize: 12 }}>
            <Icon name="info" size={14} />
            <span>Auto-assign: creator (bạn) tự động được gán vào MỌI row import → luôn thấy được trong grid.
            Default labels (nếu chọn) áp thêm cho cấp trên/dưới. Cascade upward: cấp trên trong cùng dept cũng thấy được.</span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 'var(--sp-3)', justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>Huỷ</button>
          <button className="btn btn-primary" onClick={run} disabled={importing || !parsedRows.length} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            {importing ? (<><Icon name="hourglass_top" size={14} /> Importing…</>) : (<><Icon name="upload" size={14} /> Import {parsedRows.length} rows</>)}
          </button>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// STYLES
// ────────────────────────────────────────────────────────────

const backdropStyle: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 'var(--z-modal)',
};
const modalStyle: React.CSSProperties = {
  background: 'var(--surface-panel)', padding: 'var(--sp-6)', borderRadius: 8, maxWidth: 700, width: '90%',
  maxHeight: '90vh', overflow: 'auto',
};
