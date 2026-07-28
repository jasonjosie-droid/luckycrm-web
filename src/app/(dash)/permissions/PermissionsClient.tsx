'use client';

import { useEffect, useState } from 'react';

type Perm = { id: number; key: string; group: string; label: string; description: string | null };
type Employee = { id: number; name: string; role: string; departmentId: number | null };
type Department = { id: number; name: string; code: string; roleDefault: string };
type Resolved = Record<string, { granted: boolean; source: 'ROLE' | 'DEPARTMENT' | 'PERSONAL' }>;
type DeptItem = { permissionKey: string; granted: boolean };

const SOURCE_COLORS: Record<string, string> = { ROLE: '#6b7280', DEPARTMENT: '#111111', PERSONAL: '#16a34a' };

export default function PermissionsClient({ catalog, employees, departments, sp }: {
  catalog: Perm[]; employees: Employee[]; departments: Department[];
  sp: { employee?: string; department?: string };
}) {
  const [mode, setMode] = useState<'employee' | 'department'>(sp.department ? 'department' : 'employee');
  const [targetId, setTargetId] = useState<number | null>(
    sp.employee ? Number(sp.employee) : sp.department ? Number(sp.department) : null,
  );
  const [resolved, setResolved] = useState<Resolved>({});
  const [deptOverrides, setDeptOverrides] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<Record<string, boolean | null>>({});
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  useEffect(() => {
    if (!targetId) return;
    if (mode === 'employee') {
      fetch(`/api/employees/${targetId}/permissions`).then((r) => r.json()).then((j) => {
        setResolved(j.resolved || {});
        setPending({});
      });
    } else {
      fetch(`/api/departments/${targetId}/permissions`).then((r) => r.json()).then((j) => {
        const map: Record<string, boolean> = {};
        (j.items || []).forEach((it: DeptItem) => { map[it.permissionKey] = it.granted; });
        setDeptOverrides(map);
        setPending({});
      });
    }
  }, [mode, targetId]);

  function toggle(key: string, current: boolean | null) {
    let next: boolean | null;
    if (current === true) next = false;
    else if (current === false) next = null;
    else next = true;
    setPending({ ...pending, [key]: next });
  }

  function getCurrent(key: string): boolean | null {
    if (key in pending) return pending[key];
    if (mode === 'employee') {
      const r = resolved[key];
      if (!r) return null;
      return r.source === 'PERSONAL' ? r.granted : null;
    }
    return key in deptOverrides ? deptOverrides[key] : null;
  }

  function effectiveLabel(key: string): { text: string; color: string } {
    const cur = getCurrent(key);
    if (mode === 'employee') {
      if (cur !== null) return { text: cur ? '✓ ALLOW (personal)' : '✗ DENY (personal)', color: cur ? '#16a34a' : '#dc2626' };
      const r = resolved[key];
      if (!r) return { text: '—', color: '#6b7280' };
      return { text: `${r.granted ? '✓' : '✗'} ${r.source.toLowerCase()}`, color: r.granted ? '#16a34a' : '#dc2626' };
    } else {
      if (cur !== null) return { text: cur ? '✓ ALLOW' : '✗ DENY', color: cur ? '#16a34a' : '#dc2626' };
      return { text: '—', color: '#6b7280' };
    }
  }

  async function save() {
    if (!targetId) return;
    const overrides = Object.entries(pending).map(([key, granted]) => ({ key, granted }));
    if (overrides.length === 0) { setMsg({ text: 'Không có thay đổi', ok: false }); return; }
    const url = mode === 'employee' ? `/api/employees/${targetId}/permissions` : `/api/departments/${targetId}/permissions`;
    const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ overrides }) });
    const j = await res.json();
    setMsg({ text: res.ok ? `Đã lưu ${j.count} override` : j.error, ok: res.ok });
    if (res.ok) {
      setPending({});
      if (mode === 'employee') {
        fetch(`/api/employees/${targetId}/permissions`).then((r) => r.json()).then((j) => setResolved(j.resolved || {}));
      } else {
        fetch(`/api/departments/${targetId}/permissions`).then((r) => r.json()).then((j) => {
          const map: Record<string, boolean> = {};
          (j.items || []).forEach((it: DeptItem) => { map[it.permissionKey] = it.granted; });
          setDeptOverrides(map);
        });
      }
    }
  }

  const grouped = catalog.reduce<Record<string, Perm[]>>((m, p) => { (m[p.group] = m[p.group] || []).push(p); return m; }, {});

  return (
    <>
      <div className="card p-4 mb-4 flex gap-2 items-center flex-wrap">
        <button className="lp-btn" style={{ background: mode === 'employee' ? 'var(--ink)' : 'var(--bg)', color: mode === 'employee' ? 'var(--bg)' : 'var(--ink)' }} onClick={() => { setMode('employee'); setTargetId(null); }}>Per employee</button>
        <button className="lp-btn" style={{ background: mode === 'department' ? 'var(--ink)' : 'var(--bg)', color: mode === 'department' ? 'var(--bg)' : 'var(--ink)' }} onClick={() => { setMode('department'); setTargetId(null); }}>Per department</button>
        {mode === 'employee' ? (
          <select className="lp-input flex-1" value={targetId || ''} onChange={(e) => setTargetId(e.target.value ? Number(e.target.value) : null)} style={{ minWidth: 240 }}>
            <option value="">— Chọn employee —</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
          </select>
        ) : (
          <select className="lp-input flex-1" value={targetId || ''} onChange={(e) => setTargetId(e.target.value ? Number(e.target.value) : null)} style={{ minWidth: 240 }}>
            <option value="">— Chọn department —</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name} ({d.roleDefault})</option>)}
          </select>
        )}
        <button className="lp-btn lp-btn-primary" onClick={save} disabled={!targetId || Object.keys(pending).length === 0}>
          Lưu {Object.keys(pending).length > 0 ? `(${Object.keys(pending).length})` : ''}
        </button>
        {msg && <span className="text-xs" style={{ color: msg.ok ? '#16a34a' : '#dc2626' }}>{msg.text}</span>}
      </div>

      {!targetId && <div className="card p-8 text-center muted">Chọn employee hoặc department ở trên để bắt đầu.</div>}

      {targetId && (
        <div className="space-y-4">
          <div className="card-soft p-3 text-xs">
            <strong>Cách dùng:</strong> Click ô checkbox để cycle: <span style={{ color: '#6b7280' }}>(inherit)</span> → <span style={{ color: '#16a34a' }}>✓ ALLOW</span> → <span style={{ color: '#dc2626' }}>✗ DENY</span>. Personal override &gt; Department override &gt; Role default.
          </div>
          {Object.entries(grouped).map(([group, perms]) => (
            <div key={group} className="card overflow-hidden">
              <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>{group}</div>
              <table className="lp-table">
                <thead><tr><th>Permission</th><th>Mô tả</th><th>Override</th><th>Hiệu lực</th></tr></thead>
                <tbody>
                  {perms.map((p) => {
                    const cur = getCurrent(p.key);
                    const eff = effectiveLabel(p.key);
                    const sourceTag = mode === 'employee' && resolved[p.key]?.source && !(p.key in pending) ? resolved[p.key].source : null;
                    return (
                      <tr key={p.key}>
                        <td>
                          <div className="font-medium text-sm">{p.label}</div>
                          <div className="font-mono text-xs muted">{p.key}</div>
                        </td>
                        <td className="text-xs muted">{p.description || '—'}</td>
                        <td>
                          <button onClick={() => toggle(p.key, cur)} className="lp-btn" style={{ height: 28, padding: '0 10px', fontSize: 12, fontWeight: 700 }}>
                            {cur === true ? '✓ ALLOW' : cur === false ? '✗ DENY' : '— inherit'}
                          </button>
                        </td>
                        <td>
                          <span className="text-xs font-bold" style={{ color: eff.color }}>{eff.text}</span>
                          {sourceTag && <span className="text-xs ml-2" style={{ color: SOURCE_COLORS[sourceTag] }}>via {sourceTag.toLowerCase()}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
