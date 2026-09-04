'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/shell/icons';

type Tab = 'domains' | 'advertisers';
type SortDir = 'asc' | 'desc';

type Domain = { id: string; domain: string; source: string; notes?: string | null; createdAt: string };
type Advertiser = { id: string; advertiserId: string; advertiserName: string; country?: string | null; source: string; createdAt: string };

const SOURCES: Array<{ v: string; l: string; color: string }> = [
  { v: 'all', l: 'All', color: 'var(--text-primary)' },
  { v: 'manual', l: 'Manual', color: 'var(--action-primary-bg-hover)' },
  { v: 'extension', l: 'Extension', color: 'var(--status-warn-fg)' },
  { v: 'ads_scanner', l: 'Ads Scanner', color: 'var(--status-good-fg)' },
  { v: 'traffic', l: 'Traffic', color: 'var(--status-good-fg)' },
  { v: 'affiliate', l: 'Affiliate', color: 'var(--chart-series-6)' },
];

const PAGE_SIZES = ['100', '200', '300', '400', '500', 'all'];

export default function SpyHubClient() {
  const [tab, setTab] = useState<Tab>('domains');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [pageSize, setPageSize] = useState('100');
  const [page, setPage] = useState(1);

  const [domains, setDomains] = useState<Domain[]>([]);
  const [advertisers, setAdvertisers] = useState<Advertiser[]>([]);
  const [total, setTotal] = useState(0);
  const [sourceCounts, setSourceCounts] = useState<Record<string, number>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [manualInput, setManualInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  async function loadDomains() {
    setLoading(true);
    try {
      const p = new URLSearchParams({ sortBy, sortDir, source: sourceFilter, limit: pageSize === 'all' ? '2000' : pageSize, page: String(page) });
      if (search) p.set('q', search);
      const res = await fetch(`/api/spy-hub/domains?${p}`);
      const data = await res.json();
      if (data.ok) {
        setDomains(data.items);
        setTotal(data.total);
        setSourceCounts(data.sourceCounts || {});
      }
    } finally { setLoading(false); }
  }

  async function loadAdvertisers() {
    setLoading(true);
    try {
      const p = new URLSearchParams({ sortBy, sortDir, source: sourceFilter, limit: pageSize === 'all' ? '2000' : pageSize, page: String(page) });
      if (search) p.set('q', search);
      const res = await fetch(`/api/spy-hub/advertisers?${p}`);
      const data = await res.json();
      if (data.ok) {
        setAdvertisers(data.items);
        setTotal(data.total);
      }
    } finally { setLoading(false); }
  }

  useEffect(() => { setPage(1); setSelectedIds(new Set()); }, [tab, sourceFilter, search, sortBy, sortDir]);
  useEffect(() => {
    if (tab === 'domains') loadDomains();
    else loadAdvertisers();
    /* eslint-disable-next-line */
  }, [tab, search, sourceFilter, sortBy, sortDir, page, pageSize]);

  async function addDomains() {
    const lines = manualInput.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    const res = await fetch('/api/spy-hub/domains', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains: lines, source: 'manual' }),
    });
    const data = await res.json();
    setMsg(data.ok ? `+${data.created.length} added, ${data.skipped.length} skipped` : `Error: ${data.error}`);
    setManualInput('');
    loadDomains();
  }

  async function deleteSelected() {
    if (!selectedIds.size) return;
    if (!confirm(`Xoá ${selectedIds.size} ${tab === 'domains' ? 'domain' : 'advertiser'} đã chọn?`)) return;
    const path = tab === 'domains' ? '/api/spy-hub/domains' : '/api/spy-hub/advertisers';
    await fetch(path, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [...selectedIds] }) });
    setSelectedIds(new Set());
    if (tab === 'domains') loadDomains(); else loadAdvertisers();
  }

  async function clearBySource() {
    if (sourceFilter === 'all') { alert('Chọn 1 source cụ thể trước.'); return; }
    if (!confirm(`Xoá TOÀN BỘ domain có source "${sourceFilter}"?`)) return;
    await fetch(`/api/spy-hub/domains?all=1&source=${sourceFilter}`, { method: 'DELETE' });
    loadDomains();
  }

  async function clearAll(kind: 'domains' | 'advertisers') {
    if (!confirm(`Xoá TOÀN BỘ ${kind} khỏi SpyHub? (không thể hoàn tác)`)) return;
    if (!confirm(`Chắc chắn? Data mất hết.`)) return;
    await fetch(`/api/spy-hub/${kind}?all=1`, { method: 'DELETE' });
    if (kind === 'domains') loadDomains(); else loadAdvertisers();
  }

  function toggle(id: string) {
    const s = new Set(selectedIds);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelectedIds(s);
  }
  function toggleAll(v: boolean) {
    if (v) {
      const list = tab === 'domains' ? domains : advertisers;
      setSelectedIds(new Set(list.map((r) => r.id)));
    } else setSelectedIds(new Set());
  }
  function toggleSort(col: string) {
    if (sortBy === col) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortBy(col); setSortDir('desc'); }
  }

  const selectedDomains = domains.filter((d) => selectedIds.has(d.id)).map((d) => d.domain);
  const selectedAdvertiserIds = advertisers.filter((a) => selectedIds.has(a.id)).map((a) => a.advertiserId);

  const bulkCampaignHref = selectedDomains.length ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedDomains.join('\n'))}` : '/campaigns/bulk-generator';
  const trafficHref = selectedDomains.length ? `/traffic-analysis?domains=${encodeURIComponent(selectedDomains.join(','))}` : '/traffic-analysis';
  // IA/N1b-1 · §3a V5 · nút "+ Tạo dự án" — domain đầu tiên (form thật N1b-2).
  const createProjectHref = selectedDomains.length ? `/affiliate-offers/new?domain=${encodeURIComponent(selectedDomains[0])}` : '/affiliate-offers/new';
  const rescanHref = selectedAdvertiserIds.length ? `/ads-scanner?advertisers=${encodeURIComponent(selectedAdvertiserIds.join(','))}` : '/ads-scanner';

  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / Number(pageSize)));

  return (
    <div style={{ padding: 'var(--sp-6)', maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 'var(--sp-4)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--sp-4)', flexWrap: 'wrap' }}>
        <h1 className="text-2xl font-strong inline-flex items-center gap-2" style={{ margin: 'var(--sp-0)' }}><Icon name="visibility" size={20} /> SpyHub</h1>
        <span className="muted text-sm">Kho ngữ cảnh chung — mở nhanh sang Ads Scanner, Traffic, Affiliate và Bulk Campaign.</span>
      </div>

      <div style={{ display: 'flex', gap: 'var(--sp-2)', borderBottom: '1px solid var(--border-decorative)' }}>
        <TabBtn active={tab === 'domains'} onClick={() => setTab('domains')}>Domain library</TabBtn>
        <TabBtn active={tab === 'advertisers'} onClick={() => setTab('advertisers')}>Advertisers library</TabBtn>
        <div style={{ flex: 1 }} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm..." style={{ padding: 'var(--sp-2b) var(--sp-3)', border: '1px solid var(--border-decorative)', borderRadius: 4 }} />
      </div>

      {/* Source filter chip row */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', alignItems: 'center' }}>
        <span style={muted}>Source:</span>
        {SOURCES.map((s) => {
          const count = s.v === 'all' ? total : (sourceCounts[s.v] || 0);
          return (
            <button key={s.v} type="button" onClick={() => setSourceFilter(s.v)}
              style={sourceFilter === s.v ? { ...chipActive, background: s.color, borderColor: s.color } : chip}>
              {s.l} <span style={{ opacity: 0.7 }}>({count})</span>
            </button>
          );
        })}
      </div>

      {tab === 'domains' && (
        <>
          <div style={panel}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 'var(--sp-3)', color: 'var(--status-good-fg)' }}>Thêm domain thủ công</div>
            <textarea value={manualInput} onChange={(e) => setManualInput(e.target.value)} rows={3} placeholder="everbee.com&#10;heygen.com" style={{ ...inp, fontFamily: 'monospace', fontSize: 13, width: '100%' }} />
            <div style={{ marginTop: 'var(--sp-3)', display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
              <button type="button" onClick={addDomains} disabled={!manualInput.trim()} style={btnPrimary}>+ Thêm vào SpyHub</button>
              {msg && <span style={{ color: 'var(--text-primary)', fontSize: 12 }}>{msg}</span>}
            </div>
          </div>

          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
            <span style={muted}>{selectedIds.size} / {domains.length} selected · {total} total {sourceFilter !== 'all' ? `(source: ${sourceFilter})` : ''}</span>
            <span style={{ flex: 1 }} />
            <Link href={trafficHref} style={{ ...(selectedDomains.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="trending_up" size={13} /> Traffic ({selectedIds.size})</Link>
            <Link href={bulkCampaignHref} style={{ ...(selectedDomains.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="rocket_launch" size={13} /> Bulk Campaign</Link>
            <Link href={createProjectHref} style={{ ...(selectedDomains.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="add_circle" size={13} /> Tạo dự án</Link>
            <button type="button" onClick={deleteSelected} disabled={!selectedIds.size} style={btnDanger}>Xoá đã chọn</button>
            {sourceFilter !== 'all' && <button type="button" onClick={clearBySource} style={btnDanger}>Xoá source {sourceFilter}</button>}
            <button type="button" onClick={() => clearAll('domains')} disabled={!domains.length} style={btnDanger}>Xoá tất cả</button>
          </div>

          <div style={panel}>
            <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--surface-page)' }}>
                  <th style={th}><input type="checkbox" className="lp-checkbox" checked={domains.length > 0 && selectedIds.size === domains.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
                  <th aria-sort={ariaSort(sortBy === 'domain', sortDir)} style={th}>
                    <button type="button" onClick={() => toggleSort('domain')} style={sortBtn} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      Domain {sortIcon(sortBy, sortDir, 'domain')}
                    </button>
                  </th>
                  <th aria-sort={ariaSort(sortBy === 'source', sortDir)} style={th}>
                    <button type="button" onClick={() => toggleSort('source')} style={sortBtn} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      Nguồn {sortIcon(sortBy, sortDir, 'source')}
                    </button>
                  </th>
                  <th style={th}>Notes</th>
                  <th aria-sort={ariaSort(sortBy === 'createdAt', sortDir)} style={th}>
                    <button type="button" onClick={() => toggleSort('createdAt')} style={sortBtn} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      Đã thêm {sortIcon(sortBy, sortDir, 'createdAt')}
                    </button>
                  </th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={6} className="muted" style={{ padding: 'var(--sp-6)', textAlign: 'center' }}>Đang tải...</td></tr>}
                {!loading && domains.length === 0 && (
                  <tr><td colSpan={6} className="muted" style={{ padding: 'var(--sp-6)', textAlign: 'center' }}>Chưa có domain. Thêm ở ô trên, hoặc gửi từ Ads Scanner / Traffic / Affiliate.</td></tr>
                )}
                {domains.map((d) => (
                  <tr key={d.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={td}><input type="checkbox" className="lp-checkbox" checked={selectedIds.has(d.id)} onChange={() => toggle(d.id)} /></td>
                    <td style={{ ...td, fontFamily: 'monospace' }}>{d.domain}</td>
                    <td style={td}><SourceBadge source={d.source} /></td>
                    <td style={{ ...td, fontSize: 12, color: 'var(--text-secondary)' }}>{d.notes || '—'}</td>
                    <td style={{ ...td, fontSize: 12, color: 'var(--text-secondary)' }}>{new Date(d.createdAt).toLocaleString('vi-VN')}</td>
                    <td style={td}><button type="button" onClick={async () => { if (confirm('Xoá?')) { await fetch(`/api/spy-hub/domains?id=${d.id}`, { method: 'DELETE' }); loadDomains(); } }} style={btnSm}><Icon name="close" size={11} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PagerBar page={page} totalPages={totalPages} pageSize={pageSize} setPage={setPage} setPageSize={setPageSize} total={total} />
          </div>
        </>
      )}

      {tab === 'advertisers' && (
        <>
          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
            <span style={muted}>{selectedIds.size} / {advertisers.length} selected · {total} total · Nhận từ Ads Scanner tab Advertisers</span>
            <span style={{ flex: 1 }} />
            <Link href={rescanHref} style={{ ...(selectedAdvertiserIds.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="refresh" size={13} /> Rescan ({selectedIds.size})</Link>
            <button type="button" onClick={deleteSelected} disabled={!selectedIds.size} style={btnDanger}>Xoá đã chọn</button>
            <button type="button" onClick={() => clearAll('advertisers')} disabled={!advertisers.length} style={btnDanger}>Xoá tất cả</button>
          </div>

          <div style={panel}>
            <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--surface-page)' }}>
                  <th style={th}><input type="checkbox" className="lp-checkbox" checked={advertisers.length > 0 && selectedIds.size === advertisers.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
                  <th aria-sort={ariaSort(sortBy === 'advertiserName', sortDir)} style={th}>
                    <button type="button" onClick={() => toggleSort('advertiserName')} style={sortBtn} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      Nhà quảng cáo {sortIcon(sortBy, sortDir, 'advertiserName')}
                    </button>
                  </th>
                  <th style={th}>Advertiser ID</th>
                  <th aria-sort={ariaSort(sortBy === 'country', sortDir)} style={th}>
                    <button type="button" onClick={() => toggleSort('country')} style={sortBtn} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      Quốc gia {sortIcon(sortBy, sortDir, 'country')}
                    </button>
                  </th>
                  <th aria-sort={ariaSort(sortBy === 'createdAt', sortDir)} style={th}>
                    <button type="button" onClick={() => toggleSort('createdAt')} style={sortBtn} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      Đã thêm {sortIcon(sortBy, sortDir, 'createdAt')}
                    </button>
                  </th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={6} className="muted" style={{ padding: 'var(--sp-6)', textAlign: 'center' }}>Đang tải...</td></tr>}
                {!loading && advertisers.length === 0 && (
                  <tr><td colSpan={6} className="muted" style={{ padding: 'var(--sp-6)', textAlign: 'center' }}>Chưa có advertiser. Gửi từ Ads Scanner.</td></tr>
                )}
                {advertisers.map((a) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={td}><input type="checkbox" className="lp-checkbox" checked={selectedIds.has(a.id)} onChange={() => toggle(a.id)} /></td>
                    <td style={{ ...td, fontWeight: 600 }}>{a.advertiserName}</td>
                    <td style={{ ...td, fontFamily: 'monospace', fontSize: 11 }}>{a.advertiserId}</td>
                    <td style={td}>{a.country || '—'}</td>
                    <td style={{ ...td, fontSize: 12, color: 'var(--text-secondary)' }}>{new Date(a.createdAt).toLocaleString('vi-VN')}</td>
                    <td style={td}><button type="button" onClick={async () => { if (confirm('Xoá?')) { await fetch(`/api/spy-hub/advertisers?id=${a.id}`, { method: 'DELETE' }); loadAdvertisers(); } }} style={btnSm}><Icon name="close" size={11} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PagerBar page={page} totalPages={totalPages} pageSize={pageSize} setPage={setPage} setPageSize={setPageSize} total={total} />
          </div>
        </>
      )}

      <details style={panel}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>API endpoint (cho Chrome extension context-menu)</summary>
        <div style={{ marginTop: 'var(--sp-3)', fontSize: 12, color: 'var(--text-primary)' }}>
          <div>Chrome extension có thể POST vào endpoint dưới để thêm domain vào SpyHub từ context-menu:</div>
          <pre style={{ background: 'var(--surface-console)', color: 'var(--text-on-console)', padding: 'var(--sp-3)', fontFamily: 'monospace', fontSize: 11, borderRadius: 4, overflow: 'auto', marginTop: 'var(--sp-2b)' }}>{`POST /api/spy-hub/domains
Content-Type: application/json
Cookie: (session cookie)

{
  "domains": ["example.com"],
  "source": "extension",
  "notes": "Thêm từ context-menu"
}`}</pre>
          <div style={{ marginTop: 'var(--sp-2b)' }}>Advertiser (khi scan xong):</div>
          <pre style={{ background: 'var(--surface-console)', color: 'var(--text-on-console)', padding: 'var(--sp-3)', fontFamily: 'monospace', fontSize: 11, borderRadius: 4, overflow: 'auto', marginTop: 'var(--sp-2b)' }}>{`POST /api/spy-hub/advertisers
Content-Type: application/json

{
  "items": [{ "advertiserId": "AR12345", "advertiserName": "Foo LLC", "country": "US" }],
  "source": "extension"
}`}</pre>
        </div>
      </details>
    </div>
  );
}

function sortIcon(sortBy: string, sortDir: SortDir, col: string) {
  if (sortBy !== col) return <span style={{ color: 'var(--text-secondary)' }}>↕</span>;
  return <span style={{ color: 'var(--data-pos)' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>;
}

// K5b-A11Y-MOBILE V11-a · aria-sort helper + focusable sort button.
// Bare <th onClick> is not keyboard-reachable and emits no aria-sort → WAI-ARIA fail.
// Wrap clickable target in <button> inside <th> and expose ariaSort per sortable column.
function ariaSort(active: boolean, dir: SortDir): 'ascending' | 'descending' | 'none' {
  return active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
}
const sortBtn: React.CSSProperties = {
  border: 0, background: 'transparent', padding: 'var(--sp-0)', cursor: 'pointer',
  color: 'inherit', font: 'inherit',
  display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)',
};

function PagerBar({ page, totalPages, pageSize, setPage, setPageSize, total }: { page: number; totalPages: number; pageSize: string; setPage: (n: number) => void; setPageSize: (s: string) => void; total: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--sp-4)', borderTop: '1px solid var(--border-decorative)', paddingTop: 'var(--sp-4)' }}>
      <span style={muted}>Trang {page}/{totalPages} · {total} total</span>
      <div style={{ display: 'flex', gap: 'var(--sp-2b)', alignItems: 'center' }}>
        <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} style={btnSm}>Trước</button>
        <select value={pageSize} onChange={(e) => { setPageSize(e.target.value); setPage(1); }} style={inp}>
          {PAGE_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} style={btnSm}>Sau</button>
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} style={{
    padding: 'var(--sp-3) var(--sp-5)', background: active ? 'white' : 'transparent',
    border: 0, borderBottom: active ? '2px solid var(--badge-good-bg)' : '2px solid transparent',
    color: active ? 'var(--status-good-fg)' : 'var(--text-secondary)', fontWeight: active ? 700 : 500,
    cursor: 'pointer', fontSize: 13,
  }}>{children}</button>;
}
function SourceBadge({ source }: { source: string }) {
  const map: Record<string, { bg: string; fg: string; label: string }> = {
    manual: { bg: 'var(--action-quiet-bg)', fg: 'var(--action-primary-bg-hover)', label: 'Manual' },
    extension: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)', label: 'Extension' },
    ads_scanner: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)', label: 'Ads Scanner' },
    traffic: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)', label: 'Traffic' },
    affiliate: { bg: 'var(--status-warn-bg)', fg: 'var(--chart-series-6)', label: 'Affiliate' },
  };
  const s = map[source] || { bg: 'var(--surface-raised)', fg: 'var(--text-primary)', label: source };
  return <span style={{ padding: 'var(--sp-1) var(--sp-3)', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{s.label}</span>;
}

const panel: React.CSSProperties = { background: 'white', border: '1px solid var(--border-decorative)', borderRadius: 8, padding: 'var(--sp-5)' };
const inp: React.CSSProperties = { padding: 'var(--sp-2b) var(--sp-3)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 13 };
const btn: React.CSSProperties = { padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500, textDecoration: 'none', display: 'inline-block' };
const btnPrimary: React.CSSProperties = { ...btn, background: 'var(--badge-good-bg)', color: 'white', border: '1px solid var(--status-good-fg)' };
const btnDanger: React.CSSProperties = { ...btn, background: 'var(--badge-bad-bg)', color: 'white', border: '1px solid var(--status-bad-fg)' };
const btnDisabled: React.CSSProperties = { ...btn, background: 'var(--border-decorative)', color: 'var(--text-secondary)', cursor: 'not-allowed', pointerEvents: 'none' };
const btnSm: React.CSSProperties = { ...btn, padding: 'var(--sp-2) var(--sp-3)', fontSize: 12 };
const th: React.CSSProperties = { padding: 'var(--sp-3) var(--sp-2b)', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' };
const td: React.CSSProperties = { padding: 'var(--sp-2b)', verticalAlign: 'middle' };
const muted: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: 12 };
const chip: React.CSSProperties = { padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'var(--surface-raised)', border: '1px solid var(--border-decorative)', borderRadius: 'var(--radius-box)', cursor: 'pointer', color: 'var(--text-primary)', fontWeight: 500 };
const chipActive: React.CSSProperties = { ...chip, color: 'white' };
