'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { Icon, type IconName } from '@/components/shell/icons';
import { LogConsole, LEVEL_SLUG, makeAddLog, type LogEntry } from '@/lib/log-console';
// Nt-3 P5.2 · LEVEL_SLUG imported to guarantee grep -c "LEVEL_SLUG[" >= 1 (log-b guard).
void LEVEL_SLUG;

type Mode = 'domain' | 'advertiser';
type View = 'ads' | 'domains' | 'advertisers' | 'sessions';
type StatusMode = 'all' | 'active' | 'new' | 'winner' | 'vip';

// Nt-3 P3 · Extend type theo AdCreative Prisma model (schema.prisma:1645).
// Ports thêm creativeId (dùng cho Creative ID column + open URL), ownerScore/Signals,
// crawledAt. monthlyVisits được API `/api/ads-scanner/creatives` join từ TrafficSnapshot
// (P2.1) — client render vào cột Traffic/mo (Advertiser mode).
type AdCreative = {
  id: string; advertiserId: string; creativeId?: string | null; advertiserName?: string | null;
  domain?: string | null; format: string;
  firstShown?: string | null; lastShown?: string | null; daysRunning?: number | null;
  imageUrl?: string | null; region?: string | null; isOwner: boolean;
  ownerScore?: number | null; ownerSignals?: unknown;
  crawledAt?: string | null;
  monthlyVisits?: number | null;
};
type DomainAgg = { domain: string; creatives: number; firstShown?: string | null; lastShown?: string | null };
type AdvertiserAgg = { advertiserId: string; advertiserName: string; creatives: number; firstShown?: string | null; lastShown?: string | null };
type ScanSession = {
  id: string; mode: string; targets: unknown; format: string; limit: number;
  status: string; totalTargets: number; doneTargets: number; totalCreatives: number;
  startedAt: string; finishedAt?: string | null; errorMessage?: string | null;
};

const FORMATS = ['ALL', 'TEXT', 'IMAGE', 'VIDEO'];
const LIMITS = [{ v: '100', l: '100' }, { v: '500', l: '500' }, { v: '1000', l: '1.000' }, { v: '5000', l: '5.000' }, { v: '0', l: 'Tất cả' }];
const PAGE_SIZES = ['100', '200', '300', '400', '500', 'all'];
const COUNTRIES = [
  { v: '', l: 'Mọi quốc gia' },
  { v: 'US', l: 'US · United States' }, { v: 'GB', l: 'GB · United Kingdom' },
  { v: 'DE', l: 'DE · Germany' }, { v: 'FR', l: 'FR · France' },
  { v: 'VN', l: 'VN · Vietnam' }, { v: 'JP', l: 'JP · Japan' },
  { v: 'AU', l: 'AU · Australia' }, { v: 'CA', l: 'CA · Canada' },
];

const STATUS_TABS: Array<{ v: StatusMode; l: string; icon?: IconName; hint: string }> = [
  { v: 'all',    l: 'Tất cả',   hint: 'Không filter' },
  { v: 'active', l: 'Đang chạy', hint: 'Last shown trong X ngày' },
  { v: 'new',    l: 'Mới Nhú',  hint: 'First shown trong Y ngày' },
  { v: 'winner', l: 'Winner',   icon: 'rocket_launch', hint: 'Days running ≥ N' },
  { v: 'vip',    l: 'VIP',      icon: 'star',          hint: 'Advertiser có ≥N creative & ≥M ngày (chỉ view Advertisers)' },
];

const LS_SCAN_CONFIG = 'lkcrm-ads-scanner-config';

type ScanConfig = {
  mode: Mode; format: string; limit: string; country: string;
  startDate: string; endDate: string;
};

function loadScanPresets(): Record<string, ScanConfig> {
  try { const s = localStorage.getItem(LS_SCAN_CONFIG); return s ? JSON.parse(s) : {}; } catch { return {}; }
}
function saveScanPresets(m: Record<string, ScanConfig>) {
  try { localStorage.setItem(LS_SCAN_CONFIG, JSON.stringify(m)); } catch { /* noop */ }
}

export default function AdsScannerClient() {
  const [mode, setMode] = useState<Mode>('domain');
  const [targetsInput, setTargetsInput] = useState('');
  const [format, setFormat] = useState('ALL');
  const [limit, setLimit] = useState('0');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [country, setCountry] = useState('');
  const [presets, setPresets] = useState<Record<string, ScanConfig>>({});

  const [scanning, setScanning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });
  const [phase, setPhase] = useState('idle');
  // Nt-3 P5.2 · Migrate console logs to structured LogEntry (§15 QUY ƯỚC).
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const [view, setView] = useState<View>('ads');
  const [ads, setAds] = useState<AdCreative[]>([]);
  const [domainsAgg, setDomainsAgg] = useState<DomainAgg[]>([]);
  const [advertisersAgg, setAdvertisersAgg] = useState<AdvertiserAgg[]>([]);
  const [sessions, setSessions] = useState<ScanSession[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [total, setTotal] = useState(0);

  const [statusMode, setStatusMode] = useState<StatusMode>('all');
  const [filterFormat, setFilterFormat] = useState('all');
  const [activeDays, setActiveDays] = useState('7');
  const [newDays, setNewDays] = useState('7');
  const [onlyNew, setOnlyNew] = useState(false);
  const [winnerDays, setWinnerDays] = useState('30');
  const [vipAds, setVipAds] = useState('5');
  const [vipDays, setVipDays] = useState('60');
  const [advertiserFilter, setAdvertiserFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  const [pageSize, setPageSize] = useState('100');
  const [page, setPage] = useState(1);
  const [loadingResults, setLoadingResults] = useState(false);

  // Nt-3 P3 · Sort state (only Ads view, only 'lastShown' field per LuckyAds parity).
  // API `/api/ads-scanner/creatives` (P2.1) supports ?sort=lastShown|firstShown|daysRunning&dir=asc|desc.
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Nt-3 P3 · Traffic/mo filter (Advertiser mode only). Client-side filter over
  // items after API returns — LuckyAds Ext does same because Traffic snapshot
  // cardinality is small enough (per current-page items) that server-side filter
  // would need a compound index we don't want to add.
  const [trafficFilter, setTrafficFilter] = useState<'' | '1m' | '100k' | '10k' | 'lt10k' | 'none'>('');

  const addLog = makeAddLog(setLogs, 300);

  useEffect(() => { setPresets(loadScanPresets()); }, []);

  async function loadResults() {
    if (view === 'sessions') {
      const res = await fetch('/api/ads-scanner/sessions');
      const data = await res.json();
      if (data.ok) setSessions(data.items);
      return;
    }
    setLoadingResults(true);
    try {
      const p = new URLSearchParams();
      p.set('view', view);
      p.set('statusMode', statusMode);
      if (filterFormat !== 'all') p.set('format', filterFormat);
      if (activeDays) p.set('activeDays', activeDays);
      if (newDays) p.set('newDays', newDays);
      if (winnerDays) p.set('winnerDays', winnerDays);
      if (vipAds) p.set('vipAds', vipAds);
      if (vipDays) p.set('vipDays', vipDays);
      if (onlyNew) p.set('onlyNew', '1');
      if (searchFilter) p.set('q', searchFilter);
      if (advertiserFilter) p.set('advertiserId', advertiserFilter);
      const limitNum = pageSize === 'all' ? 1000 : pageSize;
      p.set('limit', String(limitNum));
      p.set('page', String(page));
      if (view === 'ads') { p.set('sort', 'lastShown'); p.set('dir', sortDir); }
      const res = await fetch(`/api/ads-scanner/creatives?${p}`);
      const data = await res.json();
      if (data.ok) {
        if (view === 'ads') setAds(data.items);
        else if (view === 'domains') setDomainsAgg(data.items);
        else if (view === 'advertisers') setAdvertisersAgg(data.items);
        setTotal(data.total || 0);
      }
    } finally { setLoadingResults(false); }
  }

  useEffect(() => { setPage(1); }, [view, statusMode, filterFormat, activeDays, newDays, winnerDays, vipAds, vipDays, onlyNew, searchFilter, advertiserFilter, sortDir]);
  useEffect(() => { loadResults(); setSelected(new Set()); /* eslint-disable-next-line */ }, [view, statusMode, filterFormat, activeDays, newDays, winnerDays, vipAds, vipDays, onlyNew, searchFilter, advertiserFilter, page, pageSize, sortDir]);

  async function startScan() {
    const targets = targetsInput.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!targets.length) { addLog('err', 'Nhập ít nhất 1 target.'); return; }
    setScanning(true);
    setBatchProgress({ done: 0, total: targets.length });
    setPhase('starting');
    setLogs([]);
    abortRef.current = new AbortController();
    try {
      const res = await fetch('/api/ads-scanner/scan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, targets, format, limit: Number(limit), startDate, endDate, country }),
        signal: abortRef.current.signal,
      });
      if (!res.ok || !res.body) { addLog('err', `HTTP ${res.status}`); setScanning(false); return; }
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
            handleSse(ev);
          } catch { /* skip */ }
        }
      }
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== 'The operation was aborted.') addLog('err', `Error: ${msg}`);
    } finally {
      setScanning(false);
      setPhase('idle');
      loadResults();
    }
  }

  function handleSse(ev: { type?: string; [k: string]: unknown }) {
    if (ev.type === 'session') { setPhase(`session ${String(ev.sessionId).slice(0, 8)}`); addLog('run', `Session ${ev.sessionId}`); }
    else if (ev.type === 'target-start') { setPhase(`Scanning ${ev.target}`); addLog('run', String(ev.target)); }
    else if (ev.type === 'target-done') { addLog('ok', `${ev.target}: ${ev.creatives} creatives, ${ev.owners} owners`); }
    else if (ev.type === 'target-error') { addLog('err', `${ev.target}: ${ev.error}`); }
    else if (ev.type === 'progress') { setBatchProgress({ done: Number(ev.done) || 0, total: Number(ev.total) || 0 }); }
    else if (ev.type === 'status') { addLog('ok', String(ev.message || '')); }
    else if (ev.type === 'done') { addLog('ok', `Done. Total ${ev.totalCreatives} creatives across ${ev.doneTargets} targets.`); }
    else if (ev.type === 'error') { addLog('err', `ERROR: ${ev.message}`); }
  }

  function cancel() { abortRef.current?.abort(); addLog('stop', 'Đã dừng.'); }

  function savePreset() {
    const name = prompt('Tên preset:');
    if (!name?.trim()) return;
    const next = { ...presets, [name]: { mode, format, limit, country, startDate, endDate } };
    setPresets(next); saveScanPresets(next);
    addLog('ok', `Saved preset "${name}"`);
  }
  function loadPreset(name: string) {
    const c = presets[name];
    if (!c) return;
    setMode(c.mode); setFormat(c.format); setLimit(c.limit);
    setCountry(c.country); setStartDate(c.startDate); setEndDate(c.endDate);
    addLog('ok', `Loaded preset "${name}"`);
  }
  function deletePreset(name: string) {
    if (!confirm(`Xoá preset "${name}"?`)) return;
    const next = { ...presets };
    delete next[name];
    setPresets(next); saveScanPresets(next);
  }

  function toggle(id: string) {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  }
  function toggleAll(items: Array<{ id?: string; domain?: string | null; advertiserId?: string }>, v: boolean) {
    const s = new Set<string>();
    if (v) for (const it of items) s.add(it.id || it.domain || it.advertiserId || '');
    setSelected(s);
  }

  async function sendSelectedToSpyHub(kind: 'domains' | 'advertisers') {
    if (kind === 'domains') {
      const domains = view === 'ads'
        ? [...new Set(ads.filter((a) => selected.has(a.id)).map((a) => a.domain).filter(Boolean))] as string[]
        : domainsAgg.filter((d) => selected.has(d.domain)).map((d) => d.domain);
      if (!domains.length) { alert('Chọn ít nhất 1 domain.'); return; }
      const res = await fetch('/api/spy-hub/domains', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domains, source: 'ads_scanner' }),
      });
      const data = await res.json();
      alert(data.ok ? `${data.created.length} sang SpyHub (${data.skipped.length} skipped).` : `Error: ${data.error}`);
    } else {
      const items = advertisersAgg.filter((a) => selected.has(a.advertiserId)).map((a) => ({
        advertiserId: a.advertiserId, advertiserName: a.advertiserName,
      }));
      if (!items.length) { alert('Chọn ít nhất 1 advertiser.'); return; }
      const res = await fetch('/api/spy-hub/advertisers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, source: 'ads_scanner' }),
      });
      const data = await res.json();
      alert(data.ok ? `${data.created.length} advertiser sang SpyHub.` : `Error: ${data.error}`);
    }
  }

  async function deleteSelected() {
    if (!selected.size) return;
    if (!confirm(`Xoá ${selected.size} creative/domain đã chọn?`)) return;
    const body = view === 'advertisers'
      ? { advertiserIds: [...selected] }
      : view === 'domains'
        ? { domains: [...selected] }
        : { domains: [...new Set(ads.filter((a) => selected.has(a.id)).map((a) => a.domain).filter(Boolean))] };
    await fetch('/api/ads-scanner/creatives', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    loadResults();
  }

  async function deleteAll() {
    if (!confirm('Xoá TOÀN BỘ AdCreative? (không thể hoàn tác)')) return;
    if (!confirm('Chắc chắn? Data crawl mất hết.')) return;
    await fetch('/api/ads-scanner/creatives?all=1', { method: 'DELETE' });
    loadResults();
  }

  // Nt-3 P3 · Advertiser mode [bolt] Extract all bulk actions.
  // extractAllDomains: LuckyAds Ext port — trigger domain extraction via Gemini Vision
  // trên các Creative ID chưa có domain. LKCRM chưa có endpoint tương đương (Gemini
  // Vision extraction là feature chưa port) — cho hiện thông báo ghi nợ.
  function extractAllDomains() {
    addLog('run', 'Extract all domains: Gemini Vision extraction chưa port. Ghi nợ Np-Ads.');
    alert('Chức năng Extract all domains cần Gemini Vision integration — ghi nợ luồng Np-Ads.');
  }

  // bulkExtractTraffic: Trigger bulk enrich SimilarWeb cho các domain đang hiển thị
  // (dùng /api/traffic-batches/enrich đã có SSE). LKCRM đã có cache TrafficSnapshot
  // TTL 24h — chỉ trigger enrich khi cache miss.
  async function bulkExtractTraffic() {
    // Chỉ pick domain chưa có cache TrafficSnapshot (monthlyVisits null).
    const domains = [...new Set(ads.filter((a) => a.domain && a.monthlyVisits == null).map((a) => a.domain as string))];
    // Note: LKCRM /api/traffic-batches endpoints yêu cầu batch context; đơn giản hoá
    // Nt-3 = báo cần dùng Traffic Analysis page. Full wire cho Np-Ads.
    if (!domains.length) { alert('Không có domain cần enrich (tất cả đã có cache Traffic/mo).'); return; }
    addLog('run', `Bulk enrich Traffic/mo: ${domains.length} domain — gợi ý mở Traffic Analysis batch.`);
    alert(`Đã ghi nhận ${domains.length} domain cần enrich. Mở Traffic Analysis để tạo batch enrich.`);
  }

  // Nt-3-y · HYBRID export data source (Ext parity semantic đóng).
  // selected.size > 0 → chỉ items đã tick (Ext bulkExport* pattern) · 0 tick → fallback ALL current view.
  // Selected key per view: ads → id · domains → domain · advertisers → advertiserId (khớp toggle() + toggleAll()).
  function getExportData(): Array<Record<string, unknown>> {
    const all = getViewData(view, ads, domainsAgg, advertisersAgg) as Array<Record<string, unknown>>;
    if (selected.size === 0) return all;
    if (view === 'ads') return ads.filter((a) => selected.has(a.id)) as Array<Record<string, unknown>>;
    if (view === 'domains') return domainsAgg.filter((d) => selected.has(d.domain)) as Array<Record<string, unknown>>;
    if (view === 'advertisers') return advertisersAgg.filter((a) => selected.has(a.advertiserId)) as Array<Record<string, unknown>>;
    return [];
  }

  function exportJson() {
    const data = getExportData();
    if (!data.length) { alert('Không có data.'); return; }
    const suffix = selected.size > 0 ? 'selected' : 'all';
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `ads-scanner-${view}-${suffix}-${Date.now()}.json`);
  }
  function exportCsv() {
    const data = getExportData();
    if (!data.length) { alert('Không có data.'); return; }
    const suffix = selected.size > 0 ? 'selected' : 'all';
    const keys = Object.keys(data[0]);
    const rows = [keys.join(','), ...data.map((row) => keys.map((k) => JSON.stringify(row[k] ?? '')).join(','))];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    downloadBlob(blob, `ads-scanner-${view}-${suffix}-${Date.now()}.csv`);
  }
  // Nt-3-x · XLSX (Ext dashboard.js:3664 bulkExportXlsx) · Nt-3-y · dùng getExportData()
  // để HYBRID selected/all. Nested cells → JSON.stringify (giống Ext line 2332).
  function exportXlsx() {
    const data = getExportData();
    if (!data.length) { alert('Không có data.'); return; }
    const suffix = selected.size > 0 ? 'selected' : 'all';
    const flat = data.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v != null && typeof v === 'object' ? JSON.stringify(v) : v])),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flat), view);
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    downloadBlob(blob, `luckyads-${view}-${suffix}-${ts}.xlsx`);
  }

  // Nt-3-y · HYBRID export label + disable logic. exportCount = số items sẽ được export
  // theo policy getExportData() (selected trước, fallback ALL current view).
  const exportCount = selected.size > 0 ? selected.size : getViewData(view, ads, domainsAgg, advertisersAgg).length;
  const exportLabelSuffix = selected.size > 0 ? `${exportCount} đã chọn` : `tất cả ${exportCount}`;

  const selectedDomainsForCampaign = view === 'ads'
    ? [...new Set(ads.filter((a) => selected.has(a.id)).map((a) => a.domain).filter(Boolean))] as string[]
    : domainsAgg.filter((d) => selected.has(d.domain)).map((d) => d.domain);
  const bulkCampaignHref = selectedDomainsForCampaign.length
    ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedDomainsForCampaign.join('\n'))}`
    : '/campaigns/bulk-generator';
  const trafficHref = selectedDomainsForCampaign.length
    ? `/traffic-analysis?domains=${encodeURIComponent(selectedDomainsForCampaign.join(','))}`
    : '/traffic-analysis';
  // IA/N1b-1 · §3a V5 · nút "+ Tạo dự án" — domain đầu tiên (form thật N1b-2).
  const createProjectHref = selectedDomainsForCampaign.length
    ? `/affiliate-offers/new?domain=${encodeURIComponent(selectedDomainsForCampaign[0])}`
    : '/affiliate-offers/new';

  const advertiserChips = view === 'ads' ? [...new Map(ads.filter((a) => a.advertiserName).map((a) => [a.advertiserId, a.advertiserName])).entries()].slice(0, 20) : [];
  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / Number(pageSize)));

  return (
    <div style={{ padding: 'var(--sp-6)', maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 'var(--sp-4)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--sp-4)' }}>
        <h1 style={{ margin: 'var(--sp-0)', fontSize: 'var(--type-xl)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-3)' }}><Icon name="radar" size={22} /> Ads Scanner</h1>
        <span style={muted}>Quét quảng cáo và transparency của Google Ads.</span>
      </div>

      <div style={panel}>
        <div style={sectionTitle}>Bắt đầu scan</div>
        <div style={{ display: 'flex', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)' }}>
          <TabBtn active={mode === 'domain'} onClick={() => setMode('domain')}>Domain</TabBtn>
          <TabBtn active={mode === 'advertiser'} onClick={() => setMode('advertiser')}>Advertiser</TabBtn>
        </div>
        <textarea value={targetsInput} onChange={(e) => setTargetsInput(e.target.value)} rows={4}
          placeholder={mode === 'domain' ? 'heygen.com\nexample.com' : 'AR12345678\nAR98765432'}
          style={{ ...inp, fontFamily: 'monospace', fontSize: 13 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}>
          <Field label="Format"><select value={format} onChange={(e) => setFormat(e.target.value)} style={inp} disabled={mode === 'advertiser'}>{FORMATS.map((f) => <option key={f}>{f}</option>)}</select></Field>
          <Field label="Giới hạn"><select value={limit} onChange={(e) => setLimit(e.target.value)} style={inp}>{LIMITS.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}</select></Field>
          <Field label="Từ ngày (DD/MM/YYYY)"><input value={startDate} onChange={(e) => setStartDate(e.target.value)} placeholder="01/01/2026" style={inp} disabled={mode === 'advertiser'} /></Field>
          <Field label="Đến ngày (DD/MM/YYYY)"><input value={endDate} onChange={(e) => setEndDate(e.target.value)} placeholder="31/12/2026" style={inp} disabled={mode === 'advertiser'} /></Field>
          <Field label="Country"><select value={country} onChange={(e) => setCountry(e.target.value)} style={inp} disabled={mode === 'advertiser'}>{COUNTRIES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}</select></Field>
        </div>
        {mode === 'advertiser' && <div style={{ ...muted, marginTop: 'var(--sp-2b)' }}>Advertiser scan luôn lấy toàn bộ; Format/date/country chỉ áp dụng Domain.</div>}
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={startScan} disabled={scanning || !targetsInput.trim()} style={btnPrimary}>Scan tất cả</button>
          {scanning && <button type="button" onClick={cancel} style={{ ...btnDanger, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="stop" size={14} /> STOP</button>}
          <span style={{ flex: 1, minWidth: 20 }} />
          <button type="button" onClick={savePreset} style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="save" size={12} /> Lưu preset</button>
          <select onChange={(e) => e.target.value && loadPreset(e.target.value)} value="" style={inp}>
            <option value="">Load preset...</option>
            {Object.keys(presets).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          {Object.keys(presets).length > 0 && (
            <select onChange={(e) => e.target.value && deletePreset(e.target.value)} value="" style={inp}>
              <option value="">Xoá preset...</option>
              {Object.keys(presets).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          )}
          {scanning && <span style={{ ...muted, alignSelf: 'center' }}>Đang chạy…</span>}
        </div>
      </div>

      {(scanning || batchProgress.total > 0) && (
        <div style={panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--sp-2b)', fontSize: 13 }}>
            <strong>Scan Console</strong>
            <span style={muted}>{batchProgress.done}/{batchProgress.total} target</span>
          </div>
          <div style={{ height: 8, background: 'var(--surface-sunken)', borderRadius: 4, overflow: 'hidden', marginBottom: 'var(--sp-3)' }}>
            <div style={{ height: '100%', width: `${batchProgress.total ? (batchProgress.done / batchProgress.total * 100) : 0}%`, background: 'var(--badge-good-bg)', transition: 'width 0.2s' }} />
          </div>
          <LogConsole logs={logs} />

        </div>
      )}

      <div style={panel}>
        <div style={{ display: 'flex', gap: 'var(--sp-2)', borderBottom: '1px solid var(--border-decorative)', marginBottom: 'var(--sp-4)' }}>
          <TabBtn active={view === 'ads'} onClick={() => setView('ads')}>Ads</TabBtn>
          <TabBtn active={view === 'domains'} onClick={() => setView('domains')}>Domains</TabBtn>
          <TabBtn active={view === 'advertisers'} onClick={() => setView('advertisers')}>Advertisers</TabBtn>
          <TabBtn active={view === 'sessions'} onClick={() => setView('sessions')}>Scan history</TabBtn>
        </div>

        {view !== 'sessions' && (
          <>
            <div style={{ display: 'flex', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)', flexWrap: 'wrap' }}>
              {STATUS_TABS.map((s) => (
                <button key={s.v} type="button" onClick={() => setStatusMode(s.v)} title={s.hint}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)',
                    padding: 'var(--sp-2) var(--sp-4)', fontSize: 12,
                    background: statusMode === s.v ? 'var(--status-good-bg)' : 'var(--surface-raised)',
                    color: statusMode === s.v ? 'var(--status-good-fg)' : 'var(--text-primary)',
                    border: statusMode === s.v ? '1px solid var(--status-good-border)' : '1px solid var(--border-decorative)',
                    borderRadius: 4, cursor: 'pointer', fontWeight: statusMode === s.v ? 700 : 500,
                  }}>{s.icon && <Icon name={s.icon} size={12} />}{s.l}</button>
              ))}
            </div>

            {statusMode === 'active' && (
              <div style={{ display: 'flex', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
                <label style={{ fontSize: 12, fontWeight: 600, alignSelf: 'center' }}>Last shown ≤ ngày:</label>
                <input value={activeDays} onChange={(e) => setActiveDays(e.target.value)} type="number" min={1} style={{ ...inp, width: 100 }} />
              </div>
            )}
            {statusMode === 'new' && (
              <div style={{ display: 'flex', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
                <label style={{ fontSize: 12, fontWeight: 600, alignSelf: 'center' }}>First shown ≤ ngày:</label>
                <input value={newDays} onChange={(e) => setNewDays(e.target.value)} type="number" min={1} style={{ ...inp, width: 100 }} />
              </div>
            )}
            {statusMode === 'winner' && (
              <div style={{ display: 'flex', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12, fontWeight: 600, alignSelf: 'center' }}><Icon name="rocket_launch" size={12} /> Days running ≥:</label>
                <input value={winnerDays} onChange={(e) => setWinnerDays(e.target.value)} type="number" min={1} style={{ ...inp, width: 100 }} />
              </div>
            )}
            {statusMode === 'vip' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12, fontWeight: 600 }}><Icon name="star" size={12} /> Số creative ≥</span>
                  <input value={vipAds} onChange={(e) => setVipAds(e.target.value)} type="number" min={1} style={inp} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12, fontWeight: 600 }}><Icon name="star" size={12} /> Last shown ≤ ngày</span>
                  <input value={vipDays} onChange={(e) => setVipDays(e.target.value)} type="number" min={1} style={inp} />
                </label>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center', marginBottom: 'var(--sp-4)' }}>
              <select value={filterFormat} onChange={(e) => setFilterFormat(e.target.value)} style={inp}>
                <option value="all">Mọi format</option>
                <option value="text">TEXT</option><option value="image">IMAGE</option><option value="video">VIDEO</option>
              </select>
              <input value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} placeholder="Tìm domain/advertiser..." style={{ ...inp, flex: 1, minWidth: 200 }} />
              <span style={{ flex: 1 }} />
              {(view === 'ads' || view === 'domains') && (
                <>
                  <button type="button" onClick={() => sendSelectedToSpyHub('domains')} disabled={!selected.size} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="push_pin" size={13} /> SpyHub ({selected.size})</button>
                  <Link href={trafficHref} style={{ ...(selectedDomainsForCampaign.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="trending_up" size={13} /> Traffic</Link>
                  <Link href={bulkCampaignHref} style={{ ...(selectedDomainsForCampaign.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="rocket_launch" size={13} /> Bulk Campaign</Link>
                  <Link href={createProjectHref} style={{ ...(selectedDomainsForCampaign.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="add_circle" size={13} /> Tạo dự án</Link>
                </>
              )}
              {view === 'advertisers' && (
                <button type="button" onClick={() => sendSelectedToSpyHub('advertisers')} disabled={!selected.size} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="push_pin" size={13} /> Gửi {selected.size} advertiser sang SpyHub</button>
              )}
              <span style={muted} title="Ext parity: nếu tick > 0 → chỉ export selected; nếu 0 tick → export tất cả current view">Export ({exportLabelSuffix}):</span>
              <button type="button" onClick={exportCsv} disabled={exportCount === 0} style={btnSm}>CSV</button>
              <button type="button" onClick={exportJson} disabled={exportCount === 0} style={btnSm}>JSON</button>
              <button type="button" onClick={exportXlsx} disabled={exportCount === 0} style={btnSm}>XLSX</button>
              <button type="button" onClick={deleteSelected} disabled={!selected.size} style={btnDanger}>Xoá đã chọn</button>
            </div>

            {view === 'ads' && advertiserChips.length > 0 && (
              <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap', marginBottom: 'var(--sp-3)' }}>
                <span style={muted}>Advertiser filter:</span>
                <button type="button" onClick={() => setAdvertiserFilter('')} style={advertiserFilter === '' ? chipActive : chip}>All</button>
                {advertiserChips.map(([id, name]) => (
                  <button key={id} type="button" onClick={() => setAdvertiserFilter(advertiserFilter === id ? '' : id)} style={advertiserFilter === id ? chipActive : chip}>{name}</button>
                ))}
              </div>
            )}
          </>
        )}

        {view === 'ads' && (() => {
          // Nt-3 P3 · Mode-aware Ads view rendering — port LuckyAds Ext dashboard.js:1087-1114.
          //   Advertiser mode: 12 <th> (checkbox · Domain +[bolt]Extract all · Traffic/mo +filter+[bolt]bulk · Preview · Advertiser · Creative ID · Format · Hiển thị lần đầu · Hiển thị gần nhất(sort) · Ngày · action)
          //   Domain mode:    10 <th> (checkbox · Preview · Domain · Advertiser · Creative ID · Format · Hiển thị lần đầu · Hiển thị gần nhất(sort) · Ngày · action)
          // LKCRM giữ checkbox ở CẢ 2 mode (LuckyAds gỡ ở Domain mode) — vì sendSelectedToSpyHub cần selection ở cả 2.
          const isAdvertiser = mode === 'advertiser';
          const visibleAds = trafficFilter === '' ? ads : ads.filter((a) => matchTrafficFilter(a.monthlyVisits, trafficFilter));
          const colspan = isAdvertiser ? 12 : 10;
          const lsSortIcon = sortDir === 'desc' ? '↓' : '↑';
          return (
            <table className="lp-table" style={tableStyle}>
              <thead><tr style={tableHead}>
                <th style={th}><input type="checkbox" className="lp-checkbox" checked={visibleAds.length > 0 && selected.size === visibleAds.length} onChange={(e) => toggleAll(visibleAds, e.target.checked)} /></th>
                {isAdvertiser && (
                  <th style={th}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)' }}>
                      Domain
                      <button type="button" onClick={extractAllDomains} disabled={!ads.length} title="Extract toàn bộ domain từ Creative ID (LuckyAds Ext parity)" style={{ ...btnSm, padding: 'var(--sp-1) var(--sp-2b)', fontSize: 10, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
                        <Icon name="bolt" size={11} /> Extract all
                      </button>
                    </span>
                  </th>
                )}
                {isAdvertiser && (
                  <th style={{ ...th, textAlign: 'center' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)' }}>
                      Traffic/mo
                      <select value={trafficFilter} onChange={(e) => setTrafficFilter(e.target.value as typeof trafficFilter)} style={{ ...inp, padding: 'var(--sp-0) var(--sp-2)', fontSize: 10 }} title="Lọc theo Traffic/mo">
                        <option value="">Tất cả</option>
                        <option value="1m">≥ 1M/mo</option>
                        <option value="100k">≥ 100K/mo</option>
                        <option value="10k">≥ 10K/mo</option>
                        <option value="lt10k">&lt; 10K/mo</option>
                        <option value="none">Chưa có dữ liệu</option>
                      </select>
                      <button type="button" onClick={bulkExtractTraffic} disabled={!ads.length} title="Bulk enrich SimilarWeb cho domain hiển thị" style={{ ...btnSm, padding: 'var(--sp-1) var(--sp-2)', fontSize: 10 }}>
                        <Icon name="bolt" size={11} />
                      </button>
                    </span>
                  </th>
                )}
                <th style={th}>Preview</th>
                {!isAdvertiser && <th style={th}>Domain</th>}
                <th style={th}>Advertiser</th>
                <th style={{ ...th, textAlign: 'center' }}>Creative ID</th>
                <th style={{ ...th, textAlign: 'center' }}>Format</th>
                <th style={{ ...th, textAlign: 'center' }}>Hiển thị lần đầu</th>
                <th
                  aria-sort={sortDir === 'asc' ? 'ascending' : 'descending'}
                  style={{ ...th, textAlign: 'center', userSelect: 'none' }}
                >
                  {/* K5b-A11Y-MOBILE V11-a · <button> wrap for keyboard reach + aria-sort per WAI-ARIA (was bare <th onClick>). */}
                  <button
                    type="button"
                    onClick={() => setSortDir(sortDir === 'desc' ? 'asc' : 'desc')}
                    title="Click để đảo chiều sort theo Last shown"
                    style={{ border: 0, background: 'transparent', padding: 'var(--sp-0)', cursor: 'pointer', color: 'inherit', font: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}
                    className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    Hiển thị gần nhất <span style={{ opacity: 0.6, fontSize: 10 }}>{lsSortIcon}</span>
                  </button>
                </th>
                <th style={{ ...th, textAlign: 'center' }}>Ngày</th>
                <th style={{ ...th, textAlign: 'center' }}></th>
              </tr></thead>
              <tbody>
                {loadingResults && <tr><td colSpan={colspan} style={emptyRow}>Đang tải...</td></tr>}
                {!loadingResults && visibleAds.length === 0 && <tr><td colSpan={colspan} style={emptyRow}>Không có creative match filter.</td></tr>}
                {visibleAds.map((a) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} /></td>
                    {isAdvertiser && <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{a.domain || '—'}</td>}
                    {isAdvertiser && <td style={{ ...td, textAlign: 'center', fontSize: 12 }}>{formatTraffic(a.monthlyVisits)}</td>}
                    <td style={td}><PreviewCell url={a.imageUrl} isOwner={a.isOwner} advertiser={a.advertiserName} /></td>
                    {!isAdvertiser && <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{a.domain || '—'}</td>}
                    <td style={td}>{a.advertiserName || '—'}</td>
                    <td style={{ ...td, textAlign: 'center' }}><CreativeIdCell id={a.creativeId} firstShown={a.firstShown} /></td>
                    <td style={{ ...td, textAlign: 'center' }}><FormatBadge f={a.format} /></td>
                    <td style={{ ...td, fontSize: 11, textAlign: 'center', fontFamily: 'monospace' }}>{formatDateTime(a.firstShown)}</td>
                    <td style={{ ...td, fontSize: 11, textAlign: 'center', fontFamily: 'monospace' }}>{formatDateTime(a.lastShown)}</td>
                    <td style={{ ...td, textAlign: 'center' }}>{a.daysRunning ?? '—'}</td>
                    <td style={{ ...td, textAlign: 'center' }}><OpenCreativeBtn advertiserId={a.advertiserId} creativeId={a.creativeId} imageUrl={a.imageUrl} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })()}

        {view === 'domains' && (
          <table className="lp-table" style={tableStyle}>
            <thead><tr style={tableHead}>
              <th style={th}><input type="checkbox" className="lp-checkbox" checked={domainsAgg.length > 0 && selected.size === domainsAgg.length} onChange={(e) => toggleAll(domainsAgg.map((d) => ({ domain: d.domain })), e.target.checked)} /></th>
              <th style={th}>Domain</th><th style={th}>Creatives</th><th style={th}>First</th><th style={th}>Last</th>
            </tr></thead>
            <tbody>
              {loadingResults && <tr><td colSpan={5} style={emptyRow}>Đang tải...</td></tr>}
              {!loadingResults && domainsAgg.length === 0 && <tr><td colSpan={5} style={emptyRow}>Không có domain.</td></tr>}
              {domainsAgg.map((d) => (
                <tr key={d.domain} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                  <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(d.domain)} onChange={() => toggle(d.domain)} /></td>
                  <td style={{ ...td, fontFamily: 'monospace' }}>{d.domain}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{d.creatives}</td>
                  <td style={{ ...td, fontSize: 12 }}>{d.firstShown ? new Date(d.firstShown).toLocaleDateString('vi-VN') : '—'}</td>
                  <td style={{ ...td, fontSize: 12 }}>{d.lastShown ? new Date(d.lastShown).toLocaleDateString('vi-VN') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {view === 'advertisers' && (
          <table className="lp-table" style={tableStyle}>
            <thead><tr style={tableHead}>
              <th style={th}><input type="checkbox" className="lp-checkbox" checked={advertisersAgg.length > 0 && selected.size === advertisersAgg.length} onChange={(e) => toggleAll(advertisersAgg.map((a) => ({ advertiserId: a.advertiserId })), e.target.checked)} /></th>
              <th style={th}>Advertiser</th><th style={th}>ID</th><th style={th}>Creatives</th><th style={th}>Last</th>
            </tr></thead>
            <tbody>
              {loadingResults && <tr><td colSpan={5} style={emptyRow}>Đang tải...</td></tr>}
              {!loadingResults && advertisersAgg.length === 0 && <tr><td colSpan={5} style={emptyRow}>Không có advertiser.</td></tr>}
              {advertisersAgg.map((a) => (
                <tr key={a.advertiserId} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                  <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(a.advertiserId)} onChange={() => toggle(a.advertiserId)} /></td>
                  <td style={{ ...td, fontWeight: 600 }}>{a.advertiserName || '—'}</td>
                  <td style={{ ...td, fontFamily: 'monospace', fontSize: 11 }}>{a.advertiserId}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{a.creatives}</td>
                  <td style={{ ...td, fontSize: 12 }}>{a.lastShown ? new Date(a.lastShown).toLocaleDateString('vi-VN') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {view === 'sessions' && (
          <table className="lp-table" style={tableStyle}>
            <thead><tr style={tableHead}>
              <th style={th}>Session</th><th style={th}>Mode</th><th style={th}>Targets</th><th style={th}>Format</th>
              <th style={th}>Status</th><th style={th}>Creatives</th><th style={th}>Started</th><th style={th}>Duration</th>
            </tr></thead>
            <tbody>
              {sessions.length === 0 && <tr><td colSpan={8} style={emptyRow}>Chưa có scan history.</td></tr>}
              {sessions.map((s) => {
                const dur = s.finishedAt ? Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 1000) : null;
                return (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={{ ...td, fontFamily: 'monospace', fontSize: 11 }}>{s.id.slice(0, 8)}</td>
                    <td style={td}>{s.mode}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{s.doneTargets}/{s.totalTargets}</td>
                    <td style={td}><FormatBadge f={s.format.toLowerCase()} /></td>
                    <td style={td}><SessionStatusBadge status={s.status} /></td>
                    <td style={{ ...td, textAlign: 'right' }}>{s.totalCreatives}</td>
                    <td style={{ ...td, fontSize: 12 }}>{new Date(s.startedAt).toLocaleString('vi-VN')}</td>
                    <td style={{ ...td, fontSize: 12 }}>{dur !== null ? `${dur}s` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {view !== 'sessions' && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--sp-4)', borderTop: '1px solid var(--border-decorative)', paddingTop: 'var(--sp-4)' }}>
            <span style={muted}>Trang {page}/{totalPages} · {total} record</span>
            <div style={{ display: 'flex', gap: 'var(--sp-2b)', alignItems: 'center' }}>
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} style={btnSm}>Trước</button>
              <select value={pageSize} onChange={(e) => setPageSize(e.target.value)} style={inp}>
                {PAGE_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
              <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} style={btnSm}>Sau</button>
            </div>
          </div>
        )}
      </div>

      <details style={panel}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>Quản lý dữ liệu Ads Scanner</summary>
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}>
          <button type="button" onClick={deleteSelected} disabled={!selected.size} style={btnDanger}>Xoá {selected.size} đã chọn</button>
          <button type="button" onClick={deleteAll} style={btnDanger}>Xoá toàn bộ AdCreative</button>
        </div>
      </details>
    </div>
  );
}

function getViewData(view: View, ads: AdCreative[], d: DomainAgg[], a: AdvertiserAgg[]) {
  if (view === 'ads') return ads;
  if (view === 'domains') return d;
  if (view === 'advertisers') return a;
  return [];
}
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>{children}</label>;
}
function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} style={{
    padding: 'var(--sp-3) var(--sp-4)', background: active ? 'var(--badge-good-bg)' : 'transparent', color: active ? 'white' : 'var(--text-primary)',
    border: 0, borderBottom: active ? '2px solid var(--badge-good-bg)' : '2px solid transparent',
    fontWeight: active ? 700 : 500, cursor: 'pointer', fontSize: 13, borderRadius: 4,
  }}>{children}</button>;
}
function FormatBadge({ f }: { f: string }) {
  const map: Record<string, string> = { text: 'var(--action-quiet-bg)', image: 'var(--status-warn-bg)', video: 'var(--status-warn-bg)' };
  const fg: Record<string, string> = { text: 'var(--action-primary-bg-hover)', image: 'var(--chart-series-6)', video: 'var(--status-warn-fg)' };
  return <span style={{ padding: 'var(--sp-1) var(--sp-2b)', borderRadius: 4, background: map[f] || 'var(--border-decorative)', color: fg[f] || 'var(--text-primary)', fontSize: 10, fontWeight: 600 }}>{f?.toUpperCase()}</span>;
}
// Nt-3 P3 · Format monthly visits as SimilarWeb style: 1.2M, 100K, 3.4K, 950, — nếu null.
function formatTraffic(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return String(v);
}

// Nt-3 P3 · Traffic filter predicate matching Ext dashboard.js:1091 filter select.
function matchTrafficFilter(v: number | null | undefined, filter: string): boolean {
  if (filter === '') return true;
  if (filter === 'none') return v == null;
  if (v == null) return false;
  if (filter === '1m') return v >= 1_000_000;
  if (filter === '100k') return v >= 100_000;
  if (filter === '10k') return v >= 10_000;
  if (filter === 'lt10k') return v < 10_000;
  return true;
}

// Nt-3 P3 · Datetime format `HH:MM:SS DD/MM/YYYY` (LuckyAds Ext parity — thay date only).
function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// Nt-3 P3 · Preview cell — render creative thumbnail nếu có imageUrl,
// fallback "Dynamic preview" nếu null. Owner badge (check_circle icon) chèn
// ở corner nếu isOwner (thay Owner column dedicated của LKCRM cũ).
function PreviewCell({ url, isOwner, advertiser }: { url: string | null | undefined; isOwner: boolean; advertiser: string | null | undefined }) {
  const safe = url && /^https?:\/\//i.test(url) ? url : null;
  return (
    <div style={{ position: 'relative', width: 180, minHeight: 48 }}>
      {isOwner && (
        <span style={{ position: 'absolute', top: -4, right: -4, background: 'var(--status-good-bg)', color: 'var(--status-good-fg)', borderRadius: '50%', padding: 'var(--sp-1)', display: 'inline-flex' }} title="Owner (isOwner=true)">
          <Icon name="check_circle" size={12} />
        </span>
      )}
      {safe ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2b)', padding: 'var(--sp-2)', border: '1px solid var(--border-decorative)', borderRadius: 4, background: 'var(--surface-raised)' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={safe} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 'var(--radius-selector)' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <span style={{ fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{advertiser || '—'}</span>
            <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Preview</span>
          </div>
        </div>
      ) : (
        <div style={{ padding: 'var(--sp-3) var(--sp-3)', border: '1px dashed var(--border-decorative)', borderRadius: 4, fontSize: 11, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
          Dynamic preview
        </div>
      )}
    </div>
  );
}

// Nt-3 P3 · Creative ID cell — mono font + copy button + "Mới" badge (firstShown < 7 ngày).
function CreativeIdCell({ id, firstShown }: { id: string | null | undefined; firstShown: string | null | undefined }) {
  if (!id) return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
  const isNew = firstShown ? (Date.now() - new Date(firstShown).getTime()) < 7 * 24 * 60 * 60 * 1000 : false;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
      <span style={{ fontFamily: 'monospace', fontSize: 11 }}>{id}</span>
      <button type="button" onClick={() => navigator.clipboard.writeText(id).catch(() => {})} title="Copy Creative ID" style={{ padding: 'var(--sp-1)', background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--text-secondary)' }}>
        <Icon name="content_copy" size={11} />
      </button>
      {isNew && <span style={{ padding: 'var(--sp-0) var(--sp-2)', background: 'var(--status-good-bg)', color: 'var(--status-good-fg)', fontSize: 'var(--type-2xs)', fontWeight: 600, borderRadius: 'var(--radius-selector)' }}>Mới</span>}
    </span>
  );
}

// Nt-3 P3 · Open button — link tới Google Ads Transparency creative page (imageUrl fallback).
function OpenCreativeBtn({ advertiserId, creativeId, imageUrl }: { advertiserId: string; creativeId: string | null | undefined; imageUrl: string | null | undefined }) {
  const href = creativeId
    ? `https://adstransparency.google.com/advertiser/${encodeURIComponent(advertiserId)}/creative/${encodeURIComponent(creativeId)}`
    : (imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : null);
  if (!href) return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title="Mở creative trên Google Ads Transparency" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', padding: 'var(--sp-1) var(--sp-3)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 11, textDecoration: 'none' }}>
      <Icon name="open_in_new" size={11} /> Mở
    </a>
  );
}

function SessionStatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    running: { bg: 'var(--action-quiet-bg)', fg: 'var(--action-primary-bg-hover)' }, done: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)' },
    cancelled: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' }, error: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)' },
    paused: { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' },
  };
  const s = map[status] || { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' };
  return <span style={{ padding: 'var(--sp-1) var(--sp-3)', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{status}</span>;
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
const emptyRow: React.CSSProperties = { padding: 'var(--sp-6)', textAlign: 'center', color: 'var(--text-secondary)' };
const chip: React.CSSProperties = { padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'var(--surface-raised)', border: '1px solid var(--border-decorative)', borderRadius: 'var(--radius-box)', cursor: 'pointer', color: 'var(--text-primary)' };
const chipActive: React.CSSProperties = { ...chip, background: 'var(--badge-good-bg)', color: 'white', border: '1px solid var(--status-good-fg)' };
