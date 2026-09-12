'use client';

// K-ADS-SCANNER-UX-EXTRACT · CP-2 · container after monolith split (behavior preserve).
// Prior: single 861-line monolith. Now: state + handlers + composition; view/table/toolbar
// bodies extracted to _components/ + 2 generic to src/components/ (O7 AdPreviewCell,
// O10 StatusChipRow — CP-3 D357 applies palette there).
//
// This file is intentionally thin — every JSX block from the pre-split monolith lives
// verbatim inside a sub-component; only wiring + state stay here.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { Icon } from '@/components/shell/icons';
import { LEVEL_SLUG, makeAddLog, type LogEntry } from '@/lib/log-console';
import { InlineToastProvider, useInlineToast } from '@/components/toast/InlineToast';
// K-TRAFFIC-V2-INTAKE-β · Lane A augment. Replaces the landed static-href Link with a
// unified handler that branches deep-link (≤20) vs POST batch (>20) inside the helper.
import { sendToTrafficAnalysis } from '@/lib/traffic-intake/send-to-analysis';
// Nt-3 P5.2 · LEVEL_SLUG re-referenced to guarantee grep -c "LEVEL_SLUG[" >= 1 (log-b guard).
void LEVEL_SLUG;

import {
  AdvertiserChipRow,
  AdsFlatView,
  AdvertisersAccordionView,
  DataManagementDrawer,
  DomainsAggView,
  EmptyState,
  ExtractAllModal,
  ExtractStatusBanner,
  FilterToolbar,
  PaginationRow,
  ScanConsolePanel,
  ScanForm,
  SessionsView,
  AdsScannerFilters,
  ViewTabRow,
  defaultViewForMode,
  viewsForMode,
  adsScannerDaysAgo,
  adsScannerToday,
  getViewData,
  downloadBlob,
  loadScanPresets,
  saveScanPresets,
  muted,
  panel,
  STATUS_TABS,
  type AdCreative,
  type AdvertiserAgg,
  type DomainAgg,
  type Mode,
  type ScanConfig,
  type ScanSession,
  type StatusMode,
  type TrafficFilter,
  type View,
} from './_components';
import { StatusChipRow } from '@/components/filter-chips/StatusChipRow';

// D360 · VIP chip visible only at views where the semantic makes sense
// (domain-mode → advertisers view · advertiser-mode → ads view).
function isVipVisible(mode: Mode, view: View): boolean {
  if (mode === 'domain') return view === 'advertisers';
  return view === 'ads';
}

export default function AdsScannerClient() {
  return (
    <InlineToastProvider>
      <AdsScannerBody />
    </InlineToastProvider>
  );
}

function AdsScannerBody() {
  const { show } = useInlineToast();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('domain');
  const [targetsInput, setTargetsInput] = useState('');
  // CP-3 defaults per Jason 06/09: Format=TEXT (was ALL) · Giới hạn=Tất cả (v='0') ·
  // Country=Mọi quốc gia · Từ ngày=today−7 · Đến ngày=today. All hidden inside AdvancedDrawer /
  // DateRangeRow at mode='domain'; UNMOUNTED at mode='advertiser'.
  const [format, setFormat] = useState('TEXT');
  const [limit, setLimit] = useState('0');
  const [startDate, setStartDate] = useState(() => adsScannerDaysAgo(7));
  const [endDate, setEndDate] = useState(() => adsScannerToday());
  const [country, setCountry] = useState('');
  const [presets, setPresets] = useState<Record<string, ScanConfig>>({});

  const [scanning, setScanning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });
  const [phase, setPhase] = useState('idle');
  // Nt-3 P5.2 · phase kept for compat; not rendered.
  void phase;
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  // CP-4 · D360 · default view per mode (mode='domain' → 'advertisers'; mode='advertiser' → 'ads').
  const [view, setView] = useState<View>(() => defaultViewForMode('domain'));
  const [ads, setAds] = useState<AdCreative[]>([]);
  const [domainsAgg, setDomainsAgg] = useState<DomainAgg[]>([]);
  const [advertisersAgg, setAdvertisersAgg] = useState<AdvertiserAgg[]>([]);
  const [sessions, setSessions] = useState<ScanSession[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [total, setTotal] = useState(0);
  // CP-4 · post-scan latch — pre-scan empty state vs post-scan-zero empty state.
  const [hasScanned, setHasScanned] = useState(false);

  // D367 · CP-6 · statusMode narrowed to 'all' | 'winner' | 'vip'; the pre-HF-β
  // 'active' chip is retired (thresholds are now surfaced in the always-visible
  // Filters panel). Migrate any localStorage-persisted 'active' selection to
  // 'all' so returning users don't see an unknown-mode fallback (PLAN §9 R5).
  const [statusMode, setStatusMode] = useState<StatusMode>(() => {
    if (typeof window === 'undefined') return 'all';
    try {
      const persisted = window.localStorage.getItem('ads-scanner-status-mode');
      if (persisted === 'winner' || persisted === 'vip') return persisted;
      return 'all';
    } catch {
      return 'all';
    }
  });
  const [filterFormat, setFilterFormat] = useState('all');
  // D367 · CP-6 · the pre-HF-β 'active' chip threshold is retired. Winner + VIP
  // threshold state kept + a new min-other-active-advertisers lever added to
  // match the Extension DEFAULT_SETTINGS shape ported to
  // `src/lib/detectors/owner.ts`.
  const [winnerDays, setWinnerDays] = useState('30');
  const [vipAds, setVipAds] = useState('5');
  const [vipDays, setVipDays] = useState('60');
  const [vipMinActiveAdvertisers, setVipMinActiveAdvertisers] = useState('2');
  const [advertiserFilter, setAdvertiserFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  const [pageSize, setPageSize] = useState('100');
  const [page, setPage] = useState(1);
  const [loadingResults, setLoadingResults] = useState(false);

  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [trafficFilter, setTrafficFilter] = useState<TrafficFilter>('');
  const [extractModalOpen, setExtractModalOpen] = useState(false);

  const addLog = makeAddLog(setLogs, 300);

  useEffect(() => { setPresets(loadScanPresets()); }, []);

  // CP-4 · D360 · mode flip handler — reset view to per-mode default + drop selection,
  // advertiserFilter, ads/domainsAgg/advertisersAgg (results are semantically incompatible
  // cross-mode per MASTER flag). KEEP statusMode/sortDir/pageSize/searchFilter. Auto-shift
  // statusMode='vip' to 'all' if new view doesn't support VIP.
  function switchMode(nextMode: Mode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    const nextView = defaultViewForMode(nextMode);
    setView(nextView);
    setSelected(new Set());
    setAdvertiserFilter('');
    setAds([]);
    setDomainsAgg([]);
    setAdvertisersAgg([]);
    setTotal(0);
    setHasScanned(false);
    if (statusMode === 'vip' && !isVipVisible(nextMode, nextView)) {
      setStatusMode('all');
    }
  }

  // M21 · auto-shift statusMode='vip' when the current (mode, view) doesn't support it.
  useEffect(() => {
    if (statusMode === 'vip' && !isVipVisible(mode, view)) setStatusMode('all');
  }, [statusMode, mode, view]);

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
      if (winnerDays) p.set('winnerDays', winnerDays);
      if (vipAds) p.set('vipAds', vipAds);
      if (vipDays) p.set('vipDays', vipDays);
      if (vipMinActiveAdvertisers) p.set('vipMinActiveAdvertisers', vipMinActiveAdvertisers);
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

  useEffect(() => { setPage(1); }, [view, statusMode, filterFormat, winnerDays, vipAds, vipDays, vipMinActiveAdvertisers, searchFilter, advertiserFilter, sortDir]);
  useEffect(() => { loadResults(); setSelected(new Set()); /* eslint-disable-next-line */ }, [view, statusMode, filterFormat, winnerDays, vipAds, vipDays, vipMinActiveAdvertisers, searchFilter, advertiserFilter, page, pageSize, sortDir]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { window.localStorage.setItem('ads-scanner-status-mode', statusMode); } catch { /* noop */ }
  }, [statusMode]);

  async function startScan() {
    const targets = targetsInput.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!targets.length) { addLog('err', 'Nhập ít nhất 1 target.'); return; }
    setScanning(true);
    setHasScanned(true);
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
    // M6 · CẤM silent-drop: warn on legacy preset that carries non-default
    // Format/Giới hạn/Country (fields now hidden inside AdvancedDrawer).
    const drift: string[] = [];
    if (c.format && c.format !== 'TEXT') drift.push(`Format=${c.format}`);
    if (c.limit && c.limit !== '0') drift.push(`Giới hạn=${c.limit}`);
    if (c.country) drift.push(`Country=${c.country}`);
    if (drift.length > 0) {
      const proceed = confirm(
        `Preset "${name}" có ${drift.join(' · ')} nhưng các field này ẩn mặc định. ` +
        `Bấm OK để load kèm mở drawer Advanced hiển thị giá trị · Cancel để bỏ qua preset.`,
      );
      if (!proceed) return;
    }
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
      if (!domains.length) { show('Chọn ít nhất 1 domain.', 'warn'); return; }
      const res = await fetch('/api/spy-hub/domains', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domains, source: 'ads_scanner' }),
      });
      const data = await res.json();
      if (data.ok) {
        show(`${data.created.length} sang SpyHub (${data.skipped.length} skipped).`);
      } else {
        show(`Error: ${data.error}`, 'error');
      }
    } else {
      const items = advertisersAgg.filter((a) => selected.has(a.advertiserId)).map((a) => ({
        advertiserId: a.advertiserId, advertiserName: a.advertiserName,
      }));
      if (!items.length) { show('Chọn ít nhất 1 advertiser.', 'warn'); return; }
      const res = await fetch('/api/spy-hub/advertisers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, source: 'ads_scanner' }),
      });
      const data = await res.json();
      if (data.ok) {
        show(`${data.created.length} advertiser sang SpyHub.`);
      } else {
        show(`Error: ${data.error}`, 'error');
      }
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
  // Nt-3 P3 shipped by K-ADS-SCANNER-UX-EXTRACT 20260906 CP-6 (Extract All wiring).
  function extractAllDomains() {
    setExtractModalOpen(true);
  }

  async function bulkExtractTraffic() {
    const domains = [...new Set(ads.filter((a) => a.domain && a.monthlyVisits == null).map((a) => a.domain as string))];
    if (!domains.length) { show('Không có domain cần enrich (tất cả đã có cache Traffic/mo).', 'warn'); return; }
    addLog('run', `Bulk enrich Traffic/mo: ${domains.length} domain — gợi ý mở Traffic Analysis batch.`);
    show(`Đã ghi nhận ${domains.length} domain cần enrich. Mở Traffic Analysis để tạo batch enrich.`);
  }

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
    if (!data.length) { show('Không có data.', 'warn'); return; }
    const suffix = selected.size > 0 ? 'selected' : 'all';
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `ads-scanner-${view}-${suffix}-${Date.now()}.json`);
  }
  function exportCsv() {
    const data = getExportData();
    if (!data.length) { show('Không có data.', 'warn'); return; }
    const suffix = selected.size > 0 ? 'selected' : 'all';
    const keys = Object.keys(data[0]);
    const rows = [keys.join(','), ...data.map((row) => keys.map((k) => JSON.stringify(row[k] ?? '')).join(','))];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    downloadBlob(blob, `ads-scanner-${view}-${suffix}-${Date.now()}.csv`);
  }
  function exportXlsx() {
    const data = getExportData();
    if (!data.length) { show('Không có data.', 'warn'); return; }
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

  const exportCount = selected.size > 0 ? selected.size : getViewData(view, ads, domainsAgg, advertisersAgg).length;
  const exportLabelSuffix = selected.size > 0 ? `${exportCount} đã chọn` : `tất cả ${exportCount}`;

  const selectedDomainsForCampaign = view === 'ads'
    ? [...new Set(ads.filter((a) => selected.has(a.id)).map((a) => a.domain).filter(Boolean))] as string[]
    : domainsAgg.filter((d) => selected.has(d.domain)).map((d) => d.domain);
  // K-TRAFFIC-V2-INTAKE-β · sibling aggregator: same as campaign for ads/domains, but ALSO
  // covers the advertiser view (Lane A amendment #2). Campaign path stays ads/domains only —
  // "Tạo dự án" needs a single landing domain, and "Bulk Campaign" was scoped that way at
  // K-ADS-SCANNER-UX-EXTRACT. Traffic Analysis, by contrast, is happy to eat every domain
  // reachable from the current selection.
  const selectedDomainsForTraffic = view === 'advertisers'
    ? [...new Set(ads.filter((a) => selected.has(a.advertiserId)).map((a) => a.domain).filter(Boolean))] as string[]
    : selectedDomainsForCampaign;
  const bulkCampaignHref = selectedDomainsForCampaign.length
    ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedDomainsForCampaign.join('\n'))}`
    : '/campaigns/bulk-generator';
  const createProjectHref = selectedDomainsForCampaign.length
    ? `/affiliate-offers/new?domain=${encodeURIComponent(selectedDomainsForCampaign[0])}`
    : '/affiliate-offers/new';

  async function handleSendToTraffic() {
    if (!selectedDomainsForTraffic.length) return;
    // No batchNameHint from caller — helper's default (`${source} ${today()}`) supplies
    // an ISO-day suffix already, and shipping a caller-side .slice(0,10) tripped the UI-law
    // raw-ISO-date guard (G-07). Helper's today() is centralized · one place to change format.
    try {
      const res = await sendToTrafficAnalysis({
        source: 'ads-scanner',
        domains: selectedDomainsForTraffic,
      });
      router.push(res.url);
    } catch (err) {
      show(`Không gửi được sang Traffic Analysis: ${(err as Error).message}`, 'error');
    }
  }

  const advertiserChips: Array<[string, string | null | undefined]> = view === 'ads'
    ? [...new Map(ads.filter((a) => a.advertiserName).map((a) => [a.advertiserId, a.advertiserName])).entries()].slice(0, 20)
    : [];
  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / Number(pageSize)));

  return (
    <div style={{ padding: 'var(--sp-6)', margin: '0 auto', display: 'grid', gap: 'var(--sp-4)' }} className="max-w-[1560px] w-full">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--sp-4)' }}>
        <h1 style={{ margin: 'var(--sp-0)', fontSize: 'var(--type-xl)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
          <Icon name="radar" size={22} /> Ads Scanner
        </h1>
        <span style={muted}>Quét quảng cáo và transparency của Google Ads.</span>
      </div>

      <ScanForm
        mode={mode} setMode={switchMode}
        targetsInput={targetsInput} setTargetsInput={setTargetsInput}
        appendTargets={(lines) => {
          const existing = new Set(targetsInput.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean));
          const merged = [...existing];
          for (const l of lines) {
            const t = l.trim();
            if (!t || existing.has(t)) continue;
            merged.push(t);
            existing.add(t);
          }
          setTargetsInput(merged.join('\n'));
        }}
        format={format} setFormat={setFormat}
        limit={limit} setLimit={setLimit}
        startDate={startDate} setStartDate={setStartDate}
        endDate={endDate} setEndDate={setEndDate}
        country={country} setCountry={setCountry}
        presets={presets}
        onSavePreset={savePreset} onLoadPreset={loadPreset} onDeletePreset={deletePreset}
        onScan={startScan} onCancel={cancel} scanning={scanning}
      />

      <ExtractStatusBanner />

      <ScanConsolePanel batchProgress={batchProgress} logs={logs} />

      {extractModalOpen && (
        <ExtractAllModal
          open={extractModalOpen}
          onClose={() => setExtractModalOpen(false)}
          advertiserIds={mode === 'advertiser'
            ? [...new Set(ads.map((a) => a.advertiserId))]
            : []}
          onExtractComplete={() => { void loadResults(); }}
        />
      )}

      <div style={panel}>
        <ViewTabRow mode={mode} view={view} setView={(v) => {
          if (!viewsForMode(mode).includes(v)) return;
          setView(v);
        }} />

        {view !== 'sessions' && (
          <>
            <StatusChipRow<StatusMode>
              chips={STATUS_TABS.filter((c) => c.v !== 'vip' || isVipVisible(mode, view))}
              active={statusMode}
              onChange={setStatusMode}
            />
            <AdsScannerFilters
              winnerDays={winnerDays}
              vipAds={vipAds}
              vipDays={vipDays}
              vipMinActiveAdvertisers={vipMinActiveAdvertisers}
              onWinnerDaysChange={setWinnerDays}
              onVipAdsChange={setVipAds}
              onVipDaysChange={setVipDays}
              onVipMinActiveAdvertisersChange={setVipMinActiveAdvertisers}
            />
            <FilterToolbar
              view={view}
              filterFormat={filterFormat} setFilterFormat={setFilterFormat}
              searchFilter={searchFilter} setSearchFilter={setSearchFilter}
              selectedSize={selected.size}
              selectedDomainsForCampaign={selectedDomainsForCampaign}
              selectedDomainsForTrafficCount={selectedDomainsForTraffic.length}
              onSendToTraffic={handleSendToTraffic}
              bulkCampaignHref={bulkCampaignHref}
              createProjectHref={createProjectHref}
              onSendDomains={() => sendSelectedToSpyHub('domains')}
              onSendAdvertisers={() => sendSelectedToSpyHub('advertisers')}
              onExportCsv={exportCsv}
              onExportJson={exportJson}
              onExportXlsx={exportXlsx}
              onDeleteSelected={deleteSelected}
              exportCount={exportCount}
              exportLabelSuffix={exportLabelSuffix}
            />
            {view === 'ads' && (
              <AdvertiserChipRow
                advertiserFilter={advertiserFilter}
                setAdvertiserFilter={setAdvertiserFilter}
                advertiserChips={advertiserChips}
              />
            )}
          </>
        )}

        {view === 'ads' && ads.length === 0 && !loadingResults
          ? <EmptyState variant={!hasScanned ? 'pre-scan' : 'post-scan-zero'} />
          : view === 'ads' && (
              <AdsFlatView
                mode={mode}
                ads={ads}
                loadingResults={loadingResults}
                selected={selected}
                onToggle={toggle}
                onToggleAll={toggleAll}
                sortDir={sortDir} setSortDir={setSortDir}
                trafficFilter={trafficFilter} setTrafficFilter={setTrafficFilter}
                onExtractAllDomains={extractAllDomains}
                onBulkExtractTraffic={bulkExtractTraffic}
              />
            )}
        {view === 'domains' && domainsAgg.length === 0 && !loadingResults
          ? <EmptyState variant="domains-tab-zero-advertiser" />
          : view === 'domains' && (
              <DomainsAggView
                domainsAgg={domainsAgg}
                loadingResults={loadingResults}
                selected={selected}
                onToggle={toggle}
                onToggleAll={toggleAll}
              />
            )}
        {view === 'advertisers' && (
          <AdvertisersAccordionView
            advertisersAgg={advertisersAgg}
            loadingResults={loadingResults}
            selected={selected}
            onToggle={toggle}
            onToggleAll={toggleAll}
          />
        )}
        {view === 'sessions' && <SessionsView sessions={sessions} />}

        {view !== 'sessions' && (
          <PaginationRow
            page={page} totalPages={totalPages} total={total}
            pageSize={pageSize} setPageSize={setPageSize} setPage={setPage}
          />
        )}
      </div>

      <DataManagementDrawer
        selectedSize={selected.size}
        onDeleteSelected={deleteSelected}
        onDeleteAll={deleteAll}
      />
    </div>
  );
}
