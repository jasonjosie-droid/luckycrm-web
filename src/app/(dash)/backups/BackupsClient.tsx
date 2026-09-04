'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';
import { Icon } from '@/components/shell/icons';

type Backup = { name: string; size: number; createdAt: string; kind: string };

function fmtSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

export default function BackupsClient({ initial, dbKind, canManage }: { initial: Backup[]; dbKind: string; canManage: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [restoreHint, setRestoreHint] = useState<{ name: string; command: string; note: string } | null>(null);

  async function triggerBackup() {
    if (!canManage) return;
    setBusy(true); setMsg(null);
    const res = await fetch('/api/backups', { method: 'POST' });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setMsg({ text: `Backup tạo xong: ${j.file}`, ok: true }); router.refresh(); }
    else setMsg({ text: `Fail: ${j.error}`, ok: false });
  }

  async function del(name: string) {
    if (!confirm(`Xoá backup "${name}"? Không thể khôi phục file này.`)) return;
    setBusy(true);
    const res = await fetch(`/api/backups/${encodeURIComponent(name)}`, { method: 'DELETE' });
    setBusy(false);
    if (res.ok) { setItems(items.filter((f) => f.name !== name)); setMsg({ text: 'Đã xoá', ok: true }); }
    else { const j = await res.json(); setMsg({ text: `Fail: ${j.error}`, ok: false }); }
  }

  async function showRestore(name: string) {
    const res = await fetch(`/api/backups/${encodeURIComponent(name)}/restore-hint`);
    if (!res.ok) { setMsg({ text: 'Không lấy được restore hint', ok: false }); return; }
    const j = await res.json();
    setRestoreHint({ name, command: j.command, note: j.note });
  }

  function download(name: string) {
    window.open(`/api/backups/${encodeURIComponent(name)}`, '_blank');
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => setMsg({ text: 'Copied command', ok: true }));
  }

  const totalSize = items.reduce((s, f) => s + f.size, 0);

  return (
    <>
      <div className="card p-4 mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-sm">
            <strong>{items.length}</strong> backup file · tổng <strong>{fmtSize(totalSize)}</strong>
          </div>
          <div className="text-xs muted mt-0.5">Docker sidecar tự backup mỗi <code>BACKUP_INTERVAL_HOURS</code>, retain <code>BACKUP_RETENTION_DAYS</code>.</div>
        </div>
        {canManage && (
          <button className="lp-btn lp-btn-primary" onClick={triggerBackup} disabled={busy}>
            {busy ? 'Đang backup…' : (<span className="inline-flex items-center gap-1"><Icon name="backup" size={14} /> Backup ngay</span>)}
          </button>
        )}
        {!canManage && <span className="text-xs muted">Chỉ FOUNDER mới trigger được backup thủ công.</span>}
      </div>

      {msg && <div className="card-soft p-3 text-sm mb-3" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</div>}

      <div className="card overflow-hidden">
        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead><tr><th>File</th><th>Kind</th><th>Size</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map((f) => (
                <tr key={f.name}>
                  <td className="font-mono text-xs">{f.name}</td>
                  <td><span className="text-xs" style={{ color: f.kind === 'manual' ? 'var(--action-primary-bg)' : 'var(--text-secondary)' }}>{f.kind}</span></td>
                  <td className="font-mono text-xs">{fmtSize(f.size)}</td>
                  <td className="text-xs muted">{relTime(f.createdAt)}<br /><span style={{ fontSize: 10 }}>{new Date(f.createdAt).toLocaleString('vi-VN')}</span></td>
                  <td>
                    <div className="flex gap-1">
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }} onClick={() => download(f.name)}><Icon name="download" size={12} /> Download</button>
                      {canManage && <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => showRestore(f.name)}>Restore hint</button>}
                      {canManage && <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(f.name)}>Xoá</button>}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={5} className="text-center muted py-8">Chưa có backup nào. Sidecar sẽ tạo file đầu tiên sau <code>BACKUP_INTERVAL_HOURS</code>, hoặc click "Backup ngay" để trigger tay.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {restoreHint && (
        <>
          <div onClick={() => setRestoreHint(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 'var(--z-modal)' }} />
          <div className="card" style={{ position: 'fixed', top: '10vh', left: '50%', transform: 'translateX(-50%)', width: 'calc(100vw - 32px)', maxWidth: 720, zIndex: 'var(--z-modal)' }}>
            <div className="p-5" style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-semibold inline-flex items-center gap-1" style={{ color: 'var(--data-neg)' }}><Icon name="warning" size={13} /> Restore từ {restoreHint.name}</div>
                  <div className="text-xs muted mt-1">{restoreHint.note}</div>
                </div>
                <button className="lp-btn" style={{ height: 28, padding: '0 10px', fontSize: 12 }} onClick={() => setRestoreHint(null)}><Icon name="close" size={12} /></button>
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs muted mb-2">Chạy command dưới trên host machine hoặc trong container. <strong className="ink">Không có nút restore tự động</strong> — an toàn hơn khi làm tay.</div>
              <pre className="card-soft p-3 font-mono" style={{ fontSize: 11, whiteSpace: 'pre-wrap', overflow: 'auto', maxHeight: 300 }}>{restoreHint.command}</pre>
              <div className="flex gap-2 mt-3">
                <button className="lp-btn lp-btn-primary" onClick={() => copy(restoreHint.command)}>Copy command</button>
                <button className="lp-btn" onClick={() => setRestoreHint(null)}>Đóng</button>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="card-soft p-4 mt-5 text-xs muted">
        <strong className="ink">Cơ chế:</strong> Docker <code>backup</code> sidecar (Phase 18) chạy <code>pg_dump | gzip</code> mỗi <code>BACKUP_INTERVAL_HOURS</code> vào volume <code>./backups</code>. Retention sweep xoá file quá <code>BACKUP_RETENTION_DAYS</code> ngày.
        Manual backup (nút trên) spawn <code>pg_dump</code> trong webapp container ({dbKind === 'postgres' ? 'cần postgresql-client trong Docker image' : 'dùng fs.copyFile cho SQLite'}).
        Restore là <strong>manual</strong> để tránh tai nạn — làm theo hint command, backup DB hiện tại trước khi chạy.
      </div>
    </>
  );
}
