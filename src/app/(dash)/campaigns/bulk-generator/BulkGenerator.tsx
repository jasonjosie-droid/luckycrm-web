'use client';

import { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Icon } from '@/components/shell/icons';
import { LogConsole, LEVEL_SLUG, makeAddLog, type LogEntry } from '@/lib/log-console';

type SiteData = {
  brand?: string;
  sitelinks?: Array<{ text: string; url: string; score?: number }>;
  keywords?: string[];
  finalUrl?: string;
  callouts?: string[];
  refLink?: string;
} | null;

type Generated = {
  headlines?: string[];
  descriptions?: string[];
  callouts?: string[];
  sitelinks?: Array<{ text: string; url: string }>;
  path1?: string;
  path2?: string;
  keywords?: string[];
} | null;

type RowStatus = 'idle' | 'parsing' | 'parsed' | 'generating' | 'done' | 'error';

type RowCounts = {
  headlines: number;
  descriptions: number;
  callouts: number;
  sitelinks: number;
  keywords: number;
};

type RowOverride = {
  type?: string;
  budget?: string;
  location?: string;
  exclusion?: string;
  devicesMode?: string;
  deviceComputers?: string;
  deviceMobile?: string;
  deviceTablet?: string;
};

type DomainRow = {
  id: string;
  domain: string;
  status: RowStatus;
  site?: SiteData;
  generated?: Generated;
  error?: string;
  filename?: string;
  fileSize?: number;
  warnings?: string[];
  selected: boolean;
  override: RowOverride;
  counts?: RowCounts;
  refLink?: string;
  finalUrl?: string;
};

const CAMPAIGN_TYPES = [
  { value: 'physical', label: 'PHYSICAL PRODUCT' },
  { value: 'saas', label: 'AI SAAS DIGITAL PRODUCT' },
  { value: 'tool', label: 'TOOL' },
  { value: 'hosting', label: 'HOSTING' },
  { value: 'supplements', label: 'SUPPLEMENTS' },
] as const;

const CURRENCY_OPTIONS = [
  { code: 'UAH', name: 'Hryvnia', budget: '1686' },
  { code: 'USD', name: 'US Dollar', budget: '39' },
  { code: 'EUR', name: 'Euro', budget: '36' },
  { code: 'GBP', name: 'Pound Sterling', budget: '31' },
  { code: 'AUD', name: 'Australian Dollar', budget: '60' },
  { code: 'CAD', name: 'Canadian Dollar', budget: '53' },
  { code: 'NZD', name: 'NZ Dollar', budget: '65' },
  { code: 'CHF', name: 'Swiss Franc', budget: '35' },
  { code: 'SEK', name: 'Swedish Krona', budget: '420' },
  { code: 'NOK', name: 'Norwegian Krone', budget: '430' },
  { code: 'DKK', name: 'Danish Krone', budget: '270' },
  { code: 'PLN', name: 'Polish Zloty', budget: '160' },
  { code: 'CZK', name: 'Czech Koruna', budget: '900' },
  { code: 'JPY', name: 'Japanese Yen', budget: '5900' },
  { code: 'KRW', name: 'Korean Won', budget: '52000' },
  { code: 'CNY', name: 'Chinese Yuan', budget: '280' },
  { code: 'HKD', name: 'Hong Kong Dollar', budget: '305' },
  { code: 'SGD', name: 'Singapore Dollar', budget: '53' },
  { code: 'THB', name: 'Thai Baht', budget: '1400' },
  { code: 'PHP', name: 'Philippine Peso', budget: '2200' },
  { code: 'IDR', name: 'Indonesian Rupiah', budget: '630000' },
  { code: 'MYR', name: 'Malaysian Ringgit', budget: '185' },
  { code: 'INR', name: 'Indian Rupee', budget: '3300' },
  { code: 'BRL', name: 'Brazilian Real', budget: '210' },
  { code: 'MXN', name: 'Mexican Peso', budget: '780' },
  { code: 'ZAR', name: 'South African Rand', budget: '720' },
  { code: 'TRY', name: 'Turkish Lira', budget: '1550' },
  { code: 'AED', name: 'UAE Dirham', budget: '143' },
  { code: 'VND', name: 'Vietnamese Dong', budget: '990000' },
];

const MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gpt-4o-mini',
  'gpt-4.1-mini',
  'gpt-4.1-nano',
];

const DEVICES_MODES = [
  { value: 'default', label: 'Mặc định (theo template)' },
  { value: 'omit', label: 'Bỏ cột Devices' },
  { value: 'tabletOff', label: 'Tắt Tablet' },
  { value: 'mobileOnly', label: 'Chỉ Mobile' },
  { value: 'desktopOnly', label: 'Chỉ Desktop' },
  { value: 'custom', label: 'Tuỳ chỉnh (PC/Mobile/Tablet)' },
];

const DEFAULT_SAMPLES: Record<'physical' | 'saas', string> = {
  physical: 'Buy XXXX Online Now\nOfficial XXXX Store\nXXXX — Free Shipping\nShop XXXX Today\nXXXX Best Deals',
  saas: 'Try XXXX Free\nXXXX — AI Powered\nStart with XXXX\nXXXX Pro Plan\nJoin XXXX Today',
};

const LS_CONFIG = 'lkcrm-bulk-config';
const LS_SAMPLES = 'lkcrm-bulk-samples';

function saveConfig(cfg: Record<string, unknown>) {
  try { localStorage.setItem(LS_CONFIG, JSON.stringify(cfg)); } catch {}
}

function loadConfig<T = Record<string, unknown>>(): T | null {
  try { const s = localStorage.getItem(LS_CONFIG); return s ? JSON.parse(s) as T : null; } catch { return null; }
}

function loadSamples(): Record<'physical' | 'saas', string> {
  try {
    const s = localStorage.getItem(LS_SAMPLES);
    if (!s) return DEFAULT_SAMPLES;
    const parsed = JSON.parse(s);
    return { physical: parsed.physical || DEFAULT_SAMPLES.physical, saas: parsed.saas || DEFAULT_SAMPLES.saas };
  } catch { return DEFAULT_SAMPLES; }
}

function saveSamples(s: Record<'physical' | 'saas', string>) {
  try { localStorage.setItem(LS_SAMPLES, JSON.stringify(s)); } catch {}
}

function buildDevicesString(
  mode: string, pc: string, mobile: string, tablet: string,
): string | undefined {
  if (mode === 'omit') return '';
  if (mode === 'tabletOff') return 'Computers:0%; Mobile devices with full browsers:0%; Tablets with full browsers:-100%';
  if (mode === 'mobileOnly') return 'Computers:-100%; Mobile devices with full browsers:0%; Tablets with full browsers:-100%';
  if (mode === 'desktopOnly') return 'Computers:0%; Mobile devices with full browsers:-100%; Tablets with full browsers:-100%';
  if (mode === 'custom') {
    const parts: string[] = [];
    if (pc.trim()) parts.push(`Computers:${pc.trim()}%`);
    if (mobile.trim()) parts.push(`Mobile devices with full browsers:${mobile.trim()}%`);
    if (tablet.trim()) parts.push(`Tablets with full browsers:${tablet.trim()}%`);
    return parts.length ? parts.join('; ') : undefined;
  }
  return undefined;
}

export default function BulkGenerator() {
  const [prefix, setPrefix] = useState('R1');
  const [suffix, setSuffix] = useState('');
  const [currency, setCurrency] = useState('UAH');
  const [format, setFormat] = useState<'full' | 'compact'>('full');
  const [includeHeadlinePositions, setIncludeHeadlinePositions] = useState(false);
  const [devicesMode, setDevicesMode] = useState('default');
  const [deviceComputers, setDeviceComputers] = useState('');
  const [deviceMobile, setDeviceMobile] = useState('');
  const [deviceTablet, setDeviceTablet] = useState('');
  const [defaultType, setDefaultType] = useState<typeof CAMPAIGN_TYPES[number]['value']>('physical');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [includeSamples, setIncludeSamples] = useState(true);
  const [pending, setPending] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [bidStrategy, setBidStrategy] = useState<'maximize' | 'manual'>('maximize');
  const [maxCpc, setMaxCpc] = useState('');
  const [budget, setBudget] = useState('');
  const [negatives, setNegatives] = useState(true);
  const [location, setLocation] = useState('');
  const [exclusion, setExclusion] = useState('');
  const [locationBid, setLocationBid] = useState('');
  const [autoDownload, setAutoDownload] = useState(true);

  const [rows, setRows] = useState<DomainRow[]>([]);
  const [domainsInput, setDomainsInput] = useState('');

  const [parsing, setParsing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [parseProgress, setParseProgress] = useState({ done: 0, total: 0 });
  const [genProgress, setGenProgress] = useState({ done: 0, total: 0 });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState<string>('bulkCampaign.zip');

  const [editingRow, setEditingRow] = useState<DomainRow | null>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [samplesTab, setSamplesTab] = useState<'physical' | 'saas'>('physical');
  const [samples, setSamples] = useState(DEFAULT_SAMPLES);

  const abortRef = useRef<AbortController | null>(null);
  const autoDownloadRef = useRef<HTMLAnchorElement | null>(null);
  const paramConsumedRef = useRef(false);

  const searchParams = useSearchParams();

  // V5 · Nt-4 · Cross-link ?domains= handling. 4 caller (AdsScanner/AffiliatePrograms/SpyHub/
  // TrafficAnalysis) gửi ?domains=<newline-joined> khi user click Bulk Campaign — trước Nt-4
  // BulkGenerator không đọc, gãy handoff. Auto-add rows on mount, không cần user paste lại.
  useEffect(() => {
    if (paramConsumedRef.current) return;
    const raw = searchParams?.get('domains');
    if (!raw) return;
    paramConsumedRef.current = true;
    const lines = raw.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    setRows((prev) => {
      const existing = new Set(prev.map((r) => r.domain));
      const newRows = lines
        .filter((d) => !existing.has(d))
        .map<DomainRow>((d) => ({
          id: Math.random().toString(36).slice(2, 10),
          domain: d,
          status: 'idle',
          selected: true,
          override: {},
        }));
      return [...prev, ...newRows];
    });
  }, [searchParams]);

  useEffect(() => {
    const cfg = loadConfig<Record<string, unknown>>();
    if (cfg) {
      if (typeof cfg.prefix === 'string') setPrefix(cfg.prefix);
      if (typeof cfg.suffix === 'string') setSuffix(cfg.suffix);
      if (typeof cfg.currency === 'string') setCurrency(cfg.currency);
      if (cfg.format === 'compact' || cfg.format === 'full') setFormat(cfg.format);
      if (typeof cfg.includeHeadlinePositions === 'boolean') setIncludeHeadlinePositions(cfg.includeHeadlinePositions);
      if (typeof cfg.devicesMode === 'string') setDevicesMode(cfg.devicesMode);
      if (typeof cfg.deviceComputers === 'string') setDeviceComputers(cfg.deviceComputers);
      if (typeof cfg.deviceMobile === 'string') setDeviceMobile(cfg.deviceMobile);
      if (typeof cfg.deviceTablet === 'string') setDeviceTablet(cfg.deviceTablet);
      if (typeof cfg.defaultType === 'string' && CAMPAIGN_TYPES.some((t) => t.value === cfg.defaultType)) {
        setDefaultType(cfg.defaultType as typeof CAMPAIGN_TYPES[number]['value']);
      }
      if (typeof cfg.model === 'string') setModel(cfg.model);
      if (typeof cfg.includeSamples === 'boolean') setIncludeSamples(cfg.includeSamples);
      if (typeof cfg.pending === 'boolean') setPending(cfg.pending);
      if (typeof cfg.startDate === 'string') setStartDate(cfg.startDate);
      if (cfg.bidStrategy === 'manual' || cfg.bidStrategy === 'maximize') setBidStrategy(cfg.bidStrategy);
      if (typeof cfg.maxCpc === 'string') setMaxCpc(cfg.maxCpc);
      if (typeof cfg.budget === 'string') setBudget(cfg.budget);
      if (typeof cfg.negatives === 'boolean') setNegatives(cfg.negatives);
      if (typeof cfg.location === 'string') setLocation(cfg.location);
      if (typeof cfg.exclusion === 'string') setExclusion(cfg.exclusion);
      if (typeof cfg.locationBid === 'string') setLocationBid(cfg.locationBid);
      if (typeof cfg.autoDownload === 'boolean') setAutoDownload(cfg.autoDownload);
    }
    setSamples(loadSamples());
  }, []);

  useEffect(() => {
    saveConfig({
      prefix, suffix, currency, format, includeHeadlinePositions, devicesMode,
      deviceComputers, deviceMobile, deviceTablet, defaultType, model, includeSamples,
      pending, startDate, bidStrategy, maxCpc, budget, negatives, location, exclusion,
      locationBid, autoDownload,
    });
  }, [prefix, suffix, currency, format, includeHeadlinePositions, devicesMode,
      deviceComputers, deviceMobile, deviceTablet, defaultType, model, includeSamples,
      pending, startDate, bidStrategy, maxCpc, budget, negatives, location, exclusion,
      locationBid, autoDownload]);

  useEffect(() => {
    if (downloadUrl && autoDownload && autoDownloadRef.current) {
      autoDownloadRef.current.click();
    }
  }, [downloadUrl, autoDownload]);

  const addLog = makeAddLog(setLogs, 200);

  const selectedCount = rows.filter((r) => r.selected).length;
  const errorCount = rows.filter((r) => r.status === 'error').length;
  const doneCount = rows.filter((r) => r.status === 'done').length;

  function addDomains() {
    const lines = domainsInput.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    setRows((prev) => {
      const existing = new Set(prev.map((r) => r.domain));
      const newRows = lines
        .filter((d) => !existing.has(d))
        .map<DomainRow>((d) => ({
          id: Math.random().toString(36).slice(2, 10),
          domain: d,
          status: 'idle',
          selected: true,
          override: {},
        }));
      return [...prev, ...newRows];
    });
    setDomainsInput('');
  }

  function removeSelected() {
    if (!selectedCount) return;
    if (!confirm(`Xóa ${selectedCount} domain đã chọn?`)) return;
    setRows((p) => p.filter((r) => !r.selected));
  }

  function toggleAll(v: boolean) {
    setRows((p) => p.map((r) => ({ ...r, selected: v })));
  }

  function toggleOne(id: string) {
    setRows((p) => p.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)));
  }

  async function parseSelected() {
    const targets = rows.filter((r) => r.selected);
    if (!targets.length) { addLog('run', 'Chưa chọn domain nào để parse.'); return; }
    setParsing(true);
    setParseProgress({ done: 0, total: targets.length });
    abortRef.current = new AbortController();
    addLog('run', `Parse ${targets.length} domain...`);
    for (let i = 0; i < targets.length; i++) {
      if (abortRef.current.signal.aborted) { addLog('stop', 'Đã dừng parse.'); break; }
      const t = targets[i];
      setRows((p) => p.map((r) => (r.id === t.id ? { ...r, status: 'parsing' as RowStatus } : r)));
      try {
        const res = await fetch('/api/bulk-campaign/parse-site', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ domain: t.domain }),
          signal: abortRef.current.signal,
        });
        const data = await res.json();
        if (data.ok) {
          setRows((p) => p.map((r) => (r.id === t.id ? {
            ...r,
            status: 'parsed' as RowStatus,
            site: data.site,
            refLink: data.site?.refLink,
            finalUrl: data.site?.finalUrl || data.site?.url,
          } : r)));
          addLog('ok', `${t.domain} — brand=${data.site?.brand || '?'}, sitelinks=${data.site?.sitelinks?.length ?? 0}`);
        } else {
          setRows((p) => p.map((r) => (r.id === t.id ? { ...r, status: 'error' as RowStatus, error: data.error } : r)));
          addLog('err', `${t.domain}: ${data.error}`);
        }
      } catch (err) {
        const msg = (err as Error).message;
        if (msg !== 'The operation was aborted.') {
          setRows((p) => p.map((r) => (r.id === t.id ? { ...r, status: 'error' as RowStatus, error: msg } : r)));
        }
      }
      setParseProgress({ done: i + 1, total: targets.length });
    }
    setParsing(false);
  }

  async function generateSelected(overrideIds?: string[]) {
    const targets = overrideIds
      ? rows.filter((r) => overrideIds.includes(r.id))
      : rows.filter((r) => r.selected);
    if (!targets.length) { addLog('run', 'Chưa chọn domain nào để generate.'); return; }
    setGenerating(true);
    setGenProgress({ done: 0, total: targets.length });
    setDownloadUrl(null);
    abortRef.current = new AbortController();
    setRows((p) => p.map((r) => (targets.some((t) => t.id === r.id) ? { ...r, status: 'generating' as RowStatus, error: undefined } : r)));
    addLog('run', `Generate ${targets.length} domain qua ${model}...`);

    // Build per-domain override map từ row.override
    const perDomainOverride: Record<string, RowOverride & { devices?: string }> = {};
    for (const t of targets) {
      const o = t.override;
      if (!o || (!o.type && !o.budget && !o.location && !o.exclusion && !o.devicesMode)) continue;
      const rowDevicesStr = o.devicesMode
        ? buildDevicesString(o.devicesMode, o.deviceComputers || '', o.deviceMobile || '', o.deviceTablet || '')
        : undefined;
      perDomainOverride[t.domain] = {
        ...(o.type ? { type: o.type } : {}),
        ...(o.budget ? { budget: o.budget } : {}),
        ...(o.location ? { location: o.location } : {}),
        ...(o.exclusion ? { exclusion: o.exclusion } : {}),
        ...(rowDevicesStr !== undefined ? { devices: rowDevicesStr } : {}),
      };
    }

    try {
      const res = await fetch('/api/bulk-campaign/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domains: targets.map((t) => t.domain),
          type: defaultType,
          model,
          format,
          pending,
          startDate: pending && startDate ? startDate : undefined,
          manualCpc: bidStrategy === 'manual',
          maxCpcValue: bidStrategy === 'manual' && maxCpc ? maxCpc : undefined,
          bidStrategy,
          currency,
          budget: budget || undefined,
          location: location || undefined,
          exclusion: exclusion || undefined,
          locationBid: locationBid || undefined,
          devices: buildDevicesString(devicesMode, deviceComputers, deviceMobile, deviceTablet),
          negatives,
          includeHeadlinePositions,
          includeSamples,
          samples: includeSamples ? samples : undefined,
          filenamePrefix: prefix,
          filenameSuffix: suffix,
          perDomainOverride,
        }),
        signal: abortRef.current.signal,
      });
      if (res.status === 409) {
        let body: { offerName?: string; reason?: string; blockedDomains?: string[] } = {};
        try { body = await res.json(); } catch { /* body malformed — fall back to whole batch */ }
        const offerName = body.offerName ?? 'unknown offer';
        const reason = body.reason ?? 'blacklisted';
        const blockedList = Array.isArray(body.blockedDomains) && body.blockedDomains.length
          ? body.blockedDomains
          : targets.map((t) => t.domain);
        const blockedSet = new Set(blockedList.map((d) => d.toLowerCase()));
        setRows((p) => p.map((row) => (
          blockedSet.has(row.domain.toLowerCase())
            ? { ...row, status: 'error' as RowStatus, error: `Domain belongs to blacklisted offer: ${offerName} · reason: ${reason}` }
            : row
        )));
        addLog('err', `409 · ${blockedList.length} domain blocked by blacklisted offer "${offerName}"`);
        setGenerating(false);
        return;
      }
      if (!res.ok || !res.body) { addLog('err', `HTTP ${res.status}`); setGenerating(false); return; }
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
          try { handleSseEvent(JSON.parse(part.slice(5).trim())); } catch { /* skip */ }
        }
      }
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== 'The operation was aborted.') addLog('err', `Error: ${msg}`);
    } finally {
      setGenerating(false);
    }
  }

  function handleSseEvent(ev: { type: string; [k: string]: unknown }) {
    if (ev.type === 'status') addLog('run', String(ev.message || ''));
    else if (ev.type === 'progress') setGenProgress({ done: Number(ev.done) || 0, total: Number(ev.total) || 0 });
    else if (ev.type === 'generated') {
      const domain = String(ev.domain || '');
      const evCounts = ev.counts as RowCounts | undefined;
      setRows((p) => p.map((r) => (r.domain === domain ? {
        ...r,
        status: 'done',
        filename: String(ev.filename || ''),
        fileSize: Number(ev.size) || 0,
        warnings: Array.isArray(ev.warnings) ? ev.warnings as string[] : [],
        counts: evCounts,
        refLink: typeof ev.refLink === 'string' ? ev.refLink : r.refLink,
        finalUrl: typeof ev.finalUrl === 'string' ? ev.finalUrl : r.finalUrl,
      } : r)));
      addLog('ok', `${ev.filename} (${(Number(ev.size) / 1024).toFixed(1)} KB) — ${evCounts?.headlines || 0}H · ${evCounts?.descriptions || 0}D · ${evCounts?.callouts || 0}C · ${evCounts?.keywords || 0}K`);
    } else if (ev.type === 'failed') {
      const domain = String(ev.domain || '');
      setRows((p) => p.map((r) => (r.domain === domain ? { ...r, status: 'error', error: String(ev.error || '') } : r)));
      addLog('err', `${ev.domain}: ${ev.error}`);
    } else if (ev.type === 'done') {
      addLog('ok', `Done. Zipped: ${ev.zipped}${ev.zipError ? ` (${ev.zipError})` : ''}`);
      if (ev.zipped && typeof ev.zipBase64 === 'string' && typeof ev.zipName === 'string') {
        const bin = atob(ev.zipBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
        setDownloadUrl(url);
        setDownloadName(ev.zipName);
      }
    } else if (ev.type === 'error') addLog('err', `ERROR: ${ev.message}`);
  }

  function cancel() {
    abortRef.current?.abort();
    setParsing(false);
    setGenerating(false);
    addLog('stop', 'Đã dừng.');
  }

  function regenerateErrors() {
    const errorIds = rows.filter((r) => r.status === 'error').map((r) => r.id);
    if (!errorIds.length) { addLog('run', 'Không có domain lỗi để retry.'); return; }
    void generateSelected(errorIds);
  }

  function applyCurrencyBudget() {
    const info = CURRENCY_OPTIONS.find((c) => c.code === currency);
    if (info && !budget) setBudget(info.budget);
  }

  async function parseRow(rowId: string) {
    const t = rows.find((r) => r.id === rowId);
    if (!t) return;
    setRows((p) => p.map((r) => (r.id === rowId ? { ...r, status: 'parsing' as RowStatus, error: undefined } : r)));
    try {
      const res = await fetch('/api/bulk-campaign/parse-site', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: t.domain }),
      });
      const data = await res.json();
      if (data.ok) {
        setRows((p) => p.map((r) => (r.id === rowId ? {
          ...r,
          status: 'parsed' as RowStatus,
          site: data.site,
          refLink: data.site?.refLink,
          finalUrl: data.site?.finalUrl || data.site?.url,
        } : r)));
        addLog('ok', `Parse ${t.domain}: brand=${data.site?.brand || '?'}`);
      } else {
        setRows((p) => p.map((r) => (r.id === rowId ? { ...r, status: 'error' as RowStatus, error: data.error } : r)));
      }
    } catch (err) {
      setRows((p) => p.map((r) => (r.id === rowId ? { ...r, status: 'error' as RowStatus, error: (err as Error).message } : r)));
    }
  }

  async function generateRow(rowId: string) {
    await generateSelected([rowId]);
  }

  function deleteRow(rowId: string) {
    if (!confirm('Xóa domain này khỏi danh sách?')) return;
    setRows((p) => p.filter((r) => r.id !== rowId));
  }

  function updateRowOverride(rowId: string, patch: Partial<RowOverride>) {
    setRows((p) => p.map((r) => (r.id === rowId ? { ...r, override: { ...r.override, ...patch } } : r)));
  }

  function updateRowType(rowId: string, newType: string) {
    updateRowOverride(rowId, { type: newType });
  }

  const suggestedBudget = CURRENCY_OPTIONS.find((c) => c.code === currency)?.budget || '';

  return (
    <div style={pageWrap}>
      <div style={topRow}>
        <h1 className="text-2xl font-strong inline-flex items-center gap-2" style={{ margin: 'var(--sp-0)' }}><Icon name="layers" size={22} /> Bulk Campaign Generator</h1>
        <span className="muted text-sm">Sinh chiến dịch hàng loạt bằng template và AI.</span>
      </div>

      <div style={panel}>
        <div style={sectionTitle}>Cấu hình chung</div>
        <div style={configGrid}>
          <Field label="Prefix (link ref số mấy)">
            <input value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="R1" style={inp} />
          </Field>
          <Field label="Hậu tố tên file">
            <input value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="VD: CK Team" style={inp} />
          </Field>
          <Field label="Tiền tệ (tên file + budget)">
            <select value={currency} onChange={(e) => { setCurrency(e.target.value); }} style={inp}>
              {CURRENCY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name} ({c.budget})</option>)}
            </select>
          </Field>
          <Field label="Format file">
            <select value={format} onChange={(e) => setFormat(e.target.value as 'full' | 'compact')} style={inp}>
              <option value="full">Full (15 HL · 4 desc · 5 sitelink · 20 callout)</option>
              <option value="compact">Compact (9 HL · 2 desc · 2 sitelink · 2 callout)</option>
            </select>
          </Field>
          <Field label="Loại mặc định">
            <select value={defaultType} onChange={(e) => setDefaultType(e.target.value as typeof CAMPAIGN_TYPES[number]['value'])} style={inp}>
              {CAMPAIGN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
          <Field label="AI model">
            <select value={model} onChange={(e) => setModel(e.target.value)} style={inp}>
              {MODELS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Xử lý Devices">
            <select value={devicesMode} onChange={(e) => setDevicesMode(e.target.value)} style={inp}>
              {DEVICES_MODES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </Field>
          <Field label="Bid strategy">
            <select value={bidStrategy} onChange={(e) => setBidStrategy(e.target.value as 'maximize' | 'manual')} style={inp}>
              <option value="maximize">Maximize clicks</option>
              <option value="manual">Manual CPC (thêm cột Default max. CPC)</option>
            </select>
          </Field>
          <Field label="Default max. CPC (khi Manual CPC)">
            <input value={maxCpc} onChange={(e) => setMaxCpc(e.target.value)} placeholder="VD: 0.68" disabled={bidStrategy !== 'manual'} style={inp} />
          </Field>
          <Field label={`Budget (trống → ${currency} ${suggestedBudget})`}>
            <div style={{ display: 'flex', gap: 'var(--sp-2b)' }}>
              <input value={budget} onChange={(e) => setBudget(e.target.value)} placeholder={suggestedBudget} style={{ ...inp, flex: 1 }} />
              <button type="button" onClick={applyCurrencyBudget} style={btnSm} title="Lấy budget mặc định theo currency"><Icon name="refresh" size={14} /></button>
            </div>
          </Field>
        </div>

        {devicesMode === 'custom' && (
          <div style={{ marginTop: 'var(--sp-4)' }}>
            <div style={muted}>Device bid % (PC / Mobile / Tablet — có thể để trống)</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--sp-3)', marginTop: 'var(--sp-2b)' }}>
              <input value={deviceComputers} onChange={(e) => setDeviceComputers(e.target.value)} placeholder="PC (vd +10)" style={inp} />
              <input value={deviceMobile} onChange={(e) => setDeviceMobile(e.target.value)} placeholder="Mobile" style={inp} />
              <input value={deviceTablet} onChange={(e) => setDeviceTablet(e.target.value)} placeholder="Tablet" style={inp} />
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-4)', marginTop: 'var(--sp-4)' }}>
          <Field label="Location (trống = default theo loại)">
            <textarea value={location} onChange={(e) => setLocation(e.target.value)} rows={2} placeholder="Germany; Italy; ..." style={{ ...inp, fontFamily: 'inherit' }} />
          </Field>
          <Field label="Exclusion (trống = default theo loại)">
            <textarea value={exclusion} onChange={(e) => setExclusion(e.target.value)} rows={2} placeholder="India; Vietnam; ..." style={{ ...inp, fontFamily: 'inherit' }} />
          </Field>
          <Field label="Location bid +% (mọi quốc gia)">
            <input value={locationBid} onChange={(e) => setLocationBid(e.target.value)} placeholder="VD: 23 → +23%" style={inp} />
          </Field>
          <Field label="PENDING (Campaign start date)">
            <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
              <label style={checkLabel}><input type="checkbox" className="lp-checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} /> PENDING</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={!pending} style={{ ...inp, flex: 1 }} />
            </div>
          </Field>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-5)', marginTop: 'var(--sp-4)' }}>
          <label style={checkLabel}><input type="checkbox" className="lp-checkbox" checked={includeHeadlinePositions} onChange={(e) => setIncludeHeadlinePositions(e.target.checked)} /> Thêm 3 cột Headline Position 1/2/3</label>
          <label style={checkLabel}><input type="checkbox" className="lp-checkbox" checked={includeSamples} onChange={(e) => setIncludeSamples(e.target.checked)} /> Kèm 3–5 headlines mẫu</label>
          <button type="button" onClick={() => setSamplesOpen(true)} style={{ ...btnSm, ...btnLink, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="edit" size={12} /> Sửa mẫu (Physical/SaaS)</button>
          <label style={checkLabel}><input type="checkbox" className="lp-checkbox" checked={negatives} onChange={(e) => setNegatives(e.target.checked)} /> Kèm Negative keywords</label>
          <label style={checkLabel}><input type="checkbox" className="lp-checkbox" checked={autoDownload} onChange={(e) => setAutoDownload(e.target.checked)} /> Tự tải zip khi xong</label>
        </div>
      </div>

      <div style={panel}>
        <div style={sectionTitle}>Nhập domain</div>
        <textarea
          value={domainsInput}
          onChange={(e) => setDomainsInput(e.target.value)}
          rows={3}
          placeholder="everbee.com&#10;heygen.com&#10;jasper.ai?ref=xxx"
          style={{ ...inp, fontFamily: 'monospace', fontSize: 13 }}
        />
        <div style={{ marginTop: 'var(--sp-3)' }}>
          <button type="button" onClick={addDomains} disabled={!domainsInput.trim()} style={btnPrimary}>+ Thêm domain</button>
        </div>
      </div>

      <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
        <span style={{ ...muted, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)' }}>
          {selectedCount} / {rows.length} domain đã chọn ·
          <Icon name="check_circle" size={14} /> {doneCount} ·
          <Icon name="cancel" size={14} /> {errorCount}
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={parseSelected} disabled={parsing || generating || !selectedCount} style={btnInline(btn)}><Icon name="search" size={14} /> Parse site</button>
        <button type="button" onClick={() => generateSelected()} disabled={parsing || generating || !selectedCount} style={btnInline(btnPrimary)}><Icon name="auto_awesome" size={14} /> Tạo content AI</button>
        {(parsing || generating) && <button type="button" onClick={cancel} style={btnInline(btnDanger)}><Icon name="stop" size={14} /> Dừng</button>}
        <button type="button" onClick={regenerateErrors} disabled={parsing || generating || !errorCount} style={btnInline(btn)}><Icon name="refresh" size={14} /> Tạo lại lỗi ({errorCount})</button>
        <button type="button" onClick={removeSelected} disabled={!selectedCount} style={btnDanger}>Xóa đã chọn</button>
        {downloadUrl && (
          <a ref={autoDownloadRef} href={downloadUrl} download={downloadName} style={{ ...btnPrimary, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="inventory_2" size={14} /> Tải zip ({downloadName})</a>
        )}
      </div>

      {parsing && <ProgressBar label="Đang parse site..." done={parseProgress.done} total={parseProgress.total} color="var(--badge-warn-bg)" />}
      {generating && <ProgressBar label="Đang tạo content AI..." done={genProgress.done} total={genProgress.total} color="var(--action-primary-bg)" iconName="auto_awesome" />}

      <div style={panel}>
        <div style={sectionTitle}>Danh sách domain ({rows.length})</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 1200 }}>
            <thead>
              <tr style={{ background: 'var(--surface-page)' }}>
                <th style={th}><input type="checkbox" className="lp-checkbox" checked={rows.length > 0 && selectedCount === rows.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
                <th style={th}>DOMAIN</th>
                <th style={th}>LOẠI</th>
                <th style={th}>LINK REF</th>
                <th style={th}>GIÁ TRỊ</th>
                <th style={th}>SITELINKS</th>
                <th style={th}>CONTENT AI</th>
                <th style={th}>TRẠNG THÁI</th>
                <th style={{ ...th, textAlign: 'right' }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={9} style={{ padding: 'var(--sp-6)', textAlign: 'center', color: 'var(--text-secondary)' }}>Chưa có domain nào. Nhập ở ô trên và bấm &quot;+ Thêm domain&quot;.</td></tr>
              )}
              {rows.map((r) => (
                <DomainRowLine
                  key={r.id}
                  row={r}
                  format={format}
                  globalPrefix={prefix}
                  onToggle={() => toggleOne(r.id)}
                  onTypeChange={(v) => updateRowType(r.id, v)}
                  onParse={() => parseRow(r.id)}
                  onGenerate={() => generateRow(r.id)}
                  onRegen={() => generateRow(r.id)}
                  onDelete={() => deleteRow(r.id)}
                  onEdit={() => setEditingRow(r)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={panel}>
        <div style={sectionTitle}>Log</div>
        <LogConsole logs={logs} height={260} />
      </div>

      {editingRow && (
        <EditModal
          row={editingRow}
          onClose={() => setEditingRow(null)}
          onSaveOverride={(patch) => updateRowOverride(editingRow.id, patch)}
        />
      )}
      {samplesOpen && (
        <SamplesModal
          tab={samplesTab}
          setTab={setSamplesTab}
          samples={samples}
          onSave={(next) => { setSamples(next); saveSamples(next); setSamplesOpen(false); }}
          onClose={() => setSamplesOpen(false)}
        />
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>
      {children}
    </label>
  );
}

function ProgressBar({ label, done, total, color, iconName }: { label: string; done: number; total: number; color: string; iconName?: 'auto_awesome' | 'search' }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div style={panel}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 'var(--sp-2b)' }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)' }}>{iconName && <Icon name={iconName} size={14} />}{label}</strong>
        <span style={muted}>{done}/{total} · {pct}%</span>
      </div>
      <div style={{ height: 8, background: 'var(--surface-raised)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, transition: 'width 0.2s' }} />
      </div>
    </div>
  );
}

type StatusIcon = 'search' | 'article' | 'auto_awesome' | 'check_circle' | 'cancel' | null;
function StatusBadge({ status, error }: { status: RowStatus; error?: string }) {
  const map: Record<RowStatus, { label: string; bg: string; fg: string; icon: StatusIcon }> = {
    idle:       { label: 'Chờ',        bg: 'var(--surface-raised)',   fg: 'var(--text-primary)',      icon: null },
    parsing:    { label: 'Parsing',    bg: 'var(--status-warn-bg)',   fg: 'var(--status-warn-fg)',    icon: 'search' },
    parsed:     { label: 'Parsed',     bg: 'var(--status-good-bg)',   fg: 'var(--status-good-fg)',    icon: 'article' },
    generating: { label: 'Generating', bg: 'var(--action-quiet-bg)',  fg: 'var(--action-quiet-fg)',   icon: 'auto_awesome' },
    done:       { label: 'Done',       bg: 'var(--status-good-bg)',   fg: 'var(--status-good-fg)',    icon: 'check_circle' },
    error:      { label: 'Error',      bg: 'var(--status-bad-bg)',    fg: 'var(--status-bad-fg)',     icon: 'cancel' },
  };
  const s = map[status];
  return (
    <span title={error} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-1) var(--sp-3)', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>
      {s.icon && <Icon name={s.icon} size={12} />} {s.label}
    </span>
  );
}

const TYPE_SHORT_LABEL: Record<string, string> = {
  physical: 'Phys',
  saas: 'SaaS',
  tool: 'Tool',
  hosting: 'Host',
  supplements: 'Sup',
};

function buildRefUrl(domain: string, refLink: string | undefined, prefix: string): { full: string; short: string } {
  const clean = domain.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (refLink) {
    try {
      const u = new URL(refLink.startsWith('http') ? refLink : `https://${clean}${refLink.startsWith('?') ? '' : '/'}${refLink.replace(/^\//, '')}`);
      return { full: u.toString(), short: u.search || refLink };
    } catch {
      return { full: refLink, short: refLink };
    }
  }
  const short = `?ref=${prefix.toLowerCase()}`;
  return { full: `https://${clean}/${short}`, short };
}

function DomainRowLine({
  row, format, globalPrefix,
  onToggle, onTypeChange, onParse, onGenerate, onRegen, onDelete, onEdit,
}: {
  row: DomainRow;
  format: 'full' | 'compact';
  globalPrefix: string;
  onToggle: () => void;
  onTypeChange: (v: string) => void;
  onParse: () => void;
  onGenerate: () => void;
  onRegen: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const ref = buildRefUrl(row.domain, row.refLink, globalPrefix);
  const sitelinksCount = row.site?.sitelinks?.length ?? null;
  const sitelinksMax = format === 'full' ? 5 : 2;
  const counts = row.counts;
  const warningCount = row.warnings?.length ?? 0;
  const hasOverride = {
    budget: !!row.override.budget,
    location: !!row.override.location,
    exclusion: !!row.override.exclusion,
    devices: !!(row.override.devicesMode && row.override.devicesMode !== 'default'),
  };
  return (
    <tr style={{ borderBottom: '1px solid var(--border-decorative)', background: row.status === 'error' ? 'var(--status-bad-bg)' : 'transparent' }}>
      <td style={td}><input type="checkbox" className="lp-checkbox" checked={row.selected} onChange={onToggle} /></td>
      <td style={{ ...td, fontWeight: 600 }}>
        <div>{row.domain}</div>
        {row.site?.brand && <div style={{ fontSize: 11, color: 'var(--status-good-fg)', fontWeight: 500 }}>{row.site.brand}</div>}
      </td>
      <td style={td}>
        <select value={row.override.type || ''} onChange={(e) => onTypeChange(e.target.value)} style={{ padding: 'var(--sp-2) var(--sp-2b)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 12, background: 'var(--surface-panel)' }}>
          <option value="">— default —</option>
          {Object.entries(TYPE_SHORT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </td>
      <td style={td}>
        <div style={{ fontSize: 11, color: 'var(--text-primary)', fontFamily: 'monospace', maxWidth: 240, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ref.full}>
          {ref.full}
        </div>
        <div style={{ marginTop: 'var(--sp-1)', display: 'inline-block', padding: 'var(--sp-1) var(--sp-2b)', background: 'var(--status-good-bg)', color: 'var(--status-good-fg)', fontSize: 10, borderRadius: 'var(--radius-selector)', fontFamily: 'monospace', border: '1px dashed var(--status-good-border)' }} title={ref.short}>
          {ref.short.length > 32 ? ref.short.slice(0, 32) + '…' : ref.short}
        </div>
      </td>
      <td style={td}>
        <div style={{ display: 'flex', gap: 'var(--sp-1)', alignItems: 'center' }}>
          <OverrideBadge letter="B" active={hasOverride.budget} title={`Budget: ${row.override.budget || '(default)'}`} />
          <OverrideBadge letter="L" active={hasOverride.location} title={`Location: ${row.override.location || '(default)'}`} />
          <OverrideBadge letter="E" active={hasOverride.exclusion} title={`Exclusion: ${row.override.exclusion || '(default)'}`} />
          <OverrideBadge letter="D" active={hasOverride.devices} title={`Devices: ${row.override.devicesMode || 'default'}`} />
          <button type="button" onClick={onEdit} style={{ marginLeft: 'var(--sp-2)', background: 'transparent', border: 0, color: 'var(--link-fg)', textDecoration: 'underline', cursor: 'pointer', fontSize: 12, padding: 'var(--sp-0)' }}>sửa</button>
        </div>
      </td>
      <td style={td}>
        {sitelinksCount === null ? (
          <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>—</span>
        ) : (
          <span style={{ color: sitelinksCount >= sitelinksMax ? 'var(--status-good-fg)' : 'var(--status-warn-fg)', fontWeight: 600, fontSize: 12 }}>
            {sitelinksCount}/{sitelinksMax} live
          </span>
        )}
      </td>
      <td style={td}>
        {counts ? (
          <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-primary)' }}>
              <strong>{counts.headlines}</strong>H · <strong>{counts.descriptions}</strong>D · <strong>{counts.callouts}</strong>C · <strong>{counts.keywords}</strong>K
            </span>
            {warningCount > 0 && (
              <span title={row.warnings?.join('\n')} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', padding: 'var(--sp-0) var(--sp-2b)', background: 'var(--status-warn-bg)', color: 'var(--status-warn-fg)', borderRadius: 'var(--radius-selector)', fontSize: 10, fontWeight: 600 }}>
                <Icon name="warning" size={10} /> {warningCount}
              </span>
            )}
          </div>
        ) : (
          <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>—</span>
        )}
      </td>
      <td style={td}><StatusBadge status={row.status} error={row.error} /></td>
      <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
        <button type="button" onClick={onParse} title="Parse site (this row)" style={miniBtn}>Parse</button>
        <button type="button" onClick={onGenerate} title="Tạo AI (this row)" style={miniBtnPrimary}>AI</button>
        <button type="button" onClick={onRegen} disabled={row.status !== 'error'} title="Retry lỗi" style={miniBtnWarn}>!</button>
        <button type="button" onClick={onDelete} title="Xóa" style={miniBtnDanger}><Icon name="close" size={11} /></button>
      </td>
    </tr>
  );
}

function OverrideBadge({ letter, active, title }: { letter: string; active: boolean; title: string }) {
  return (
    <span title={title} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 20, height: 20, borderRadius: 'var(--radius-selector)', fontSize: 11, fontWeight: 600,
      background: active ? 'var(--action-primary-bg)' : 'var(--surface-raised)',
      color: active ? 'var(--action-primary-fg)' : 'var(--text-secondary)',
      border: active ? '1px solid var(--action-primary-bg-hover)' : '1px solid var(--border-decorative)',
    }}>{letter}</span>
  );
}

function EditModal({ row, onClose, onSaveOverride }: { row: DomainRow; onClose: () => void; onSaveOverride?: (patch: Partial<RowOverride>) => void }) {
  const [override, setOverride] = useState<RowOverride>(row.override);
  const dirty = JSON.stringify(override) !== JSON.stringify(row.override);
  function save() {
    onSaveOverride?.(override);
    onClose();
  }
  function reset() {
    setOverride({});
    onSaveOverride?.({ type: undefined, budget: undefined, location: undefined, exclusion: undefined, devicesMode: undefined, deviceComputers: undefined, deviceMobile: undefined, deviceTablet: undefined });
  }
  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-4)' }}>
          <h3 style={{ margin: 'var(--sp-0)' }}>{row.domain}</h3>
          <button type="button" onClick={onClose} style={btnSm}><Icon name="close" size={12} /></button>
        </div>
        {row.site && (
          <>
            <div style={sectionTitle}>Site parsed</div>
            <div style={{ display: 'grid', gap: 'var(--sp-2b)', marginBottom: 'var(--sp-5)' }}>
              <div><strong>Brand:</strong> {row.site.brand || '—'}</div>
              <div><strong>Final URL:</strong> {row.site.finalUrl || '—'}</div>
              <div><strong>Sitelinks ({row.site.sitelinks?.length || 0}):</strong>
                <ul style={{ margin: 'var(--sp-2) var(--sp-0) var(--sp-0) var(--sp-5)', fontSize: 13 }}>
                  {row.site.sitelinks?.map((s, i) => (
                    <li key={i}>{s.text} → {s.url}{s.score ? ` (score ${s.score})` : ''}</li>
                  ))}
                </ul>
              </div>
              <div><strong>Keywords ({row.site.keywords?.length || 0}):</strong>
                <div style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 'var(--sp-2)' }}>{row.site.keywords?.join(', ')}</div>
              </div>
              {row.site.callouts && row.site.callouts.length > 0 && (
                <div><strong>Callouts:</strong> {row.site.callouts.join(' · ')}</div>
              )}
            </div>
          </>
        )}
        {row.generated && (
          <>
            <div style={sectionTitle}>Generated content</div>
            <div style={{ display: 'grid', gap: 'var(--sp-2b)' }}>
              {row.generated.headlines && (
                <div><strong>Headlines:</strong>
                  <ol style={{ margin: 'var(--sp-2) var(--sp-0) var(--sp-0) var(--sp-6)', fontSize: 13 }}>
                    {row.generated.headlines.map((h, i) => <li key={i}>{h}</li>)}
                  </ol>
                </div>
              )}
              {row.generated.descriptions && (
                <div><strong>Descriptions:</strong>
                  <ol style={{ margin: 'var(--sp-2) var(--sp-0) var(--sp-0) var(--sp-6)', fontSize: 13 }}>
                    {row.generated.descriptions.map((d, i) => <li key={i}>{d}</li>)}
                  </ol>
                </div>
              )}
            </div>
          </>
        )}
        {row.error && <div style={{ color: 'var(--status-bad-fg)', marginTop: 'var(--sp-4)' }}>Error: {row.error}</div>}
        {!row.site && !row.generated && !row.error && <div style={muted}>Chưa parse. Bấm Parse ở row để lấy site info.</div>}

        <div style={sectionTitle}>Config override cho row này</div>
        <div style={{ ...muted, marginBottom: 'var(--sp-3)' }}>Trống = dùng config global. Điền vào để override chỉ cho domain này.</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-3)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Loại</span>
            <select value={override.type || ''} onChange={(e) => setOverride({ ...override, type: e.target.value || undefined })} style={inp}>
              <option value="">— default —</option>
              {Object.entries(TYPE_SHORT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Budget</span>
            <input value={override.budget || ''} onChange={(e) => setOverride({ ...override, budget: e.target.value || undefined })} placeholder="Global" style={inp} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)', gridColumn: '1 / span 2' }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Location</span>
            <textarea value={override.location || ''} onChange={(e) => setOverride({ ...override, location: e.target.value || undefined })} rows={2} placeholder="Trống = dùng global" style={{ ...inp, fontFamily: 'inherit' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)', gridColumn: '1 / span 2' }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Exclusion</span>
            <textarea value={override.exclusion || ''} onChange={(e) => setOverride({ ...override, exclusion: e.target.value || undefined })} rows={2} placeholder="Trống = dùng global" style={{ ...inp, fontFamily: 'inherit' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Devices mode</span>
            <select value={override.devicesMode || 'default'} onChange={(e) => setOverride({ ...override, devicesMode: e.target.value === 'default' ? undefined : e.target.value })} style={inp}>
              <option value="default">Global</option>
              <option value="omit">Bỏ Devices</option>
              <option value="tabletOff">Tắt Tablet</option>
              <option value="mobileOnly">Chỉ Mobile</option>
              <option value="desktopOnly">Chỉ Desktop</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          {override.devicesMode === 'custom' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--sp-2b)', gridColumn: '1 / span 2' }}>
              <input value={override.deviceComputers || ''} onChange={(e) => setOverride({ ...override, deviceComputers: e.target.value })} placeholder="PC %" style={inp} />
              <input value={override.deviceMobile || ''} onChange={(e) => setOverride({ ...override, deviceMobile: e.target.value })} placeholder="Mobile %" style={inp} />
              <input value={override.deviceTablet || ''} onChange={(e) => setOverride({ ...override, deviceTablet: e.target.value })} placeholder="Tablet %" style={inp} />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-4)', justifyContent: 'flex-end' }}>
          <button type="button" onClick={reset} style={btn}>Reset overrides</button>
          <button type="button" onClick={save} disabled={!dirty} style={{ ...(dirty ? btnPrimary : { ...btnPrimary, opacity: 0.5, cursor: 'not-allowed' }), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="save" size={14} /> Lưu override</button>
        </div>
      </div>
    </div>
  );
}

function SamplesModal({
  tab, setTab, samples, onSave, onClose,
}: {
  tab: 'physical' | 'saas';
  setTab: (t: 'physical' | 'saas') => void;
  samples: Record<'physical' | 'saas', string>;
  onSave: (next: Record<'physical' | 'saas', string>) => void;
  onClose: () => void;
}) {
  const [local, setLocal] = useState(samples);
  const currentText = local[tab];
  const lines = currentText.split('\n').filter((l) => l.trim());
  const invalid = lines.filter((l) => l.length > 30);

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={{ ...modalBox, maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-4)' }}>
          <h3 style={{ margin: 'var(--sp-0)' }}>Sample headlines</h3>
          <button type="button" onClick={onClose} style={btnSm}><Icon name="close" size={12} /></button>
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-2)', marginBottom: 'var(--sp-4)' }}>
          <button type="button" onClick={() => setTab('physical')} style={{ ...btn, background: tab === 'physical' ? 'var(--action-primary-bg)' : 'var(--surface-raised)', color: tab === 'physical' ? 'var(--action-primary-fg)' : 'var(--text-primary)' }}>PHYSICAL PRODUCT</button>
          <button type="button" onClick={() => setTab('saas')} style={{ ...btn, background: tab === 'saas' ? 'var(--action-primary-bg)' : 'var(--surface-raised)', color: tab === 'saas' ? 'var(--action-primary-fg)' : 'var(--text-primary)' }}>AI SAAS DIGITAL PRODUCT</button>
        </div>
        <div style={{ fontSize: 12, marginBottom: 'var(--sp-2b)', color: 'var(--text-primary)' }}>Mỗi dòng 1 headline · dùng <strong>XXXX</strong> làm chỗ thay brand · mỗi dòng ≤ 30 ký tự</div>
        <textarea
          value={currentText}
          onChange={(e) => setLocal({ ...local, [tab]: e.target.value })}
          rows={14}
          spellCheck={false}
          style={{ ...inp, fontFamily: 'monospace', fontSize: 13 }}
        />
        {invalid.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2b)', background: 'var(--status-bad-bg)', color: 'var(--status-bad-fg)', padding: 'var(--sp-3)', borderRadius: 4, marginTop: 'var(--sp-3)', fontSize: 12 }}>
            <Icon name="warning" size={14} /> {invalid.length} dòng vượt 30 ký tự — sẽ bị cắt khi gen.
          </div>
        )}
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-4)', justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => setLocal(DEFAULT_SAMPLES)} style={btn}>Khôi phục mặc định</button>
          <button type="button" onClick={() => onSave(local)} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}><Icon name="save" size={14} /> Lưu</button>
        </div>
      </div>
    </div>
  );
}

const btnInline = (base: React.CSSProperties): React.CSSProperties => ({ ...base, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' });
const pageWrap: React.CSSProperties = { padding: 'var(--sp-6)', maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 'var(--sp-4)' };
const topRow: React.CSSProperties = { display: 'flex', alignItems: 'baseline', gap: 'var(--sp-4)', flexWrap: 'wrap' };
const panel: React.CSSProperties = { background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 8, padding: 'var(--sp-5)' };
const sectionTitle: React.CSSProperties = { fontSize: 13, fontWeight: 600, marginBottom: 'var(--sp-3)', color: 'var(--action-quiet-fg)', textTransform: 'uppercase', letterSpacing: 'var(--ls-normal)' };
const configGrid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--sp-3)' };
// FIX-R2 §3 apply (2026-08-08) · style constants → Tier 2 role tokens.
// G1: btnPrimary/miniBtnPrimary bg=action-primary-bg, border=action-primary-bg-hover.
// G4: miniBtnWarn border=badge-warn-bg-hover.
const inp: React.CSSProperties = { padding: 'var(--sp-2b) var(--sp-3)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 13, width: '100%' };
const btn: React.CSSProperties = { padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500 };
const btnPrimary: React.CSSProperties = { ...btn, background: 'var(--action-primary-bg)', color: 'var(--action-primary-fg)', border: '1px solid var(--action-primary-bg-hover)' };
const btnDanger: React.CSSProperties = { ...btn, background: 'var(--badge-bad-bg)', color: 'var(--badge-fg)', border: '1px solid var(--badge-bad-bg-hover)' };
const btnSm: React.CSSProperties = { ...btn, padding: 'var(--sp-2) var(--sp-3)', fontSize: 12 };
const btnLink: React.CSSProperties = { background: 'transparent', border: 0, color: 'var(--link-fg)', textDecoration: 'underline', padding: 'var(--sp-2)' };
const muted: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: 12 };
const checkLabel: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2b)', fontSize: 13, cursor: 'pointer' };
const th: React.CSSProperties = { padding: 'var(--sp-3) var(--sp-2b)', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' };
const td: React.CSSProperties = { padding: 'var(--sp-2b)', verticalAlign: 'middle' };
const modalOverlay: React.CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 'var(--z-sticky)', padding: 'var(--sp-5)' };
const modalBox: React.CSSProperties = { background: 'var(--surface-panel)', borderRadius: 8, padding: 'var(--sp-6)', maxWidth: 640, width: '100%', maxHeight: '85vh', overflow: 'auto' };
const miniBtn: React.CSSProperties = { padding: 'var(--sp-1) var(--sp-3)', margin: 'var(--sp-0) var(--sp-1)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 'var(--radius-selector)', cursor: 'pointer', fontSize: 11, fontWeight: 600 };
const miniBtnPrimary: React.CSSProperties = { ...miniBtn, background: 'var(--action-primary-bg)', color: 'var(--action-primary-fg)', border: '1px solid var(--action-primary-bg-hover)' };
const miniBtnWarn: React.CSSProperties = { ...miniBtn, background: 'var(--badge-warn-bg)', color: 'var(--badge-fg)', border: '1px solid var(--badge-warn-bg-hover)' };
const miniBtnDanger: React.CSSProperties = { ...miniBtn, background: 'var(--badge-bad-bg)', color: 'var(--badge-fg)', border: '1px solid var(--badge-bad-bg-hover)' };
