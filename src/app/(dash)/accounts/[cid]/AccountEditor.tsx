'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Option = { id: number; name: string; code?: string };

export default function AccountEditor({
  cid, initialProjectId, initialEmployeeId, initialNote, projects, employees, canWrite,
}: {
  cid: string;
  initialProjectId: number | null;
  initialEmployeeId: number | null;
  initialNote: string | null;
  projects: Option[];
  employees: Option[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(initialProjectId == null ? '' : String(initialProjectId));
  const [employeeId, setEmployeeId] = useState(initialEmployeeId == null ? '' : String(initialEmployeeId));
  const [note, setNote] = useState(initialNote || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function save() {
    setBusy(true);
    const res = await fetch(`/api/accounts/${cid}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: projectId === '' ? null : Number(projectId),
        assignedEmployeeId: employeeId === '' ? null : Number(employeeId),
        note,
      }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) {
      setMsg({ text: 'Đã lưu', ok: true });
      router.refresh();
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  return (
    <div className="card p-5 mt-6">
      <h2 className="font-semibold mb-3">Gán project / employee / ghi chú</h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="muted text-xs">Project</span>
          <select className="lp-input mt-1" value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={!canWrite}>
            <option value="">— (không gán)</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ''}{p.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="muted text-xs">Assigned employee</span>
          <select className="lp-input mt-1" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} disabled={!canWrite}>
            <option value="">— (không gán)</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
      </div>
      <label className="block mt-3">
        <span className="muted text-xs">Ghi chú nội bộ</span>
        <textarea className="lp-input mt-1" rows={3} value={note} onChange={(e) => setNote(e.target.value)} disabled={!canWrite} style={{ height: 'auto', padding: 10 }} />
      </label>
      {canWrite && (
        <div className="flex items-center gap-3 mt-4">
          <button className="lp-btn lp-btn-primary" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
        </div>
      )}
    </div>
  );
}
