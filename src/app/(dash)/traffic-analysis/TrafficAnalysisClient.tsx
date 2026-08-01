'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

type Batch = { id: string; name: string; domains: string[]; createdAt: string; updatedAt: string };
type Snapshot = {
  domain: string;
  status: string;
  metrics?: { monthlyVisits?: number; bounceRate?: number; pagesPerVisit?: number } | null;
  trend?: string | null;
  fetchedAt: string;
};
type Item = { domain: string; snapshot: Snapshot | null };

export default function TrafficAnalysisClient() {
  const searchParams = useSearchParams();
  const incomingDomains = searchParams.get('domains');

  const [batches, setBatches] = useState<Batch[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string>('');
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [manualInput, setManualInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [enriching, setEnriching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [logs, setLogs] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const addLog = (m: string) => setLogs((p) => [...p.slice(-199), `${new Date().toLocaleTimeString()} ${m}`]);

  async function loadBatches() {
    const res = await fetch('/api/traffic-batches');
    const data = await res.json();
    if (data.ok) {
      setBatches(data.items);
      if (!activeBatchId && data.items.length) setActiveBatchId(data.items[0].id);
    }
  }

  async function loadBatch(id: string) {
    if (!id) { setItems([]); return; }
    const res = await fetch(`/api/traffic-batches/${id}`);
    const data = await res.json();
    if (data.ok) setItems(data.items);
    setSelected(new Set());
  }

  useEffect(() => { loadBatches(); /* eslint-disable-next-line */ }, []);
  useEffect(() => { if (activeBatchId) loadBatch(activeBatchId); }, [activeBatchId]);

  // Auto-create batch từ URL param ?domains=
  useEffect(() => {
    if (!incomingDomains || batches.length === 0) return;
    const lines = incomingDomains.split(/[,\r\n]+/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    const name = `Import ${new Date().toLocaleString('vi-VN')}`;
    (async () => {
      const res = await fetch('/api/traffic-batches', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, domains: lines }),
      });
      const data = await res.json();
      if (data.ok) {
        setActiveBatchId(data.batch.id);
        loadBatches();
        addLog(`✅ Tạo batch "${name}" với ${lines.length} domain`);
        // Clear URL param
        window.history.replaceState({}, '', '/traffic-analysis');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingDomains, batches.length === 0]);

  async function createBatch() {
    const name = prompt('Tên batch mới:');
    if (!name?.trim()) return;
    const res = await fetch('/api/traffic-batches', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), domains: [] }),
    });
    const data = await res.json();
    if (data.ok) { setActiveBatchId(data.batch.id); loadBatches(); }
  }

  async function deleteBatch() {
    if (!activeBatchId || !confirm('Xoá batch này? (không thể hoàn tác)')) return;
    await fetch(`/api/traffic-batches?id=${activeBatchId}`, { method: 'DELETE' });
    setActiveBatchId('');
    loadBatches();
  }

  async function addDomains() {
    if (!activeBatchId) { alert('Chọn batch trước.'); return; }
    const lines = manualInput.split(/[\r\n,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!lines.length) return;
    const res = await fetch(`/api/traffic-batches/${activeBatchId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addDomains: lines }),
    });
    const data = await res.json();
    if (data.ok) { setManualInput(''); loadBatch(activeBatchId); addLog(`+${lines.length} domain`); }
  }

  async function removeSelected() {
    if (!selected.size) return;
    if (!confirm(`Xoá ${selected.size} domain khỏi batch?`)) return;
    await fetch(`/api/traffic-batches/${activeBatchId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeDomains: [...selected] }),
    });
    loadBatch(activeBatchId);
  }

  async function enrichAll() {
    if (!activeBatchId) return;
    setEnriching(true);
    setProgress({ done: 0, total: items.length });
    setLogs([]);
    abortRef.current = new AbortController();
    try {
      const res = await fetch(`/api/traffic-batches/${activeBatchId}/enrich`, {
        method: 'POST',
        signal: abortRef.current.signal,
      });
      if (!res.ok || !res.body) { addLog(`HTTP ${res.status}`); setEnriching(false); return; }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          if (!part.startsWith('data:')) continue;
          try {
            const ev = JSON.parse(part.slice(5).trim()) as { type?: string; [k: string]: unknown };
            if (ev.type === 'status') addLog(String(ev.message));
            else if (ev.type === 'progress') setProgress({ done: Number(ev.done), total: Number(ev.total) });
            else if (ev.type === 'enriched') addLog(`✅ ${ev.domain}: ${ev.monthlyVisits ?? '?'} visits (${ev.trend})`);
            else if (ev.type === 'failed') addLog(`❌ ${ev.domain}: ${ev.error}`);
          } catch { /* skip */ }
        }
      }
      loadBatch(activeBatchId);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== 'The operation was aborted.') addLog(`Error: ${msg}`);
    } finally { setEnriching(false); }
  }

  function cancel() { abortRef.current?.abort(); }

  function toggle(domain: string) {
    const s = new Set(selected);
    s.has(domain) ? s.delete(domain) : s.add(domain);
    setSelected(s);
  }
  function toggleAll(v: boolean) {
    setSelected(v ? new Set(filtered.map((i) => i.domain)) : new Set());
  }

  const filtered = items.filter((it) => {
    if (search && !it.domain.includes(search.toLowerCase())) return false;
    if (statusFilter === 'all') return true;
    if (statusFilter === 'pending') return !it.snapshot;
    if (statusFilter === 'success') return it.snapshot?.status === 'success';
    if (statusFilter === 'empty') return it.snapshot?.status === 'empty';
    if (statusFilter === 'error') return it.snapshot?.status === 'error';
    return true;
  });

  const selectedList = [...selected];
  const bulkCampaignHref = selectedList.length
    ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedList.join('\n'))}`
    : '/campaigns/bulk-generator';
  const adsScannerHref = selectedList.length
    ? `/ads-scanner?domains=${encodeURIComponent(selectedList.join(','))}`
    : '/ads-scanner';

  async function sendToSpyHub() {
    if (!selectedList.length) { alert('Chọn domain trước.'); return; }
    const res = await fetch('/api/spy-hub/domains', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains: selectedList, source: 'traffic' }),
    });
    const data = await res.json();
    alert(data.ok ? `✅ ${data.created.length} sang SpyHub (${data.skipped.length} skipped).` : `Error: ${data.error}`);
  }

  return (
    <div style={{ padding: 20, maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>📊 Traffic Analysis</h1>
        <span style={muted}>SimilarWeb + trend detection · Port LuckyAds researchModule</span>
      </div>

      <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <select value={activeBatchId} onChange={(e) => setActiveBatchId(e.target.value)} style={inp}>
          <option value="">— Chọn batch —</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.domains.length})</option>)}
        </select>
        <button type="button" onClick={createBatch} style={btn}>+ Batch mới</button>
        <button type="button" onClick={deleteBatch} disabled={!activeBatchId} style={btnDanger}>Xóa batch</button>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={enrichAll} disabled={enriching || !items.length} style={btnPrimary}>🚀 Enrich all ({items.length})</button>
        {enriching && <button type="button" onClick={cancel} style={btnDanger}>⏹ Dừng</button>}
      </div>

      {activeBatchId && (
        <>
          <div style={panel}>
            <div style={sectionTitle}>Thêm domain thủ công</div>
            <textarea value={manualInput} onChange={(e) => setManualInput(e.target.value)} rows={3}
              placeholder="everbee.com&#10;heygen.com"
              style={{ ...inp, width: '100%', fontFamily: 'monospace', fontSize: 13 }} />
            <div style={{ marginTop: 8 }}>
              <button type="button" onClick={addDomains} disabled={!manualInput.trim()} style={btnPrimary}>+ Thêm vào batch</button>
            </div>
          </div>

          {(enriching || progress.total > 0) && (
            <div style={panel}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                <strong>Enrich progress</strong>
                <span style={muted}>{progress.done}/{progress.total}</span>
              </div>
              <div style={{ height: 8, background: '#eee', borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}>
                <div style={{ height: '100%', width: `${progress.total ? (progress.done / progress.total * 100) : 0}%`, background: '#188038', transition: 'width 0.2s' }} />
              </div>
              <div style={{ background: '#0b1120', color: '#7ee6a1', padding: 10, fontFamily: 'monospace', fontSize: 11, height: 160, overflow: 'auto', borderRadius: 6 }}>
                {logs.map((l, i) => <div key={i}>{l}</div>)}
              </div>
            </div>
          )}

          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={muted}>{selected.size} / {filtered.length} selected · {items.length} total</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={inp}>
              <option value="all">Tất cả trạng thái</option>
              <option value="pending">Pending (chưa enrich)</option>
              <option value="success">Success</option>
              <option value="empty">Empty</option>
              <option value="error">Error</option>
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm domain..." style={{ ...inp, flex: 1, minWidth: 200 }} />
            <span style={{ flex: 1 }} />
            <button type="button" onClick={sendToSpyHub} disabled={!selected.size} style={btn}>📌 SpyHub ({selected.size})</button>
            <Link href={adsScannerHref} style={selected.size ? btnPrimary : btnDisabled}>🎯 Quét Affiliate</Link>
            <Link href={bulkCampaignHref} style={selected.size ? btnPrimary : btnDisabled}>🚀 Bulk Campaign</Link>
            <button type="button" onClick={removeSelected} disabled={!selected.size} style={btnDanger}>Xóa đã chọn</button>
          </div>

          <div style={panel}>
            <table style={tableStyle}>
              <thead><tr style={tableHead}>
                <th style={th}><input type="checkbox" checked={filtered.length > 0 && selected.size === filtered.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
                <th style={th}>Domain</th><th style={th}>Status</th>
                <th style={{ ...th, textAlign: 'right' }}>Monthly visits</th>
                <th style={th}>Trend</th><th style={th}>Bounce</th>
                <th style={th}>Enriched at</th>
              </tr></thead>
              <tbody>
                {filtered.length === 0 && <tr><td colSpan={7} style={emptyRow}>Batch rỗng hoặc filter không có kết quả.</td></tr>}
                {filtered.map((it) => (
                  <tr key={it.domain} style={{ borderBottom: '1px solid #eee' }}>
                    <td style={td}><input type="checkbox" checked={selected.has(it.domain)} onChange={() => toggle(it.domain)} /></td>
                    <td style={{ ...td, fontFamily: 'monospace' }}>{it.domain}</td>
                    <td style={td}><StatusBadge status={it.snapshot?.status || 'pending'} /></td>
                    <td style={{ ...td, textAlign: 'right' }}>{fmtNumber(it.snapshot?.metrics?.monthlyVisits)}</td>
                    <td style={td}><TrendBadge trend={it.snapshot?.trend || null} /></td>
                    <td style={{ ...td, textAlign: 'right' }}>{it.snapshot?.metrics?.bounceRate ? `${(it.snapshot.metrics.bounceRate * 100).toFixed(1)}%` : '—'}</td>
                    <td style={{ ...td, fontSize: 12, color: '#6b7280' }}>{it.snapshot ? new Date(it.snapshot.fetchedAt).toLocaleString('vi-VN') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!activeBatchId && (
        <div style={{ ...panel, textAlign: 'center', color: '#6b7280', padding: 40 }}>
          Chưa có batch nào. Bấm <strong>+ Batch mới</strong> hoặc gửi domain từ SpyHub / Ads Scanner.
        </div>
      )}
    </div>
  );
}

function fmtNumber(n?: number | null) {
  if (n == null) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string; label: string }> = {
    pending: { bg: '#eee', fg: '#333', label: 'Pending' },
    success: { bg: '#e6f4ea', fg: '#0d5b2b', label: 'Success' },
    empty: { bg: '#fef3c7', fg: '#92400e', label: 'Empty' },
    error: { bg: '#fee2e2', fg: '#991b1b', label: 'Error' },
  };
  const s = map[status] || { bg: '#eee', fg: '#333', label: status };
  return <span style={{ padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{s.label}</span>;
}
function TrendBadge({ trend }: { trend: string | null }) {
  if (!trend) return <span>—</span>;
  const map: Record<string, { bg: string; fg: string; icon: string }> = {
    Uptrend: { bg: '#e6f4ea', fg: '#0d5b2b', icon: '↗' },
    Downtrend: { bg: '#fee2e2', fg: '#991b1b', icon: '↘' },
    Neutral: { bg: '#eee', fg: '#374151', icon: '→' },
    Insufficient: { bg: '#fef3c7', fg: '#92400e', icon: '?' },
  };
  const s = map[trend] || { bg: '#eee', fg: '#333', icon: '?' };
  return <span style={{ padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{s.icon} {trend}</span>;
}

const panel: React.CSSProperties = { background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16 };
const sectionTitle: React.CSSProperties = { fontSize: 13, fontWeight: 700, marginBottom: 10, color: '#0d5b2b', textTransform: 'uppercase', letterSpacing: 0.5 };
const inp: React.CSSProperties = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 13 };
const btn: React.CSSProperties = { padding: '8px 14px', background: '#f3f4f6', color: '#111', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500, textDecoration: 'none', display: 'inline-block' };
const btnPrimary: React.CSSProperties = { ...btn, background: '#188038', color: 'white', border: '1px solid #0d5b2b' };
const btnDanger: React.CSSProperties = { ...btn, background: '#dc2626', color: 'white', border: '1px solid #991b1b' };
const btnDisabled: React.CSSProperties = { ...btn, background: '#e5e7eb', color: '#9ca3af', cursor: 'not-allowed', pointerEvents: 'none' };
const muted: React.CSSProperties = { color: '#6b7280', fontSize: 12 };
const th: React.CSSProperties = { padding: '8px 6px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#374151' };
const td: React.CSSProperties = { padding: '6px', verticalAlign: 'middle' };
const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const tableHead: React.CSSProperties = { background: '#f5f7fb' };
const emptyRow: React.CSSProperties = { padding: 20, textAlign: 'center', color: '#666' };
