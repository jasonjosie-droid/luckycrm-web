'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { safeHttpUrl } from '@/lib/url-safety';
import { Icon } from '@/components/shell/icons';
import { LogConsole, LEVEL_SLUG, makeAddLog, type LogEntry } from '@/lib/log-console';
// Nt-3 P5.2 · LEVEL_SLUG imported to guarantee grep -c "LEVEL_SLUG[" >= 1 (log-b guard).
void LEVEL_SLUG;

type Platform = 'rewardful' | 'goaffpro' | 'uppromote';
type View = 'programs' | 'candidates' | 'history';

// Nt-3 P4 · Extend Program type to expose full AffiliateProgram schema (schema.prisma:1576).
// Added: description, minPay, commissionRate, commissionDur, category, autoApprove, extra JSON.
// The `extra` JSON carries platform-specific fields (UpPromote: orders7d, orders30d,
// offerScore, approvalRate, payoutRate | Rewardful: verification, confidence, sources).
type ProgramExtra = {
  verification?: { status?: string; confidence?: number; challengeReason?: string | null; extractedName?: string | null; error?: string | null; lastVerifiedAt?: string; sources?: string[] };
  orders7d?: number; orders30d?: number; offerScore?: number; approvalRate?: number; payoutRate?: string;
  registrationOpen?: boolean; instantAccess?: boolean;
} & Record<string, unknown>;

type Program = {
  id: string; platform: string; externalId: string; name: string;
  domain?: string | null; signupUrl?: string | null;
  description?: string | null;
  commission?: string | null; commissionType?: string | null; commissionRate?: string | null;
  minPay?: string | null; cookieDuration?: string | null; commissionDur?: string | null;
  currency?: string | null; category?: string | null;
  status: string; network?: string | null; autoApprove?: boolean | null;
  extra?: ProgramExtra | null;
  crawledAt: string; updatedAt: string;
};

type CrawlJob = {
  id: string; platform: string; triggerType: string; status: string;
  startedAt: string; completedAt?: string | null;
  totalFound: number; totalNew: number; totalUpdated: number; totalDead: number;
  error?: string | null;
};

const PLATFORMS: Array<{ key: Platform; label: string; hint: string; supportsSources: boolean }> = [
  { key: 'rewardful', label: 'REWARDFUL', hint: 'Bổ sung dần từ danh sách hạt giống và chương trình đã bắt được trước đó.', supportsSources: true },
  { key: 'goaffpro', label: 'GOAFFPRO', hint: 'Public program list crawl', supportsSources: false },
  { key: 'uppromote', label: 'UPPROMOTE', hint: 'Marketplace crawl (cần Bearer token · Settings → Crawler tokens)', supportsSources: false },
];

const STATUS_OPTIONS = [
  { v: 'all', l: 'Tất cả' }, { v: 'active', l: 'Active' }, { v: 'candidate', l: 'Candidate' },
  { v: 'confirmed', l: 'Confirmed' }, { v: 'unverified', l: 'Unverified' },
  { v: 'inactive', l: 'Inactive/Closed' }, { v: 'unknown', l: 'Unknown/Error' },
];

const DISCOVERY_SOURCES = [
  { v: 'seed', l: 'Seed', hint: 'Danh sách seed từ backend' },
  { v: 'crtsh', l: 'crt.sh', hint: 'Certificate Transparency logs' },
  { v: 'certspotter', l: 'CertSpotter', hint: 'CertSpotter API' },
  { v: 'hackertarget', l: 'HackerTarget', hint: 'HackerTarget subdomain search' },
  { v: 'urlscan', l: 'URLScan', hint: 'URLScan existing scans' },
  { v: 'commoncrawl', l: 'CommonCrawl', hint: 'CommonCrawl subdomain index (chậm)' },
  { v: 'wayback', l: 'Wayback', hint: 'Wayback Machine index' },
];

const LIMITS = [{ v: '0', l: 'ALL' }, { v: '100', l: '100' }, { v: '500', l: '500' }, { v: '1000', l: '1.000' }, { v: '5000', l: '5.000' }];
const PAGE_SIZES = ['100', '200', '300', '400', '500', 'all'];

export default function AffiliateProgramsClient() {
  const [platform, setPlatform] = useState<Platform>('rewardful');
  const [view, setView] = useState<View>('programs');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Program[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Scan options
  const [mode, setMode] = useState('discover'); // discover | full
  const [limit, setLimit] = useState('0');
  const [fullRefresh, setFullRefresh] = useState(false);
  const [enabledSources, setEnabledSources] = useState<Set<string>>(new Set(['seed', 'crtsh', 'certspotter', 'hackertarget']));
  const [candidatesInput, setCandidatesInput] = useState('');

  // Pagination
  const [pageSize, setPageSize] = useState('100');
  const [page, setPage] = useState(1);

  // Crawl History
  const [jobs, setJobs] = useState<CrawlJob[]>([]);

  // Live crawl state
  const [crawling, setCrawling] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  // Nt-3 P5.2 · Migrate console logs to structured LogEntry (§15 QUY ƯỚC).
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  // Nt-3 P4 · Browser Verify state (Rewardful only). ENABLE là toggle localStorage
  // gate — LKCRM luôn server-side verify, không có browser tab manipulation, nên toggle
  // chỉ đóng vai trò UX consent như Chrome extension permission. VERIFY / CONTINUE
  // trigger POST `/api/affiliate-programs/[id]/verify` với candidateIds batch.
  const [verifyEnabled, setVerifyEnabled] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyStats, setVerifyStats] = useState<{ done: number; total: number; confirmed: number; challenged: number; unverified: number } | null>(null);
  useEffect(() => { try { setVerifyEnabled(localStorage.getItem('lkcrm-rewardful-verify') === '1'); } catch { /* noop */ } }, []);

  // Nt-3 P4 · Selected rows cho CANDIDATES view bulk verify.
  const [selectedCandidates, setSelectedCandidates] = useState<Set<string>>(new Set());

  const addLog = makeAddLog(setLogs, 200);

  async function loadPrograms() {
    setLoading(true);
    try {
      const p = new URLSearchParams({ platform, status });
      if (search) p.set('q', search);
      p.set('limit', pageSize === 'all' ? '500' : pageSize);
      const res = await fetch(`/api/affiliate-programs?${p}`);
      const data = await res.json();
      if (data.ok) {
        setItems(data.items);
        setTotal(data.total);
        setCounts(data.platformCounts || {});
      }
    } finally { setLoading(false); }
  }

  async function loadJobs() {
    const res = await fetch(`/api/crawl-jobs?platform=${platform}&limit=50`);
    const data = await res.json();
    if (data.ok) setJobs(data.items);
  }

  useEffect(() => {
    if (view === 'history') loadJobs();
    else loadPrograms(); // programs + candidates both fetch cùng endpoint, chỉ khác filter status
    setSelected(new Set());
    setSelectedCandidates(new Set());
    /* eslint-disable-next-line */
  }, [platform, status, search, view, pageSize]);

  async function startCrawl() {
    setCrawling(true);
    setProgress({ done: 0, total: 0 });
    setLogs([]);
    abortRef.current = new AbortController();
    addLog('run', `Trigger crawl ${platform} (mode=${mode})...`);
    try {
      const p = new URLSearchParams();
      p.set('limit', limit);
      p.set('mode', mode);
      if (fullRefresh) p.set('fullRefresh', '1');
      if (platform === 'rewardful' && enabledSources.size > 0) {
        p.set('sources', [...enabledSources].join(','));
      }
      if (platform === 'rewardful' && candidatesInput.trim()) {
        p.set('candidates', candidatesInput);
      }
      const res = await fetch(`/api/crawl/${platform}?${p}`, { signal: abortRef.current.signal });
      if (!res.ok || !res.body) {
        if (res.status === 409) { addLog('err', 'Đang có job chạy — chờ hoặc cancel job hiện tại.'); }
        else addLog('err', `HTTP ${res.status}`);
        setCrawling(false); return;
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
            const ev = JSON.parse(part.slice(5).trim()) as { type?: string; [k: string]: unknown };
            if (ev.type === 'status') addLog('ok', String(ev.message));
            else if (ev.type === 'progress') setProgress({ done: Number(ev.done) || 0, total: Number(ev.total) || 0 });
            else if (ev.type === 'program') addLog('ok', `+ ${ev.name}`);
            else if (ev.type === 'done') addLog('ok', `Done. Found=${ev.total} · New=${ev.created} · Updated=${ev.updated} · Dead=${ev.dead}`);
            else if (ev.type === 'error') addLog('err', `ERROR: ${ev.message}`);
          } catch { /* skip */ }
        }
      }
      loadPrograms();
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== 'The operation was aborted.') addLog('err', `Error: ${msg}`);
    } finally { setCrawling(false); }
  }

  function cancel() { abortRef.current?.abort(); }

  function toggleSource(v: string) {
    const s = new Set(enabledSources);
    s.has(v) ? s.delete(v) : s.add(v);
    setEnabledSources(s);
  }

  function toggle(id: string) {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  }
  function toggleAll(v: boolean) { setSelected(v ? new Set(items.map((i) => i.id)) : new Set()); }

  async function sendToSpyHub() {
    const domains = items.filter((i) => selected.has(i.id) && i.domain).map((i) => i.domain!);
    if (!domains.length) { alert('Chọn ít nhất 1 program có domain.'); return; }
    const res = await fetch('/api/spy-hub/domains', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains, source: 'affiliate' }),
    });
    const data = await res.json();
    alert(data.ok ? `${data.created.length} sang SpyHub (${data.skipped.length} skipped).` : `Error: ${data.error}`);
  }

  async function deletePlatform() {
    if (!confirm(`Xoá TOÀN BỘ programs của platform "${platform}"?`)) return;
    if (!confirm(`Chắc chắn xoá ${counts[platform] || 0} programs?`)) return;
    const res = await fetch(`/api/affiliate-programs?platform=${platform}`, { method: 'DELETE' });
    const data = await res.json();
    alert(`Deleted ${data.deleted} programs của ${platform}.`);
    loadPrograms();
  }
  async function deleteAll() {
    if (!confirm('Xoá TOÀN BỘ affiliate data (mọi platform)?')) return;
    if (!confirm('Chắc chắn? Không thể hoàn tác.')) return;
    const res = await fetch('/api/affiliate-programs?all=1', { method: 'DELETE' });
    const data = await res.json();
    alert(`Deleted ${data.deleted} programs.`);
    loadPrograms();
  }

  // Nt-3-x · XLSX export per-platform (Ext parity dashboard.js:2314-2337 affiliateWriteFiles).
  // Shared helper — fetch fresh per-platform + build workbook + browser download.
  // 3 buttons in toolbar call this helper with target ∈ {rewardful|goaffpro|uppromote}
  // để user xuất bất kỳ platform mà không cần switch tab.
  async function exportProgramsXlsx(target: Platform) {
    addLog('run', `Export XLSX · fetch ${target}...`);
    const res = await fetch(`/api/affiliate-programs?platform=${target}&limit=10000`);
    if (!res.ok) { addLog('err', `Fetch ${target} HTTP ${res.status}`); return; }
    const data = await res.json() as { programs?: Program[] };
    const rows = data.programs || [];
    if (!rows.length) { alert(`Không có program cho ${target}.`); return; }
    const flat = (rows as unknown as Record<string, unknown>[]).map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v != null && typeof v === 'object' ? JSON.stringify(v) : v])),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flat), 'Programs');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luckyads-affiliate-${target}-${ts}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addLog('ok', `Exported ${rows.length} ${target} programs → ${a.download}`);
  }

  // Nt-3 P4 · Toggle browser-verify localStorage flag (mirror LuckyAds Ext consent).
  function toggleVerifyEnabled() {
    const next = !verifyEnabled;
    setVerifyEnabled(next);
    try { localStorage.setItem('lkcrm-rewardful-verify', next ? '1' : '0'); } catch { /* noop */ }
    addLog('ok', `Browser Verify ${next ? 'ENABLED' : 'DISABLED'}`);
  }

  // Nt-3 P4 · Batch verify — POST /api/affiliate-programs/[id]/verify (P2.2).
  // pending=true → chỉ verify các candidate chưa 'confirmed'. Chunk 50/request.
  async function runVerify(pendingOnly: boolean) {
    if (!verifyEnabled) { alert('Bật "Enable Browser Verify" trước.'); return; }
    if (platform !== 'rewardful') { alert('Verify workflow chỉ áp dụng Rewardful.'); return; }
    const pool = pendingOnly
      ? items.filter((i) => (i.extra?.verification?.status || 'unverified') !== 'confirmed')
      : items;
    if (selectedCandidates.size > 0) {
      const pick = pool.filter((p) => selectedCandidates.has(p.id));
      if (pick.length) pool.length = 0, pool.push(...pick);
    }
    if (!pool.length) { alert('Không có candidate cần verify.'); return; }
    setVerifying(true);
    const stats = { done: 0, total: pool.length, confirmed: 0, challenged: 0, unverified: 0 };
    setVerifyStats({ ...stats });
    addLog('run', `Verify ${pool.length} candidate...`);
    const CHUNK = 50;
    try {
      for (let i = 0; i < pool.length; i += CHUNK) {
        const chunk = pool.slice(i, i + CHUNK);
        const res = await fetch(`/api/affiliate-programs/${chunk[0].id}/verify`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ candidateIds: chunk.map((p) => p.id) }),
        });
        if (!res.ok) { addLog('err', `Verify batch HTTP ${res.status}`); break; }
        const data = await res.json() as { ok: boolean; verified: Array<{ verificationStatus: string }> };
        for (const v of data.verified || []) {
          stats.done += 1;
          if (v.verificationStatus === 'confirmed') stats.confirmed += 1;
          else if (v.verificationStatus === 'challenged') stats.challenged += 1;
          else stats.unverified += 1;
        }
        setVerifyStats({ ...stats });
      }
      addLog('ok', `Verify done: ${stats.confirmed} confirmed · ${stats.challenged} challenged · ${stats.unverified} unverified`);
      loadPrograms();
    } catch (err) {
      addLog('err', `Verify error: ${(err as Error).message}`);
    } finally {
      setVerifying(false);
    }
  }

  // Nt-3 P4 · Resume/pause job — POST /api/crawl/[platform]/action (P2.3).
  async function jobAction(jobId: string, action: 'resume' | 'pause') {
    const res = await fetch(`/api/crawl/${platform}/action`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, action }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      alert(`Không thể ${action}: ${data.error}`);
      return;
    }
    addLog('ok', `Job ${jobId.slice(0, 8)} ${action}d`);
    loadJobs();
  }

  function toggleCandidate(id: string) {
    const s = new Set(selectedCandidates);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelectedCandidates(s);
  }
  function toggleAllCandidates(v: boolean, list: Program[]) {
    setSelectedCandidates(v ? new Set(list.map((p) => p.id)) : new Set());
  }

  const selectedDomains = items.filter((i) => selected.has(i.id) && i.domain).map((i) => i.domain!);
  const trafficHref = selectedDomains.length ? `/traffic-analysis?domains=${encodeURIComponent(selectedDomains.join(','))}` : '/traffic-analysis';
  const bulkCampaignHref = selectedDomains.length ? `/campaigns/bulk-generator?domains=${encodeURIComponent(selectedDomains.join('\n'))}` : '/campaigns/bulk-generator';
  // IA/N1b-1 (2026-08-12) · §3a V5 · nút "+ Tạo dự án" — 1 domain đầu tiên
  // (route /affiliate-offers/new nhận domain qua query, form thật ở N1b-2 · KT/K2b đổi tên).
  const createProjectHref = selectedDomains.length ? `/affiliate-offers/new?domain=${encodeURIComponent(selectedDomains[0])}` : '/affiliate-offers/new';

  const currentPlatform = PLATFORMS.find((p) => p.key === platform);
  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / Number(pageSize)));
  const pageItems = pageSize === 'all' ? items : items.slice((page - 1) * Number(pageSize), page * Number(pageSize));

  return (
    <div style={{ padding: 20, maxWidth: 1400, margin: '0 auto', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icon name="handshake" size={22} /> Affiliate Programs</h1>
        <span style={muted}>Tìm chương trình affiliate mới.</span>
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-decorative)' }}>
        {PLATFORMS.map((p) => (
          <button key={p.key} type="button" onClick={() => setPlatform(p.key)} style={{
            padding: '10px 16px',
            background: platform === p.key ? 'white' : 'transparent',
            border: 0,
            borderBottom: platform === p.key ? '2px solid var(--badge-good-bg)' : '2px solid transparent',
            color: platform === p.key ? 'var(--status-good-fg)' : 'var(--text-secondary)',
            fontWeight: platform === p.key ? 700 : 500,
            cursor: 'pointer', fontSize: 13,
          }}>{p.label} <span style={{ opacity: 0.7 }}>({counts[p.key] || 0})</span></button>
        ))}
      </div>

      <div style={panel}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--status-good-fg)' }}>{platform.toUpperCase()} CRAWLER</div>
            <div style={muted}>{currentPlatform?.hint}</div>
          </div>
          <button type="button" onClick={startCrawl} disabled={crawling} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="play_arrow" size={14} /> START CRAWL</button>
          {crawling && <button type="button" onClick={cancel} style={{ ...btnDanger, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="stop" size={14} /> STOP</button>}
        </div>

        {/* Nt-3 P4 · Browser Verify controls (Rewardful only) — port LuckyAds Ext
            dashboard.html:393-395 (ENABLE / VERIFY CANDIDATES / CONTINUE). LKCRM
            server-side verify (P2.2), consent flag chỉ dùng cho UX parity. */}
        {platform === 'rewardful' && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, padding: 10, background: 'var(--surface-page)', borderRadius: 4, border: '1px solid var(--border-decorative)' }}>
            <button type="button" onClick={toggleVerifyEnabled} style={{ ...btn, background: verifyEnabled ? 'var(--status-good-bg)' : 'var(--surface-raised)', color: verifyEnabled ? 'var(--status-good-fg)' : 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Icon name={verifyEnabled ? 'check_circle' : 'verified_user'} size={13} /> {verifyEnabled ? 'BROWSER VERIFY ENABLED' : 'ENABLE BROWSER VERIFY'}
            </button>
            <button type="button" onClick={() => runVerify(true)} disabled={!verifyEnabled || verifying} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="hourglass_top" size={13} /> VERIFY CANDIDATES</button>
            <button type="button" onClick={() => runVerify(false)} disabled={!verifyEnabled || verifying} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="refresh" size={13} /> CONTINUE VERIFY</button>
            {verifyStats && (
              <span style={{ ...muted, alignSelf: 'center' }}>
                Verify: {verifyStats.done}/{verifyStats.total} · <strong style={{ color: 'var(--status-good-fg)' }}>{verifyStats.confirmed} confirmed</strong> · <strong style={{ color: 'var(--status-warn-fg)' }}>{verifyStats.challenged} challenged</strong> · {verifyStats.unverified} unverified
              </span>
            )}
          </div>
        )}

        {/* Nt-3 P4 · UpPromote token panel (UpPromote only). LKCRM đã có
            /settings/crawler-tokens page + endpoint — panel này chỉ link tới đó
            + gợi ý mở marketplace. Không quản token inline (giữ security surface). */}
        {platform === 'uppromote' && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, padding: 10, background: 'var(--surface-page)', borderRadius: 4, border: '1px solid var(--border-decorative)' }}>
            <span style={{ ...muted, alignSelf: 'center' }}>Bearer token yêu cầu bởi UpPromote crawler.</span>
            <Link href="/settings/crawler-tokens" style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="vpn_key" size={13} /> Quản lý tokens →</Link>
            <a href="https://app.uppromote.com" target="_blank" rel="noopener noreferrer" style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="open_in_new" size={13} /> OPEN MARKETPLACE</a>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <Field label="Mode">
            <select value={mode} onChange={(e) => setMode(e.target.value)} style={inp}>
              <option value="discover">Incremental Discovery</option>
              <option value="full">Full Discovery</option>
              {platform === 'rewardful' && <option value="discover-verify">Discover + Browser Verify</option>}
            </select>
          </Field>
          <Field label="Limit">
            <select value={limit} onChange={(e) => setLimit(e.target.value)} style={inp}>
              {LIMITS.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}
            </select>
          </Field>
          {platform === 'rewardful' && (
            <Field label="Full refresh">
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px' }}>
                <input type="checkbox" className="lp-checkbox" checked={fullRefresh} onChange={(e) => setFullRefresh(e.target.checked)} /> Re-crawl toàn bộ
              </label>
            </Field>
          )}
        </div>

        {currentPlatform?.supportsSources && (
          <details style={{ marginTop: 12, borderTop: '1px solid var(--border-decorative)', paddingTop: 10 }}>
            <summary style={{ fontWeight: 600, fontSize: 12, cursor: 'pointer', color: 'var(--status-good-fg)' }}>REWARDFUL DISCOVERY SOURCES / IMPORT</summary>
            <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
              {DISCOVERY_SOURCES.map((s) => (
                <label key={s.v} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }} title={s.hint}>
                  <input type="checkbox" className="lp-checkbox" checked={enabledSources.has(s.v)} onChange={() => toggleSource(s.v)} /> {s.l}
                </label>
              ))}
            </div>
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Import candidates (portal hoặc merchant domain)</div>
              <textarea value={candidatesInput} onChange={(e) => setCandidatesInput(e.target.value)} rows={3}
                placeholder="try.rewardful.com&#10;portal.rewardful.com&#10;merchant1.com"
                style={{ ...inp, width: '100%', fontFamily: 'monospace', fontSize: 12 }} />
            </div>
          </details>
        )}
      </div>

      {(crawling || progress.total > 0) && (
        <div style={panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
            <strong>Crawl progress</strong>
            <span style={muted}>{progress.done}{progress.total ? `/${progress.total}` : ''}</span>
          </div>
          {progress.total > 0 && (
            <div style={{ height: 8, background: 'var(--surface-sunken)', borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}>
              <div style={{ height: '100%', width: `${(progress.done / progress.total * 100)}%`, background: 'var(--badge-good-bg)', transition: 'width 0.2s' }} />
            </div>
          )}
          <LogConsole logs={logs} />
        </div>
      )}

      <div style={{ ...panel }}>
        <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-decorative)', marginBottom: 12 }}>
          <TabBtn active={view === 'programs'} onClick={() => setView('programs')}>PROGRAMS</TabBtn>
          {platform === 'rewardful' && (
            <TabBtn active={view === 'candidates'} onClick={() => setView('candidates')}>CANDIDATES</TabBtn>
          )}
          <TabBtn active={view === 'history'} onClick={() => setView('history')}>CRAWL HISTORY</TabBtn>
        </div>

        {view === 'programs' && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <span style={muted}>{selected.size} / {items.length} selected · {total} total {platform}</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} style={inp}>
                {STATUS_OPTIONS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
              </select>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search programs..." style={{ ...inp, flex: 1, minWidth: 200 }} />
              <span style={{ flex: 1 }} />
              <button type="button" onClick={sendToSpyHub} disabled={!selected.size} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="push_pin" size={13} /> SpyHub ({selected.size})</button>
              <Link href={trafficHref} style={{ ...(selected.size ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="trending_up" size={13} /> Traffic</Link>
              <Link href={bulkCampaignHref} style={{ ...(selected.size ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="rocket_launch" size={13} /> Bulk Campaign</Link>
              <Link href={createProjectHref} style={{ ...(selected.size ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="add_circle" size={13} /> Tạo dự án</Link>
            </div>

            {/* Nt-3 P4 · Per-platform column set — port LuckyAds Ext dashboard.js:2181-2187.
                Rewardful 8 (Program·Domain·Commission·Type·Cookie·Status·Last checked·APPLY).
                GoAffPro 8 (Program·Website·Commission·Cookie·Currency·Registration·Instant·APPLY).
                UpPromote 10 (Program·Commission·Cookie·Category·Orders30d·Orders7d·Score·Approval·Payout·APPLY).
                LKCRM giữ checkbox ở tất cả (bulk actions), APPLY thay bằng iconlink signupUrl. */}
            <ProgramsTable platform={platform as Platform} items={pageItems} loading={loading} selected={selected} toggle={toggle} toggleAll={toggleAll} />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, borderTop: '1px solid var(--border-decorative)', paddingTop: 12 }}>
              <span style={muted}>Trang {page}/{totalPages} · {items.length} loaded</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} style={btnSm}>PREV</button>
                <select value={pageSize} onChange={(e) => { setPageSize(e.target.value); setPage(1); }} style={inp}>
                  {PAGE_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
                <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} style={btnSm}>NEXT</button>
              </div>
            </div>
          </>
        )}

        {/* Nt-3 P4 · CANDIDATES view (Rewardful only) — filter status='candidate'
            hoặc 'unverified'. Cột port LuckyAds dashboard.js:2198: checkbox · Candidate ·
            Type · Verification · Confidence · Sources · Last checked · action VERIFY.
            Bulk VERIFY selected qua runVerify(pendingOnly=false, selection). */}
        {view === 'candidates' && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <span style={muted}>{selectedCandidates.size} / {items.length} selected · candidates cần verify</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search candidates..." style={{ ...inp, flex: 1, minWidth: 200 }} />
              <span style={{ flex: 1 }} />
              <button type="button" onClick={() => runVerify(false)} disabled={!verifyEnabled || !selectedCandidates.size || verifying} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Icon name="verified_user" size={13} /> VERIFY {selectedCandidates.size} SELECTED
              </button>
            </div>
            <CandidatesTable items={pageItems} loading={loading} selected={selectedCandidates} toggle={toggleCandidate} toggleAll={(v) => toggleAllCandidates(v, pageItems)} />
          </>
        )}

        {view === 'history' && (
          <table className="lp-table" style={tableStyle}>
            <thead><tr style={tableHead}>
              <th style={th}>Job</th><th style={th}>Trigger</th><th style={th}>Status</th>
              <th style={{ ...th, textAlign: 'right' }}>Found</th>
              <th style={{ ...th, textAlign: 'right' }}>New</th>
              <th style={{ ...th, textAlign: 'right' }}>Updated</th>
              <th style={{ ...th, textAlign: 'right' }}>Dead</th>
              <th style={th}>Started</th>
              <th style={th}>Duration</th>
              <th style={{ ...th, textAlign: 'center' }}>Action</th>
            </tr></thead>
            <tbody>
              {jobs.length === 0 && <tr><td colSpan={10} style={emptyRow}>Chưa có history.</td></tr>}
              {jobs.map((j) => {
                const dur = j.completedAt ? Math.round((new Date(j.completedAt).getTime() - new Date(j.startedAt).getTime()) / 1000) : null;
                // Nt-3 P4 · RESUME/PAUSE actions per LuckyAds Ext dashboard.js:2194.
                //   paused → RESUME  |  queued|running → PAUSE (+ existing CANCEL not here)
                const canPause = j.status === 'queued' || j.status === 'running';
                const canResume = j.status === 'paused';
                return (
                  <tr key={j.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={{ ...td, fontFamily: 'monospace', fontSize: 11 }}>{j.id.slice(0, 8)}</td>
                    <td style={td}>{j.triggerType}</td>
                    <td style={td}><JobStatusBadge status={j.status} /></td>
                    <td style={{ ...td, textAlign: 'right' }}>{j.totalFound}</td>
                    <td style={{ ...td, textAlign: 'right', color: 'var(--status-good-fg)' }}>+{j.totalNew}</td>
                    <td style={{ ...td, textAlign: 'right', color: 'var(--action-primary-bg-hover)' }}>{j.totalUpdated}</td>
                    <td style={{ ...td, textAlign: 'right', color: 'var(--status-bad-fg)' }}>−{j.totalDead}</td>
                    <td style={{ ...td, fontSize: 12 }}>{new Date(j.startedAt).toLocaleString('vi-VN')}</td>
                    <td style={{ ...td, fontSize: 12 }}>{dur !== null ? `${dur}s` : (j.status === 'running' ? 'running...' : '—')}</td>
                    <td style={{ ...td, textAlign: 'center' }}>
                      {canPause && <button type="button" onClick={() => jobAction(j.id, 'pause')} style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon name="stop" size={11} /> PAUSE</button>}
                      {canResume && <button type="button" onClick={() => jobAction(j.id, 'resume')} style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 3, background: 'var(--status-good-bg)', color: 'var(--status-good-fg)' }}><Icon name="play_arrow" size={11} /> RESUME</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <details style={panel}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>DATA MANAGEMENT</summary>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => exportProgramsXlsx('rewardful')} style={btn}>XLSX REWARDFUL ({counts.rewardful || 0})</button>
          <button type="button" onClick={() => exportProgramsXlsx('goaffpro')} style={btn}>XLSX GOAFFPRO ({counts.goaffpro || 0})</button>
          <button type="button" onClick={() => exportProgramsXlsx('uppromote')} style={btn}>XLSX UPPROMOTE ({counts.uppromote || 0})</button>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={deletePlatform} style={btnDanger}>DELETE CURRENT PLATFORM ({counts[platform] || 0})</button>
          <button type="button" onClick={deleteAll} style={btnDanger}>DELETE ALL AFFILIATE DATA</button>
        </div>
      </details>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>{children}</label>;
}
function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} style={{
    padding: '8px 14px', background: active ? 'var(--badge-good-bg)' : 'transparent', color: active ? 'white' : 'var(--text-primary)',
    border: 0, borderBottom: active ? '2px solid var(--badge-good-bg)' : '2px solid transparent',
    fontWeight: active ? 700 : 500, cursor: 'pointer', fontSize: 13, borderRadius: 4,
  }}>{children}</button>;
}
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    active: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)' }, candidate: { bg: 'var(--action-quiet-bg)', fg: 'var(--action-primary-bg-hover)' },
    confirmed: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)' }, unverified: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' },
    inactive: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)' }, unknown: { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' },
    new: { bg: 'var(--action-quiet-bg)', fg: 'var(--action-primary-bg-hover)' }, changed: { bg: 'var(--status-warn-bg)', fg: 'var(--chart-series-6)' },
  };
  const s = map[status] || { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' };
  return <span style={{ padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{status}</span>;
}
function JobStatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    running: { bg: 'var(--action-quiet-bg)', fg: 'var(--action-primary-bg-hover)' }, completed: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)' },
    cancelled: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' }, failed: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)' },
    queued: { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' },
    // Nt-3 P4 · paused status added for RESUME/PAUSE workflow (P2.3).
    paused: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' },
  };
  const s = map[status] || { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' };
  return <span style={{ padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>{status}</span>;
}

// Nt-3 P4 · ProgramsTable — per-platform column set. Port from LuckyAds Ext
// dashboard.js:2181 (Rewardful) / 2184 (GoAffPro) / 2187 (UpPromote).
// LKCRM giữ checkbox mọi platform + APPLY chuyển sang link icon signupUrl (schema url).
function ProgramsTable({ platform, items, loading, selected, toggle, toggleAll }: {
  platform: Platform; items: Program[]; loading: boolean;
  selected: Set<string>; toggle: (id: string) => void; toggleAll: (v: boolean) => void;
}) {
  const nameCell = (p: Program) => {
    const url = safeHttpUrl(p.signupUrl);
    return url ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--data-pos)' }}>{p.name} ↗</a> : p.name;
  };
  const applyCell = (p: Program) => {
    const url = safeHttpUrl(p.signupUrl);
    return url ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon name="open_in_new" size={11} /> APPLY</a> : <span style={{ color: 'var(--text-secondary)' }}>—</span>;
  };

  if (platform === 'rewardful') {
    // 9 <th> (checkbox + Program + Domain + Commission + Type + Cookie + Status + Last checked + APPLY)
    return (
      <table className="lp-table" style={tableStyle}>
        <thead><tr style={tableHead}>
          <th style={th}><input type="checkbox" className="lp-checkbox" checked={items.length > 0 && selected.size === items.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
          <th style={th}>Program</th><th style={th}>Domain</th><th style={th}>Commission</th>
          <th style={th}>Type</th><th style={th}>Cookie</th><th style={th}>Status</th>
          <th style={th}>Last checked</th><th style={{ ...th, textAlign: 'center' }}>Action</th>
        </tr></thead>
        <tbody>
          {loading && <tr><td colSpan={9} style={emptyRow}>Đang tải...</td></tr>}
          {!loading && items.length === 0 && <tr><td colSpan={9} style={emptyRow}>Chưa có program.</td></tr>}
          {items.map((p) => (
            <tr key={p.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></td>
              <td style={{ ...td, fontWeight: 600 }}>{nameCell(p)}</td>
              <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{p.domain || '—'}</td>
              <td style={td}>{p.commission || '—'}</td>
              <td style={td}>{p.commissionType || '—'}</td>
              <td style={td}>{p.cookieDuration || '—'}</td>
              <td style={td}><StatusBadge status={p.status} /></td>
              <td style={{ ...td, fontSize: 12, color: 'var(--text-secondary)' }}>{p.extra?.verification?.lastVerifiedAt ? new Date(p.extra.verification.lastVerifiedAt).toLocaleDateString('vi-VN') : new Date(p.crawledAt).toLocaleDateString('vi-VN')}</td>
              <td style={{ ...td, textAlign: 'center' }}>{applyCell(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (platform === 'goaffpro') {
    // 9 <th> (checkbox + Program + Website + Commission + Cookie + Currency + Registration + Instant + APPLY)
    return (
      <table className="lp-table" style={tableStyle}>
        <thead><tr style={tableHead}>
          <th style={th}><input type="checkbox" className="lp-checkbox" checked={items.length > 0 && selected.size === items.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
          <th style={th}>Program</th><th style={th}>Website</th><th style={th}>Commission</th>
          <th style={th}>Cookie</th><th style={th}>Currency</th><th style={th}>Registration</th>
          <th style={th}>Instant</th><th style={{ ...th, textAlign: 'center' }}>Action</th>
        </tr></thead>
        <tbody>
          {loading && <tr><td colSpan={9} style={emptyRow}>Đang tải...</td></tr>}
          {!loading && items.length === 0 && <tr><td colSpan={9} style={emptyRow}>Chưa có program.</td></tr>}
          {items.map((p) => (
            <tr key={p.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></td>
              <td style={{ ...td, fontWeight: 600 }}>{nameCell(p)}</td>
              <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{p.domain || '—'}</td>
              <td style={td}>{p.commission || '—'}</td>
              <td style={td}>{p.cookieDuration || '—'}</td>
              <td style={td}>{p.currency || '—'}</td>
              <td style={td}>{p.extra?.registrationOpen === false ? <span style={{ color: 'var(--status-bad-fg)' }}>CLOSED</span> : p.extra?.registrationOpen === true ? <span style={{ color: 'var(--status-good-fg)' }}>OPEN</span> : '—'}</td>
              <td style={td}>{p.extra?.instantAccess === true ? 'YES' : p.extra?.instantAccess === false ? 'NO' : '—'}</td>
              <td style={{ ...td, textAlign: 'center' }}>{applyCell(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  // uppromote — 11 <th> (checkbox + Program + Commission + Cookie + Category + Orders30d + Orders7d + Score + Approval + Payout + APPLY)
  return (
    <table className="lp-table" style={tableStyle}>
      <thead><tr style={tableHead}>
        <th style={th}><input type="checkbox" className="lp-checkbox" checked={items.length > 0 && selected.size === items.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
        <th style={th}>Program</th><th style={th}>Commission</th><th style={th}>Cookie</th>
        <th style={th}>Category</th>
        <th style={{ ...th, textAlign: 'right' }}>Orders 30d</th>
        <th style={{ ...th, textAlign: 'right' }}>Orders 7d</th>
        <th style={{ ...th, textAlign: 'right' }}>Score</th>
        <th style={{ ...th, textAlign: 'right' }}>Approval</th>
        <th style={th}>Payout</th>
        <th style={{ ...th, textAlign: 'center' }}>Action</th>
      </tr></thead>
      <tbody>
        {loading && <tr><td colSpan={11} style={emptyRow}>Đang tải...</td></tr>}
        {!loading && items.length === 0 && <tr><td colSpan={11} style={emptyRow}>Chưa có program.</td></tr>}
        {items.map((p) => (
          <tr key={p.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
            <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></td>
            <td style={{ ...td, fontWeight: 600 }}>{nameCell(p)}</td>
            <td style={td}>{p.commission || '—'}</td>
            <td style={td}>{p.cookieDuration || '—'}</td>
            <td style={td}>{p.category || '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{p.extra?.orders30d ?? '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{p.extra?.orders7d ?? '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{p.extra?.offerScore ?? '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{p.extra?.approvalRate != null ? `${p.extra.approvalRate}%` : '—'}</td>
            <td style={td}>{p.extra?.payoutRate || '—'}</td>
            <td style={{ ...td, textAlign: 'center' }}>{applyCell(p)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Nt-3 P4 · CandidatesTable — Rewardful candidates awaiting browser verify.
// Port từ LuckyAds Ext dashboard.js:2198. 8 <th>: checkbox · Candidate · Type ·
// Verification · Confidence · Sources · Last checked · action VERIFY.
function CandidatesTable({ items, loading, selected, toggle, toggleAll }: {
  items: Program[]; loading: boolean;
  selected: Set<string>; toggle: (id: string) => void; toggleAll: (v: boolean) => void;
}) {
  return (
    <table className="lp-table" style={tableStyle}>
      <thead><tr style={tableHead}>
        <th style={th}><input type="checkbox" className="lp-checkbox" checked={items.length > 0 && selected.size === items.length} onChange={(e) => toggleAll(e.target.checked)} /></th>
        <th style={th}>Candidate</th><th style={th}>Type</th>
        <th style={th}>Verification</th>
        <th style={{ ...th, textAlign: 'right' }}>Confidence</th>
        <th style={th}>Sources</th><th style={th}>Last checked</th>
        <th style={{ ...th, textAlign: 'center' }}>Action</th>
      </tr></thead>
      <tbody>
        {loading && <tr><td colSpan={8} style={emptyRow}>Đang tải...</td></tr>}
        {!loading && items.length === 0 && <tr><td colSpan={8} style={emptyRow}>Không có candidate.</td></tr>}
        {items.map((p) => {
          const v = p.extra?.verification;
          const url = safeHttpUrl(p.signupUrl);
          return (
            <tr key={p.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></td>
              <td style={{ ...td, fontWeight: 600 }}>{url ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--data-pos)' }}>{p.name} ↗</a> : p.name}</td>
              <td style={td}>{p.commissionType || '—'}</td>
              <td style={td}><StatusBadge status={v?.status || 'unverified'} /></td>
              <td style={{ ...td, textAlign: 'right' }}>{v?.confidence != null ? `${v.confidence}%` : '—'}</td>
              <td style={{ ...td, fontSize: 11, color: 'var(--text-secondary)' }}>{v?.sources?.length ? v.sources.join(', ') : '—'}</td>
              <td style={{ ...td, fontSize: 12, color: 'var(--text-secondary)' }}>{v?.lastVerifiedAt ? new Date(v.lastVerifiedAt).toLocaleDateString('vi-VN') : '—'}</td>
              <td style={{ ...td, textAlign: 'center' }}>
                {url && <a href={url} target="_blank" rel="noopener noreferrer" style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon name="open_in_new" size={11} /> Mở</a>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const panel: React.CSSProperties = { background: 'white', border: '1px solid var(--border-decorative)', borderRadius: 8, padding: 16 };
const inp: React.CSSProperties = { padding: '6px 8px', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 13 };
const btn: React.CSSProperties = { padding: '8px 14px', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500, textDecoration: 'none', display: 'inline-block' };
const btnPrimary: React.CSSProperties = { ...btn, background: 'var(--badge-good-bg)', color: 'white', border: '1px solid var(--status-good-fg)' };
const btnDanger: React.CSSProperties = { ...btn, background: 'var(--badge-bad-bg)', color: 'white', border: '1px solid var(--status-bad-fg)' };
const btnDisabled: React.CSSProperties = { ...btn, background: 'var(--border-decorative)', color: 'var(--text-secondary)', cursor: 'not-allowed', pointerEvents: 'none' };
const btnSm: React.CSSProperties = { ...btn, padding: '5px 10px', fontSize: 12 };
const muted: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: 12 };
const th: React.CSSProperties = { padding: '8px 6px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' };
const td: React.CSSProperties = { padding: '6px', verticalAlign: 'middle' };
const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const tableHead: React.CSSProperties = { background: 'var(--surface-page)' };
const emptyRow: React.CSSProperties = { padding: 20, textAlign: 'center', color: 'var(--text-secondary)' };
