'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Tab = 'domains' | 'advertisers';

type Domain = { id: string; domain: string; source: string; notes?: string | null; createdAt: string };
type Advertiser = { id: string; advertiserId: string; advertiserName: string; country?: string | null; source: string; createdAt: string };

export default function SpyHubClient() {
  const [tab, setTab] = useState<Tab>('domains');
  const [search, setSearch] = useState('');
  const [domains, setDomains] = useState<Domain[]>([]);
  const [advertisers, setAdvertisers] = useState<Advertiser[]>([]);
  const [selectedDomainIds, setSelectedDomainIds] = useState<Set<string>>(new Set());
  const [selectedAdIds, setSelectedAdIds] = useState<Set<string>>(new Set());
  const [manualInput, setManualInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  async function loadDomains() {
    setLoading(true);
    try {
      const res = await fetch(`/api/spy-hub/domains${search ? `?q=${encodeURIComponent(search)}` : ''}`);
      const data = await res.json();
      if (data.ok) setDomains(data.items);
    } finally { setLoading(false); }
  }

  async function loadAdvertisers() {
    setLoading(true);
    try {
      const res = await fetch(`/api/spy-hub/advertisers${search ? `?q=${encodeURIComponent(search)}` : ''}`);
      const data = await res.json();
      if (data.ok) setAdvertisers(data.items);
    } finally { setLoading(false); }
  }

  useEffect(() => {
    if (tab === 'domains') loadDomains();
    else loadAdvertisers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, search]);

  async function addDomains() {
    const lines = manualInput.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    const res = await fetch('/api/spy-hub/domains', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains: lines, source: 'manual' }),
    });
    const data = await res.json();
    setMsg(data.ok ? `+${data.created.length} added, ${data.skipped.length} skipped` : `Error: ${data.error}`);
    setManualInput('');
    loadDomains();
  }

  async function deleteDomain(id: string) {
    if (!confirm('Xoá domain này?')) return;
    await fetch(`/api/spy-hub/domains?id=${id}`, { method: 'DELETE' });
    loadDomains();
  }

  async function deleteAdvertiser(id: string) {
    if (!confirm('Xoá advertiser này?')) return;
    await fetch(`/api/spy-hub/advertisers?id=${id}`, { method: 'DELETE' });
    loadAdvertisers();
  }

  async function clearAll(kind: 'domains' | 'advertisers') {
    if (!confirm(`Xoá TOÀN BỘ ${kind} khỏi SpyHub? (không thể hoàn tác)`)) return;
    await fetch(`/api/spy-hub/${kind}?all=1`, { method: 'DELETE' });
    if (kind === 'domains') loadDomains(); else loadAdvertisers();
  }

  function toggleDomain(id: string) {
    const s = new Set(selectedDomainIds);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelectedDomainIds(s);
  }
  function toggleAllDomains(v: boolean) {
    setSelectedDomainIds(v ? new Set(domains.map((d) => d.id)) : new Set());
  }
  function toggleAd(id: string) {
    const s = new Set(selectedAdIds);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelectedAdIds(s);
  }
  function toggleAllAds(v: boolean) {
    setSelectedAdIds(v ? new Set(advertisers.map((a) => a.id)) : new Set());
  }

  const selectedDomainNames = domains.filter((d) => selectedDomainIds.has(d.id)).map((d) => d.domain);
  const bulkCampaignHref = selectedDomainNames.length
    ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedDomainNames.join('\n'))}`
    : '/campaigns/bulk-generator';
  const trafficHref = selectedDomainNames.length
    ? `/traffic-analysis?domains=${encodeURIComponent(selectedDomainNames.join(','))}`
    : '/traffic-analysis';

  return (
    <div style={{ padding: 20, maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>📌 SpyHub</h1>
        <span style={{ color: '#6b7280', fontSize: 12 }}>Central library — cross-link Ads Scanner ↔ Traffic ↔ Bulk Campaign · Port LuckyAds libraryModule</span>
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #e5e7eb' }}>
        <TabBtn active={tab === 'domains'} onClick={() => setTab('domains')}>Domain library ({domains.length})</TabBtn>
        <TabBtn active={tab === 'advertisers'} onClick={() => setTab('advertisers')}>Advertisers library ({advertisers.length})</TabBtn>
        <div style={{ flex: 1 }} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm..." style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 4 }} />
      </div>

      {tab === 'domains' && (
        <>
          <div style={panel}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: '#0d5b2b' }}>Thêm domain thủ công</div>
            <textarea value={manualInput} onChange={(e) => setManualInput(e.target.value)} rows={3} placeholder="everbee.com&#10;heygen.com" style={{ ...inp, fontFamily: 'monospace', fontSize: 13 }} />
            <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" onClick={addDomains} disabled={!manualInput.trim()} style={btnPrimary}>+ Thêm vào SpyHub</button>
              {msg && <span style={{ color: '#374151', fontSize: 12 }}>{msg}</span>}
            </div>
          </div>

          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ color: '#6b7280', fontSize: 12 }}>{selectedDomainIds.size} / {domains.length} domain đã chọn</span>
            <span style={{ flex: 1 }} />
            <Link href={trafficHref} style={selectedDomainIds.size ? btnPrimary : btnDisabled}>📊 Gửi {selectedDomainIds.size} sang Traffic</Link>
            <Link href={bulkCampaignHref} style={selectedDomainIds.size ? btnPrimary : btnDisabled}>🚀 Bulk Campaign ({selectedDomainIds.size})</Link>
            <button type="button" onClick={() => clearAll('domains')} disabled={!domains.length} style={btnDanger}>Xoá toàn bộ SpyHub</button>
          </div>

          <div style={panel}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f5f7fb' }}>
                  <th style={th}><input type="checkbox" checked={domains.length > 0 && selectedDomainIds.size === domains.length} onChange={(e) => toggleAllDomains(e.target.checked)} /></th>
                  <th style={th}>Domain</th>
                  <th style={th}>Nguồn</th>
                  <th style={th}>Notes</th>
                  <th style={th}>Đã thêm</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: '#666' }}>Đang tải...</td></tr>}
                {!loading && domains.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: '#666' }}>Chưa có domain. Thêm ở ô trên, hoặc gửi từ Ads Scanner / Traffic Analysis.</td></tr>
                )}
                {domains.map((d) => (
                  <tr key={d.id} style={{ borderBottom: '1px solid #eee' }}>
                    <td style={td}><input type="checkbox" checked={selectedDomainIds.has(d.id)} onChange={() => toggleDomain(d.id)} /></td>
                    <td style={{ ...td, fontFamily: 'monospace' }}>{d.domain}</td>
                    <td style={td}><SourceBadge source={d.source} /></td>
                    <td style={{ ...td, fontSize: 12, color: '#6b7280' }}>{d.notes || '—'}</td>
                    <td style={{ ...td, fontSize: 12, color: '#6b7280' }}>{new Date(d.createdAt).toLocaleString('vi-VN')}</td>
                    <td style={td}><button type="button" onClick={() => deleteDomain(d.id)} style={btnSm}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'advertisers' && (
        <>
          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ color: '#6b7280', fontSize: 12 }}>{selectedAdIds.size} / {advertisers.length} advertiser đã chọn · Nhận từ tab Advertisers của Ads Scanner</span>
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => clearAll('advertisers')} disabled={!advertisers.length} style={btnDanger}>Xoá toàn bộ</button>
          </div>

          <div style={panel}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f5f7fb' }}>
                  <th style={th}><input type="checkbox" checked={advertisers.length > 0 && selectedAdIds.size === advertisers.length} onChange={(e) => toggleAllAds(e.target.checked)} /></th>
                  <th style={th}>Nhà quảng cáo</th>
                  <th style={th}>Advertiser ID</th>
                  <th style={th}>Quốc gia</th>
                  <th style={th}>Đã thêm</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: '#666' }}>Đang tải...</td></tr>}
                {!loading && advertisers.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: '#666' }}>Chưa có advertiser. Gửi từ Ads Scanner tab Advertisers.</td></tr>
                )}
                {advertisers.map((a) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #eee' }}>
                    <td style={td}><input type="checkbox" checked={selectedAdIds.has(a.id)} onChange={() => toggleAd(a.id)} /></td>
                    <td style={{ ...td, fontWeight: 600 }}>{a.advertiserName}</td>
                    <td style={{ ...td, fontFamily: 'monospace', fontSize: 11 }}>{a.advertiserId}</td>
                    <td style={td}>{a.country || '—'}</td>
                    <td style={{ ...td, fontSize: 12, color: '#6b7280' }}>{new Date(a.createdAt).toLocaleString('vi-VN')}</td>
                    <td style={td}><button type="button" onClick={() => deleteAdvertiser(a.id)} style={btnSm}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} style={{
      padding: '10px 16px',
      background: active ? 'white' : 'transparent',
      border: 0,
      borderBottom: active ? '2px solid #188038' : '2px solid transparent',
      color: active ? '#0d5b2b' : '#6b7280',
      fontWeight: active ? 700 : 500,
      cursor: 'pointer',
      fontSize: 13,
    }}>{children}</button>
  );
}

function SourceBadge({ source }: { source: string }) {
  const map: Record<string, { bg: string; fg: string; label: string }> = {
    manual: { bg: '#dbeafe', fg: '#1e40af', label: 'Manual' },
    extension: { bg: '#fef3c7', fg: '#92400e', label: 'Extension' },
    ads_scanner: { bg: '#e6f4ea', fg: '#0d5b2b', label: 'Ads Scanner' },
    traffic: { bg: '#dcfce7', fg: '#166534', label: 'Traffic' },
    affiliate: { bg: '#fce7f3', fg: '#9d174d', label: 'Affiliate' },
  };
  const s = map[source] || { bg: '#eee', fg: '#333', label: source };
  return <span style={{ padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{s.label}</span>;
}

const panel: React.CSSProperties = { background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16 };
const inp: React.CSSProperties = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 13, width: '100%' };
const btn: React.CSSProperties = { padding: '8px 14px', background: '#f3f4f6', color: '#111', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500, textDecoration: 'none', display: 'inline-block' };
const btnPrimary: React.CSSProperties = { ...btn, background: '#188038', color: 'white', border: '1px solid #0d5b2b' };
const btnDanger: React.CSSProperties = { ...btn, background: '#dc2626', color: 'white', border: '1px solid #991b1b' };
const btnDisabled: React.CSSProperties = { ...btn, background: '#e5e7eb', color: '#9ca3af', cursor: 'not-allowed', pointerEvents: 'none' };
const btnSm: React.CSSProperties = { ...btn, padding: '4px 8px', fontSize: 12 };
const th: React.CSSProperties = { padding: '8px 6px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#374151' };
const td: React.CSSProperties = { padding: '6px', verticalAlign: 'middle' };
