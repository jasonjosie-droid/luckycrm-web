'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { Icon, type IconName } from '@/components/shell/icons';

type Batch = { id: string; name: string; domains: string[]; createdAt: string; updatedAt: string };
type Snapshot = {
  domain: string;
  status: string;
  metrics?: { monthlyVisits?: number; bounceRate?: number; pagesPerVisit?: number } | null;
  extended?: { topCountries?: Array<{ country: string; share: number }>; monthlyTrend?: number[]; category?: string } | null;
  trend?: string | null;
  fetchedAt: string;
};
type Item = { domain: string; snapshot: Snapshot | null };
type Match = {
  creatives: number;
  advertisers: string[];
  firstShown: string | null;
  lastShown: string | null;
  maxDaysRunning: number;
  formats: string[];
};

type LogLevel = 'ok' | 'err' | 'run' | 'stop';
type LogEntry = { level: LogLevel; text: string; ts?: number };
const LEVEL_SLUG: Record<LogLevel, IconName> = {
  ok: 'check', err: 'close', run: 'play_arrow', stop: 'stop',
};

const PAGE_SIZES = ['100', '200', '300', '400', '500', 'all'];

export default function TrafficAnalysisClient() {
  const searchParams = useSearchParams();
  const incomingDomains = searchParams.get('domains');

  const [batches, setBatches] = useState<Batch[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string>('');
  const [items, setItems] = useState<Item[]>([]);
  const [matches, setMatches] = useState<Record<string, Match>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [manualInput, setManualInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState('100');
  const [page, setPage] = useState(1);

  const [enriching, setEnriching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const addLog = (level: LogLevel, text: string) => setLogs((p) => [...p.slice(-199), { level, text, ts: Date.now() }]);

  async function loadBatches() {
    const res = await fetch('/api/traffic-batches');
    const data = await res.json();
    if (data.ok) {
      setBatches(data.items);
      if (!activeBatchId && data.items.length) setActiveBatchId(data.items[0].id);
    }
  }

  async function loadBatch(id: string) {
    if (!id) { setItems([]); setMatches({}); return; }
    const res = await fetch(`/api/traffic-batches/${id}`);
    const data = await res.json();
    if (data.ok) setItems(data.items);
    setSelected(new Set());
    setPage(1);
  }

  async function loadMatching() {
    if (!activeBatchId) return;
    const res = await fetch(`/api/traffic-batches/${activeBatchId}/matching`);
    const data = await res.json();
    if (data.ok) { setMatches(data.matches); addLog('ok', `Matched ${Object.values(data.matches as Record<string, Match>).filter((m) => m.creatives > 0).length} domain có ad data`); }
  }

  useEffect(() => { loadBatches(); /* eslint-disable-next-line */ }, []);
  useEffect(() => { if (activeBatchId) loadBatch(activeBatchId); }, [activeBatchId]);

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
        addLog('ok', `Tạo batch "${name}" với ${lines.length} domain`);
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
    await fetch(`/api/traffic-batches/${activeBatchId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addDomains: lines }),
    });
    setManualInput('');
    loadBatch(activeBatchId);
    addLog('ok', `+${lines.length} domain`);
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

  async function enrichAll(onlyRetry = false) {
    if (!activeBatchId) return;
    const onlyDomains = onlyRetry
      ? items.filter((i) => !i.snapshot || i.snapshot.status === 'error' || i.snapshot.status === 'empty').map((i) => i.domain)
      : undefined;
    if (onlyRetry && (!onlyDomains || onlyDomains.length === 0)) { alert('Không có domain nào cần retry.'); return; }
    setEnriching(true);
    setProgress({ done: 0, total: onlyDomains?.length || items.length });
    setLogs([]);
    abortRef.current = new AbortController();
    try {
      const res = await fetch(`/api/traffic-batches/${activeBatchId}/enrich`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(onlyDomains ? { onlyDomains } : {}),
        signal: abortRef.current.signal,
      });
      if (!res.ok || !res.body) { addLog('err', `HTTP ${res.status}`); setEnriching(false); return; }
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
            if (ev.type === 'status') addLog('run', String(ev.message));
            else if (ev.type === 'progress') setProgress({ done: Number(ev.done), total: Number(ev.total) });
            else if (ev.type === 'enriched') addLog('ok', `${ev.domain}: ${ev.monthlyVisits ?? '?'} visits (${ev.trend})`);
            else if (ev.type === 'failed') addLog('err', `${ev.domain}: ${ev.error}`);
          } catch { /* skip */ }
        }
      }
      loadBatch(activeBatchId);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== 'The operation was aborted.') addLog('err', `Error: ${msg}`);
    } finally { setEnriching(false); }
  }

  function cancel() { abortRef.current?.abort(); }

  function toggle(domain: string) {
    const s = new Set(selected);
    s.has(domain) ? s.delete(domain) : s.add(domain);
    setSelected(s);
  }
  function toggleAll(v: boolean) {
    setSelected(v ? new Set(paged.map((i) => i.domain)) : new Set());
  }

  // File dropzone handler
  async function handleFile(file: File) {
    if (!activeBatchId) { alert('Chọn hoặc tạo batch trước khi import.'); return; }
    addLog('run', `Reading ${file.name}...`);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (!rows.length) { alert('File rỗng.'); return; }
      // Auto-detect column
      const firstRow = rows[0];
      const keys = Object.keys(firstRow);
      const domainKey = keys.find((k) => /^(domain|url|website|host)$/i.test(k.trim())) || keys[0];
      addLog('run', `Column detected: "${domainKey}" (${rows.length} rows)`);
      const domains = rows.map((r) => {
        const v = String(r[domainKey] || '').trim().toLowerCase();
        return v.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
      }).filter(Boolean);
      const uniq = [...new Set(domains)];
      const res = await fetch(`/api/traffic-batches/${activeBatchId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addDomains: uniq }),
      });
      const data = await res.json();
      if (data.ok) {
        addLog('ok', `+${uniq.length} domain từ ${file.name}`);
        loadBatch(activeBatchId);
      }
    } catch (err) {
      addLog('err', `Error import: ${(err as Error).message}`);
    }
  }

  // Export Google Sheet F→Q format
  function exportGoogleSheet() {
    if (!items.length) return;
    const rows = items.map((it) => {
      const s = it.snapshot;
      const m = matches[it.domain];
      return {
        Domain: it.domain,
        'Monthly visits': s?.metrics?.monthlyVisits ?? '',
        'Growth': '',
        Trend: s?.trend ?? '',
        Category: s?.extended?.category ?? '',
        'Bounce %': s?.metrics?.bounceRate != null ? (s.metrics.bounceRate * 100).toFixed(1) : '',
        'Pages/visit': s?.metrics?.pagesPerVisit ?? '',
        'Ad days': m?.maxDaysRunning ?? '',
        'Ad start': m?.firstShown ? new Date(m.firstShown).toLocaleDateString('vi-VN') : '',
        'Ad end': m?.lastShown ? new Date(m.lastShown).toLocaleDateString('vi-VN') : '',
        Advertiser: m?.advertisers?.join(' · ') ?? '',
        Network: '',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Traffic');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buf], { type: 'application/octet-stream' });
    downloadBlob(blob, `traffic-batch-${Date.now()}.xlsx`);
    addLog('ok', `Exported ${rows.length} domain to xlsx (F→Q format)`);
  }

  function exportCsv() {
    if (!items.length) return;
    const rows = items.map((it) => ({
      domain: it.domain,
      monthly_visits: it.snapshot?.metrics?.monthlyVisits ?? '',
      trend: it.snapshot?.trend ?? '',
      status: it.snapshot?.status ?? 'pending',
      creatives: matches[it.domain]?.creatives ?? 0,
      advertisers: matches[it.domain]?.advertisers?.join('|') ?? '',
    }));
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(','), ...rows.map((r: Record<string, unknown>) => keys.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv' }), `traffic-${Date.now()}.csv`);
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

  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(filtered.length / Number(pageSize)));
  const paged = pageSize === 'all' ? filtered : filtered.slice((page - 1) * Number(pageSize), page * Number(pageSize));

  const selectedList = [...selected];
  const bulkCampaignHref = selectedList.length ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedList.join('\n'))}` : '/campaigns/bulk-generator';
  const adsScannerHref = selectedList.length ? `/ads-scanner?domains=${encodeURIComponent(selectedList.join(','))}` : '/ads-scanner';
  // IA/N1b-1 · §3a V5 · nút "+ Tạo dự án" — domain đầu tiên (form thật N1b-2).
  const createProjectHref = selectedList.length ? `/affiliate-offers/new?domain=${encodeURIComponent(selectedList[0])}` : '/affiliate-offers/new';

  async function sendToSpyHub() {
    if (!selectedList.length) { alert('Chọn domain trước.'); return; }
    const res = await fetch('/api/spy-hub/domains', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains: selectedList, source: 'traffic' }),
    });
    const data = await res.json();
    alert(data.ok ? `${data.created.length} sang SpyHub (${data.skipped.length} skipped).` : `Error: ${data.error}`);
  }

  return (
    <div style={{ padding: 'var(--sp-6)', maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 'var(--sp-4)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--sp-4)', flexWrap: 'wrap' }}>
        <h1 className="text-2xl font-strong inline-flex items-center gap-2" style={{ margin: 'var(--sp-0)' }}><Icon name="trending_up" size={20} /> Traffic Analysis</h1>
        <span className="muted text-sm">Phân tích traffic domain và phát hiện xu hướng.</span>
      </div>

      <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
        <select value={activeBatchId} onChange={(e) => setActiveBatchId(e.target.value)} style={inp}>
          <option value="">— Chọn batch —</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.domains.length})</option>)}
        </select>
        <button type="button" onClick={createBatch} style={btn}>+ Batch mới</button>
        <button type="button" onClick={deleteBatch} disabled={!activeBatchId} style={btnDanger}>Xóa batch</button>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={loadMatching} disabled={!activeBatchId || !items.length} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="link" size={14} /> Matching record</button>
        <button type="button" onClick={() => enrichAll(true)} disabled={enriching || !items.length} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="refresh" size={14} /> Retry failed</button>
        <button type="button" onClick={() => enrichAll(false)} disabled={enriching || !items.length} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="rocket_launch" size={14} /> Enrich all ({items.length})</button>
        {enriching && <button type="button" onClick={cancel} style={{ ...btnDanger, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="stop" size={14} /> Dừng</button>}
      </div>

      {activeBatchId && (
        <>
          <div style={panel}>
            <div style={sectionTitle}>Thêm domain (thủ công hoặc file)</div>
            <textarea value={manualInput} onChange={(e) => setManualInput(e.target.value)} rows={3}
              placeholder="everbee.com&#10;heygen.com"
              style={{ ...inp, width: '100%', fontFamily: 'monospace', fontSize: 13 }} />
            <div style={{ marginTop: 'var(--sp-3)', display: 'flex', gap: 'var(--sp-3)' }}>
              <button type="button" onClick={addDomains} disabled={!manualInput.trim()} style={btnPrimary}>+ Thêm vào batch</button>
            </div>
            <label
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault(); setDragOver(false);
                const f = e.dataTransfer.files[0];
                if (f) handleFile(f);
              }}
              style={{
                marginTop: 'var(--sp-3)', display: 'block', padding: 'var(--sp-6)', textAlign: 'center',
                border: dragOver ? '2px dashed var(--badge-good-bg)' : '2px dashed var(--border-decorative)',
                background: dragOver ? 'var(--status-good-bg)' : 'var(--surface-raised)',
                borderRadius: 6, cursor: 'pointer',
              }}>
              <strong style={{ fontSize: 13 }}>Thả Excel/CSV vào đây hoặc bấm để chọn file</strong>
              <div style={{ ...muted, marginTop: 'var(--sp-2)' }}>.xlsx · .xls · .csv — auto detect column Domain/URL/Website/Host</div>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} style={{ display: 'none' }} />
            </label>
          </div>

          {(enriching || progress.total > 0) && (
            <div style={panel}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--sp-2b)', fontSize: 13 }}>
                <strong>Enrich progress</strong>
                <span style={muted}>{progress.done}/{progress.total}</span>
              </div>
              <div style={{ height: 8, background: 'var(--border-decorative)', borderRadius: 4, overflow: 'hidden', marginBottom: 'var(--sp-3)' }}>
                <div style={{ height: '100%', width: `${progress.total ? (progress.done / progress.total * 100) : 0}%`, background: 'var(--badge-good-bg)', transition: 'width 0.2s' }} />
              </div>
              <div style={{ background: 'var(--surface-console)', color: 'var(--text-on-console)', padding: 'var(--sp-3)', fontFamily: 'monospace', fontSize: 11, height: 160, overflow: 'auto', borderRadius: 6 }}>
                {logs.map((l, i) => (
                  <div key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', width: '100%' }}>
                    <Icon name={LEVEL_SLUG[l.level]} size={11} />
                    <span style={{ opacity: 0.6 }}>{l.ts ? new Date(l.ts).toLocaleTimeString() : ''}</span>
                    <span>{l.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
            <span style={muted}>Đã chọn {selected.size}/{filtered.length} · Tổng {items.length}</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={inp}>
              <option value="all">Tất cả trạng thái</option>
              <option value="pending">Pending (chưa enrich)</option>
              <option value="success">Success</option>
              <option value="empty">Empty</option>
              <option value="error">Error</option>
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm domain..." style={{ ...inp, flex: 1, minWidth: 200 }} />
            <span style={{ flex: 1 }} />
            <button type="button" onClick={sendToSpyHub} disabled={!selected.size} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="push_pin" size={13} /> SpyHub ({selected.size})</button>
            <Link href={adsScannerHref} style={{ ...(selected.size ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="radar" size={13} /> Quét Affiliate</Link>
            <Link href={bulkCampaignHref} style={{ ...(selected.size ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="rocket_launch" size={13} /> Bulk Campaign</Link>
            <Link href={createProjectHref} style={{ ...(selected.size ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="add_circle" size={13} /> Tạo dự án</Link>
            <button type="button" onClick={exportCsv} disabled={!items.length} style={btnSm}>CSV</button>
            <button type="button" onClick={exportGoogleSheet} disabled={!items.length} title="Xuất Excel định dạng cột F→Q cho Google Sheet" style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="description" size={12} /> XLSX cho Google Sheet</button>
            <button type="button" onClick={removeSelected} disabled={!selected.size} style={btnDanger}>Xóa đã chọn</button>
          </div>

          <div style={panel}>
            <div style={{ overflowX: 'auto' }}>
              <table className="lp-table" style={{ ...tableStyle, minWidth: 1100 }}>
                <thead><tr style={tableHead}>
                  <th style={th}><input type="checkbox" className="lp-checkbox" checked={paged.length > 0 && paged.every((i) => selected.has(i.domain))} onChange={(e) => toggleAll(e.target.checked)} /></th>
                  <th style={th}>Domain</th><th style={th}>Status</th>
                  <th style={{ ...th, textAlign: 'right' }}>Monthly visits</th>
                  <th style={th}>Trend</th><th style={{ ...th, textAlign: 'right' }}>Bounce</th>
                  <th style={{ ...th, textAlign: 'right' }}>Ads (creatives)</th>
                  <th style={th}>Ad days</th><th style={th}>Ad range</th>
                  <th style={th}>Advertiser</th><th style={th}>Enriched</th>
                </tr></thead>
                <tbody>
                  {paged.length === 0 && <tr><td colSpan={11} style={emptyRow}>Batch rỗng hoặc filter không có kết quả.</td></tr>}
                  {paged.map((it) => {
                    const m = matches[it.domain];
                    return (
                      <tr key={it.domain} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                        <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(it.domain)} onChange={() => toggle(it.domain)} /></td>
                        <td style={{ ...td, fontFamily: 'monospace' }}>{it.domain}</td>
                        <td style={td}><StatusBadge status={it.snapshot?.status || 'pending'} /></td>
                        <td style={{ ...td, textAlign: 'right' }}>{fmtNumber(it.snapshot?.metrics?.monthlyVisits)}</td>
                        <td style={td}><TrendBadge trend={it.snapshot?.trend || null} /></td>
                        <td style={{ ...td, textAlign: 'right' }}>{it.snapshot?.metrics?.bounceRate ? `${(it.snapshot.metrics.bounceRate * 100).toFixed(1)}%` : '—'}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{m?.creatives ?? '—'}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{m?.maxDaysRunning || '—'}</td>
                        <td style={{ ...td, fontSize: 11 }}>
                          {m?.firstShown && m?.lastShown ? `${new Date(m.firstShown).toLocaleDateString('vi-VN')} → ${new Date(m.lastShown).toLocaleDateString('vi-VN')}` : '—'}
                        </td>
                        <td style={{ ...td, fontSize: 11 }}>{m?.advertisers?.slice(0, 2).join(' · ') || '—'}{m && m.advertisers.length > 2 ? ` +${m.advertisers.length - 2}` : ''}</td>
                        <td style={{ ...td, fontSize: 11, color: 'var(--text-secondary)' }}>{it.snapshot ? new Date(it.snapshot.fetchedAt).toLocaleString('vi-VN') : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--sp-4)', borderTop: '1px solid var(--border-decorative)', paddingTop: 'var(--sp-4)' }}>
              <span style={muted}>Trang {page}/{totalPages} · {filtered.length} filtered</span>
              <div style={{ display: 'flex', gap: 'var(--sp-2b)', alignItems: 'center' }}>
                <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} style={btnSm}>Trước</button>
                <select value={pageSize} onChange={(e) => { setPageSize(e.target.value); setPage(1); }} style={inp}>
                  {PAGE_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
                <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} style={btnSm}>Sau</button>
              </div>
            </div>
          </div>
        </>
      )}

      {!activeBatchId && (
        <div style={{ ...panel, textAlign: 'center', color: 'var(--text-secondary)', padding: 'var(--sp-9)' }}>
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
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string; label: string }> = {
    pending: { bg: 'var(--surface-raised)', fg: 'var(--text-primary)', label: 'Pending' },
    success: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)', label: 'Success' },
    empty: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)', label: 'Empty' },
    error: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)', label: 'Error' },
  };
  const s = map[status] || { bg: 'var(--surface-raised)', fg: 'var(--text-primary)', label: status };
  return <span style={{ padding: 'var(--sp-1) var(--sp-3)', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{s.label}</span>;
}
function TrendBadge({ trend }: { trend: string | null }) {
  if (!trend) return <span>—</span>;
  const meta: Record<string, { bg: string; fg: string }> = {
    Uptrend: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)' },
    Downtrend: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)' },
    Neutral: { bg: 'var(--surface-raised)', fg: 'var(--text-primary)' },
    Insufficient: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' },
  };
  const s = meta[trend] || { bg: 'var(--surface-raised)', fg: 'var(--text-primary)' };
  return (
    <span style={{ padding: 'var(--sp-1) var(--sp-3)', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
      {trend === 'Uptrend' ? <Icon name="trending_up" size={11} />
        : trend === 'Downtrend' ? <Icon name="trending_down" size={11} />
        : trend === 'Neutral' ? <Icon name="trending_flat" size={11} />
        : <Icon name="help_outline" size={11} />}
      {trend}
    </span>
  );
}

const panel: React.CSSProperties = { background: 'white', border: '1px solid var(--border-decorative)', borderRadius: 8, padding: 'var(--sp-5)' };
const sectionTitle: React.CSSProperties = { fontSize: 13, fontWeight: 600, marginBottom: 'var(--sp-3)', color: 'var(--status-good-fg)', textTransform: 'uppercase', letterSpacing: 'var(--ls-normal)' };
const inp: React.CSSProperties = { padding: 'var(--sp-2b) var(--sp-3)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 13 };
const btn: React.CSSProperties = { padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500, textDecoration: 'none', display: 'inline-block' };
const btnPrimary: React.CSSProperties = { ...btn, background: 'var(--badge-good-bg)', color: 'white', border: '1px solid var(--status-good-fg)' };
const btnDanger: React.CSSProperties = { ...btn, background: 'var(--badge-bad-bg)', color: 'white', border: '1px solid var(--status-bad-fg)' };
const btnDisabled: React.CSSProperties = { ...btn, background: 'var(--border-decorative)', color: 'var(--text-secondary)', cursor: 'not-allowed', pointerEvents: 'none' };
const btnSm: React.CSSProperties = { ...btn, padding: 'var(--sp-2) var(--sp-3)', fontSize: 12 };
const muted: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: 12 };
const th: React.CSSProperties = { padding: 'var(--sp-3) var(--sp-2b)', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' };
const td: React.CSSProperties = { padding: 'var(--sp-2b)', verticalAlign: 'middle' };
const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const tableHead: React.CSSProperties = { background: 'var(--surface-page)' };
const emptyRow: React.CSSProperties = { padding: 'var(--sp-6)', textAlign: 'center', color: 'var(--muted)' };
