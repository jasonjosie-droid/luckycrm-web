'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

type Platform = 'rewardful' | 'goaffpro' | 'uppromote';

type Program = {
  id: string;
  platform: string;
  externalId: string;
  name: string;
  domain?: string | null;
  signupUrl?: string | null;
  commission?: string | null;
  commissionType?: string | null;
  cookieDuration?: string | null;
  currency?: string | null;
  status: string;
  network?: string | null;
  crawledAt: string;
  updatedAt: string;
};

const PLATFORMS: Array<{ key: Platform; label: string; hint: string }> = [
  { key: 'rewardful', label: 'REWARDFUL', hint: 'Incremental discovery từ seed + CT logs (crt.sh, CertSpotter, HackerTarget)' },
  { key: 'goaffpro', label: 'GOAFFPRO', hint: 'Public program list crawl' },
  { key: 'uppromote', label: 'UPPROMOTE', hint: 'Marketplace crawl (cần Bearer token trong Settings → Crawler tokens)' },
];

const STATUS_OPTIONS = [
  { v: 'all', l: 'Tất cả' },
  { v: 'active', l: 'Active' },
  { v: 'candidate', l: 'Candidate' },
  { v: 'confirmed', l: 'Confirmed' },
  { v: 'unverified', l: 'Unverified' },
  { v: 'inactive', l: 'Inactive/Closed' },
  { v: 'unknown', l: 'Unknown/Error' },
];

export default function AffiliateProgramsClient() {
  const [platform, setPlatform] = useState<Platform>('rewardful');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Program[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [crawling, setCrawling] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [logs, setLogs] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const addLog = (m: string) => setLogs((p) => [...p.slice(-199), `${new Date().toLocaleTimeString()} ${m}`]);

  async function load() {
    setLoading(true);
    try {
      const p = new URLSearchParams({ platform, status });
      if (search) p.set('q', search);
      const res = await fetch(`/api/affiliate-programs?${p}`);
      const data = await res.json();
      if (data.ok) {
        setItems(data.items);
        setTotal(data.total);
        setCounts(data.platformCounts || {});
      }
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); setSelected(new Set()); /* eslint-disable-next-line */ }, [platform, status, search]);

  async function startCrawl() {
    setCrawling(true);
    setProgress({ done: 0, total: 0 });
    setLogs([]);
    abortRef.current = new AbortController();
    addLog(`▶ Trigger crawl ${platform}...`);
    try {
      const res = await fetch(`/api/crawl/${platform}?limit=500`, { signal: abortRef.current.signal });
      if (!res.ok || !res.body) { addLog(`HTTP ${res.status}`); setCrawling(false); return; }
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
            else if (ev.type === 'progress') setProgress({ done: Number(ev.done) || 0, total: Number(ev.total) || 0 });
            else if (ev.type === 'program') addLog(`+ ${ev.name}`);
            else if (ev.type === 'done') addLog(`✅ Done. Total: ${ev.total}`);
            else if (ev.type === 'error') addLog(`ERROR: ${ev.message}`);
          } catch { /* skip */ }
        }
      }
      load();
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== 'The operation was aborted.') addLog(`Error: ${msg}`);
    } finally { setCrawling(false); }
  }

  function cancel() { abortRef.current?.abort(); }

  function toggle(id: string) {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  }
  function toggleAll(v: boolean) {
    setSelected(v ? new Set(items.map((i) => i.id)) : new Set());
  }

  async function sendToSpyHub() {
    const domains = items.filter((i) => selected.has(i.id) && i.domain).map((i) => i.domain!);
    if (!domains.length) { alert('Chọn ít nhất 1 program có domain.'); return; }
    const res = await fetch('/api/spy-hub/domains', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains, source: 'affiliate' }),
    });
    const data = await res.json();
    alert(data.ok ? `✅ ${data.created.length} sang SpyHub (${data.skipped.length} skipped).` : `Error: ${data.error}`);
  }

  const selectedDomains = items.filter((i) => selected.has(i.id) && i.domain).map((i) => i.domain!);
  const trafficHref = selectedDomains.length ? `/traffic-analysis?domains=${encodeURIComponent(selectedDomains.join(','))}` : '/traffic-analysis';
  const bulkCampaignHref = selectedDomains.length ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedDomains.join('\n'))}` : '/campaigns/bulk-generator';

  const currentHint = PLATFORMS.find((p) => p.key === platform)?.hint || '';

  return (
    <div style={{ padding: 20, maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>🤝 Affiliate Programs</h1>
        <span style={muted}>Rewardful + GoAffPro + UpPromote discovery · Port LuckyAds affiliateModule</span>
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #e5e7eb' }}>
        {PLATFORMS.map((p) => (
          <button key={p.key} type="button" onClick={() => setPlatform(p.key)} style={{
            padding: '10px 16px',
            background: platform === p.key ? 'white' : 'transparent',
            border: 0,
            borderBottom: platform === p.key ? '2px solid #188038' : '2px solid transparent',
            color: platform === p.key ? '#0d5b2b' : '#6b7280',
            fontWeight: platform === p.key ? 700 : 500,
            cursor: 'pointer',
            fontSize: 13,
          }}>{p.label} <span style={{ opacity: 0.7 }}>({counts[p.key] || 0})</span></button>
        ))}
      </div>

      <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0d5b2b' }}>{platform.toUpperCase()} CRAWLER</div>
          <div style={muted}>{currentHint}</div>
        </div>
        <button type="button" onClick={startCrawl} disabled={crawling} style={btnPrimary}>▶ START CRAWL</button>
        {crawling && <button type="button" onClick={cancel} style={btnDanger}>⏹ STOP</button>}
      </div>

      {(crawling || progress.total > 0) && (
        <div style={panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
            <strong>Crawl progress</strong>
            <span style={muted}>{progress.done}{progress.total ? `/${progress.total}` : ''}</span>
          </div>
          {progress.total > 0 && (
            <div style={{ height: 8, background: '#eee', borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}>
              <div style={{ height: '100%', width: `${(progress.done / progress.total * 100)}%`, background: '#188038', transition: 'width 0.2s' }} />
            </div>
          )}
          <div style={{ background: '#0b1120', color: '#7ee6a1', padding: 10, fontFamily: 'monospace', fontSize: 11, height: 200, overflow: 'auto', borderRadius: 6 }}>
            {logs.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>
      )}

      <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <span style={muted}>{selected.size} / {items.length} selected · {total} total {platform}</span>
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={inp}>
          {STATUS_OPTIONS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
        </select>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search programs..." style={{ ...inp, flex: 1, minWidth: 200 }} />
        <span style={{ flex: 1 }} />
        <button type="button" onClick={sendToSpyHub} disabled={!selected.size} style={btn}>📌 SpyHub ({selected.size})</button>
        <Link href={trafficHref} style={selected.size ? btnPrimary : btnDisabled}>📊 Traffic</Link>
        <Link href={bulkCampaignHref} style={selected.size ? btnPrimary : btnDisabled}>🚀 Bulk Campaign</Link>
      </div>

      <div style={panel}>
        <table style={tableStyle}>
          <thead><tr style={tableHead}>
            <th style={th}><input type="checkbox" checked={items.length > 0 && selected.size === items.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
            <th style={th}>Program</th><th style={th}>Domain</th><th style={th}>Commission</th>
            <th style={th}>Cookie</th><th style={th}>Network</th><th style={th}>Status</th><th style={th}>Crawled</th>
          </tr></thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={emptyRow}>Đang tải...</td></tr>}
            {!loading && items.length === 0 && (
              <tr><td colSpan={8} style={emptyRow}>Chưa có program. Bấm START CRAWL để discover.</td></tr>
            )}
            {items.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={td}><input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></td>
                <td style={{ ...td, fontWeight: 600 }}>
                  {p.signupUrl ? <a href={p.signupUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#188038' }}>{p.name} ↗</a> : p.name}
                </td>
                <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{p.domain || '—'}</td>
                <td style={td}>{p.commission || '—'}{p.commissionType ? <span style={muted}> · {p.commissionType}</span> : null}</td>
                <td style={td}>{p.cookieDuration || '—'}</td>
                <td style={td}>{p.network || '—'}</td>
                <td style={td}><StatusBadge status={p.status} /></td>
                <td style={{ ...td, fontSize: 12, color: '#6b7280' }}>{new Date(p.crawledAt).toLocaleDateString('vi-VN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    active: { bg: '#e6f4ea', fg: '#0d5b2b' },
    candidate: { bg: '#dbeafe', fg: '#1e40af' },
    confirmed: { bg: '#dcfce7', fg: '#166534' },
    unverified: { bg: '#fef3c7', fg: '#92400e' },
    inactive: { bg: '#fee2e2', fg: '#991b1b' },
    unknown: { bg: '#eee', fg: '#333' },
    new: { bg: '#e0e7ff', fg: '#3730a3' },
    changed: { bg: '#fce7f3', fg: '#9d174d' },
  };
  const s = map[status] || { bg: '#eee', fg: '#333' };
  return <span style={{ padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{status}</span>;
}

const panel: React.CSSProperties = { background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16 };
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
