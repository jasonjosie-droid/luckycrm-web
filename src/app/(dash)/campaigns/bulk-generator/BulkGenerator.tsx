'use client';

import { useState, useRef } from 'react';

type ProgressEvent =
  | { type: 'status'; message: string }
  | { type: 'progress'; done: number; total: number; percent: number }
  | { type: 'generated'; domain: string; brand: string; filename: string; warnings: string[]; size: number }
  | { type: 'failed'; domain: string; error: string }
  | { type: 'done'; total: number; zipped: boolean; zipName?: string; zipBase64?: string; zipError?: string }
  | { type: 'error'; message: string };

const CAMPAIGN_TYPES = ['physical', 'saas', 'tool', 'hosting', 'supplements'] as const;
const CURRENCIES = ['UAH', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'JPY', 'KRW', 'THB', 'PHP', 'VND'];
const MODELS = [
  'gemini-2.5-flash', 'gemini-2.5-flash-lite',
  'gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4.1-nano',
];

export default function BulkGenerator() {
  const [domainsText, setDomainsText] = useState('');
  const [type, setType] = useState<typeof CAMPAIGN_TYPES[number]>('physical');
  const [format, setFormat] = useState<'full' | 'compact'>('full');
  const [pending, setPending] = useState(true);
  const [manualCpc, setManualCpc] = useState(false);
  const [currency, setCurrency] = useState('UAH');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [prefix, setPrefix] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [logs, setLogs] = useState<string[]>([]);
  const [generated, setGenerated] = useState<Array<{ domain: string; brand: string; filename: string; warnings: string[]; size: number }>>([]);
  const [failed, setFailed] = useState<Array<{ domain: string; error: string }>>([]);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const addLog = (msg: string) => setLogs((prev) => [...prev.slice(-99), `${new Date().toLocaleTimeString()} ${msg}`]);

  const start = async () => {
    const domains = domainsText.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!domains.length) return;
    setRunning(true);
    setProgress({ done: 0, total: domains.length });
    setLogs([]);
    setGenerated([]);
    setFailed([]);
    setDownloadUrl(null);
    abortRef.current = new AbortController();

    try {
      const res = await fetch('/api/bulk-campaign/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domains, type, format, pending, manualCpc, currency, model,
          filenamePrefix: prefix || undefined,
          negatives: true,
        }),
        signal: abortRef.current.signal,
      });
      if (!res.ok || !res.body) {
        addLog(`HTTP ${res.status}`);
        setRunning(false);
        return;
      }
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
            const ev: ProgressEvent = JSON.parse(part.slice(5).trim());
            if (ev.type === 'status') addLog(ev.message);
            else if (ev.type === 'progress') setProgress({ done: ev.done, total: ev.total });
            else if (ev.type === 'generated') {
              setGenerated((prev) => [...prev, { domain: ev.domain, brand: ev.brand, filename: ev.filename, warnings: ev.warnings, size: ev.size }]);
              addLog(`✅ ${ev.filename} (${(ev.size / 1024).toFixed(1)} KB)`);
            } else if (ev.type === 'failed') {
              setFailed((prev) => [...prev, { domain: ev.domain, error: ev.error }]);
              addLog(`❌ ${ev.domain}: ${ev.error}`);
            } else if (ev.type === 'done') {
              addLog(`Done. Zipped: ${ev.zipped}${ev.zipError ? ` (${ev.zipError})` : ''}`);
              if (ev.zipped && ev.zipBase64 && ev.zipName) {
                const bin = atob(ev.zipBase64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                const blob = new Blob([bytes], { type: 'application/zip' });
                setDownloadUrl(URL.createObjectURL(blob));
                addLog(`📦 ${ev.zipName} ready to download`);
              }
            } else if (ev.type === 'error') {
              addLog(`ERROR: ${ev.message}`);
            }
          } catch { /* skip parse err */ }
        }
      }
    } catch (err) {
      addLog(`Error: ${(err as Error).message}`);
    } finally {
      setRunning(false);
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
  };

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>🎯 Bulk Campaign Generator</h1>
      <p style={{ color: '#666', marginBottom: 20 }}>Port từ LuckyAds — 5 template × 29 currency × AI. Yêu cầu GEMINI_API_KEY hoặc OPENAI_API_KEY env.</p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Domains (1 dòng / domain, có thể kèm ref: <code>example.com?sca_ref=abc</code>)</label>
          <textarea
            value={domainsText} onChange={(e) => setDomainsText(e.target.value)}
            rows={10} style={{ width: '100%', fontFamily: 'monospace', fontSize: 13, padding: 8 }}
            placeholder="everbee.com&#10;heygen.com&#10;jasper.ai?ref=xxx"
            disabled={running}
          />
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          <label>Loại template
            <select value={type} onChange={(e) => setType(e.target.value as typeof CAMPAIGN_TYPES[number])} disabled={running} style={{ width: '100%', padding: 6 }}>
              {CAMPAIGN_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>Format
            <select value={format} onChange={(e) => setFormat(e.target.value as 'full' | 'compact')} disabled={running} style={{ width: '100%', padding: 6 }}>
              <option value="full">Full (15HL/4desc)</option>
              <option value="compact">Compact (9HL/2desc)</option>
            </select>
          </label>
          <label>Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={running} style={{ width: '100%', padding: 6 }}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Model
            <select value={model} onChange={(e) => setModel(e.target.value)} disabled={running} style={{ width: '100%', padding: 6 }}>
              {MODELS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label>Filename prefix (tuỳ chọn)
            <input value={prefix} onChange={(e) => setPrefix(e.target.value)} disabled={running} style={{ width: '100%', padding: 6 }} placeholder="ví dụ: JASON-01" />
          </label>
          <div style={{ display: 'flex', gap: 12 }}>
            <label><input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} disabled={running} /> PENDING (+90d start)</label>
            <label><input type="checkbox" checked={manualCpc} onChange={(e) => setManualCpc(e.target.checked)} disabled={running} /> Manual CPC</label>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button onClick={start} disabled={running || !domainsText.trim()} style={{ padding: '10px 20px', fontWeight: 600, background: '#0070f3', color: 'white', border: 0, cursor: 'pointer' }}>
          🚀 Generate {domainsText.split(/[\r\n,;]+/).filter((s) => s.trim()).length} domain
        </button>
        {running && <button onClick={cancel} style={{ padding: '10px 20px', background: '#d33', color: 'white', border: 0, cursor: 'pointer' }}>⛔ Dừng</button>}
        {downloadUrl && <a href={downloadUrl} download="bulkCampaign.zip" style={{ padding: '10px 20px', background: '#0a0', color: 'white', textDecoration: 'none', display: 'inline-block' }}>📦 Tải Zip</a>}
      </div>

      {(running || progress.total > 0) && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ height: 8, background: '#eee', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(progress.done / Math.max(1, progress.total)) * 100}%`, background: '#0070f3', transition: 'width 0.2s' }} />
          </div>
          <div style={{ marginTop: 4, fontSize: 12, color: '#666' }}>{progress.done}/{progress.total} domain</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>
        <div>
          <h3 style={{ fontSize: 14, marginBottom: 8 }}>Kết quả ({generated.length} thành công, {failed.length} lỗi)</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr style={{ background: '#f5f5f5' }}><th style={{ padding: 6, textAlign: 'left' }}>Domain</th><th style={{ padding: 6, textAlign: 'left' }}>Brand</th><th style={{ padding: 6, textAlign: 'left' }}>Filename</th><th style={{ padding: 6, textAlign: 'right' }}>Size</th><th style={{ padding: 6 }}>Cảnh báo</th></tr></thead>
            <tbody>
              {generated.map((g, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: 6 }}>{g.domain}</td>
                  <td style={{ padding: 6, fontWeight: 600 }}>{g.brand}</td>
                  <td style={{ padding: 6, fontFamily: 'monospace' }}>{g.filename}</td>
                  <td style={{ padding: 6, textAlign: 'right' }}>{(g.size / 1024).toFixed(1)} KB</td>
                  <td style={{ padding: 6, color: g.warnings.length ? '#c60' : '#0a0' }}>{g.warnings.length ? `⚠ ${g.warnings.length}` : '✅'}</td>
                </tr>
              ))}
              {failed.map((f, i) => (
                <tr key={`f${i}`} style={{ borderBottom: '1px solid #eee', background: '#fef2f2' }}>
                  <td style={{ padding: 6 }}>{f.domain}</td>
                  <td colSpan={4} style={{ padding: 6, color: '#c00' }}>{f.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3 style={{ fontSize: 14, marginBottom: 8 }}>Log</h3>
          <div style={{ background: '#111', color: '#0f0', padding: 12, fontFamily: 'monospace', fontSize: 11, height: 400, overflow: 'auto' }}>
            {logs.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
