'use client';
// K-TRAFFIC-V2-γ · D275 client-cửa · D148 THỪA KẾ D387 sole component.
// 17-col parity Extension (BRAINSTORM §2 Table B) · TC1 45-day (D390) ·
// TC3 lifetime OR recurring≥6mo (D391) · TC1 auto-call ads-scanner (D392).
// KHÔNG import prisma · KHÔNG import 'server-only' · client-safe.
//
// K-TRAFFIC-V2-HF-γ (12/09):
//   γ-01 · self-probe /api/enrichment/keys/probe when hasActiveKey undefined
//   γ-02 · pre-render 17-col table shell (traffic-full) before fetch
//   γ-03 · header tooltip via <abbr>; compact-mode Card 2 label parity
//   γ-04 · compact mode no auto-fetch; initialEnrichment mounts state=ready

import type { ReactElement } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NormalizedResult } from '@/lib/enrich/provider';
import type { CommissionInfo, PolicyResult } from '@/lib/parsers/affiliate-policy';
import type { EnrichmentMode } from './panel.server';
import { ENRICHMENT_COLUMNS, fmtNumber, type EnrichmentRow } from './columns';
import { computeTC1, computeTC2, computeTC3, computeTC4, deriveStatus } from './tc-helpers';
import { callAdsScannerFor } from './ads-scanner-caller';
import { getRegisterLink } from './register-link';
// K-AOD-γ · 2026-09-14 · w-aod-g · spec header/pill/chips glyphs.
import { MSIcon } from '@/components/shell/icons';

export interface DomainEnrichmentPanelProps {
  domain: string;
  mode: EnrichmentMode;
  initialProviderId: 'sitedata-goany';
  /**
   * γ-01: when omitted (undefined), the panel self-probes /api/enrichment/keys/probe
   * on mount to resolve the key state client-side. Server-cửa (panel.server.tsx) still
   * passes explicit boolean when it has already resolved server-side.
   */
  hasActiveKey?: boolean;
  keyLast4?: string;
  keySource?: 'personal' | 'delegated';
  writeBack?: { offerId: string | number; applyToNullOnly: true };
  batchId?: string;
  /**
   * γ-04: compact-mode consumers may pass a pre-populated row (mapped from
   * AffiliateOffer stored fields via offer-enrichment-mapper). When provided,
   * the panel mounts in `ready` state and never auto-fetches — user must click
   * Refetch to burn provider credits.
   */
  initialEnrichment?: EnrichmentRow;
  /**
   * Optional href for the compact-mode "→ Xem toàn bộ" link. Consumer supplies the slug —
   * panel stays slug-agnostic (④ DI DỜI · D148 THỪA KẾ). When omitted, the link is hidden.
   */
  viewAllHref?: string;
}

type PanelState =
  | { kind: 'idle' }
  | { kind: 'fetching' }
  | { kind: 'ready'; row: EnrichmentRow }
  | { kind: 'error'; message: string; retryAfterSec?: number }
  | { kind: 'writing-back' };

type ProbeState = { hasActiveKey: boolean; keyLast4?: string; probing: boolean };

type ToastLevel = 'ok' | 'warn' | 'error';

// Static lookup (Tailwind extractor sees literal class strings — G-24c).
const TOAST_CLASS: Record<ToastLevel, string> = {
  ok: 'text-status-good-fg',
  warn: 'text-status-warn-fg',
  error: 'text-status-bad-fg',
};

// γ-03 · label tooltip mapping for compact-mode Card 2 (parity with columns.ts).
const NQC_TOOLTIP = 'data 45 ngày gần nhất';
const CAMPS_TOOLTIP = 'chiến dịch quảng cáo 45 ngày gần nhất';

function makeRow(
  domain: string,
  enrichment: NormalizedResult | null,
  ads: { advertisers: number; creatives: number },
  commission: CommissionInfo,
  network: string | null,
  netPayout: string,
  minPay: string,
  commissionRate: string,
  enterprise: boolean,
  subscription: boolean,
): EnrichmentRow {
  const tc1 = computeTC1(ads.advertisers, 45);
  const tc2 = computeTC2(enrichment?.trend ?? null);
  const tc3 = computeTC3(commission);
  const tc4 = computeTC4(enterprise, subscription);
  return {
    domain,
    enrichment,
    adsAdvertiserCount: ads.advertisers,
    adsCreativeCount: ads.creatives,
    network,
    netPayout,
    minPay,
    commission: { ...commission, rate: commissionRate },
    enterprise,
    subscription,
    tc1,
    tc2,
    tc3,
    tc4,
    status: deriveStatus({ tc1, tc2, tc3, tc4 }),
  };
}

export function DomainEnrichmentPanel(props: DomainEnrichmentPanelProps): ReactElement {
  const { domain, mode, initialProviderId, writeBack, viewAllHref, initialEnrichment } = props;

  // γ-04 · mount with initialEnrichment ⇒ state=ready; no auto-fetch.
  const [state, setState] = useState<PanelState>(() =>
    initialEnrichment ? { kind: 'ready', row: initialEnrichment } : { kind: 'idle' },
  );
  const [toast, setToast] = useState<{ level: ToastLevel; text: string } | null>(null);

  // γ-01 · resolve key state: prop wins when set (server-cửa path); otherwise
  // self-probe /api/enrichment/keys/probe on mount.
  const propHasKey = props.hasActiveKey;
  const [probe, setProbe] = useState<ProbeState>(() => ({
    hasActiveKey: propHasKey ?? false,
    keyLast4: props.keyLast4,
    probing: propHasKey === undefined,
  }));

  useEffect(() => {
    if (propHasKey !== undefined) {
      setProbe({ hasActiveKey: propHasKey, keyLast4: props.keyLast4, probing: false });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/enrichment/keys/probe?provider=${encodeURIComponent(initialProviderId)}`);
        const json = (await res.json()) as { ok?: boolean; available?: boolean; keyLast4?: string };
        if (cancelled) return;
        if (res.ok && json?.ok && json.available) {
          setProbe({ hasActiveKey: true, keyLast4: json.keyLast4, probing: false });
        } else {
          setProbe({ hasActiveKey: false, keyLast4: undefined, probing: false });
        }
      } catch {
        if (!cancelled) setProbe({ hasActiveKey: false, keyLast4: undefined, probing: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [propHasKey, props.keyLast4, initialProviderId]);

  const hasActiveKey = probe.hasActiveKey;
  const keyLast4 = probe.keyLast4;

  const fetchAll = useCallback(async () => {
    if (!hasActiveKey) {
      setState({ kind: 'error', message: 'Workspace chưa có enrichment key active.' });
      return;
    }
    if (!domain) {
      setState({ kind: 'error', message: 'Domain rỗng.' });
      return;
    }
    setState({ kind: 'fetching' });
    try {
      const enrichUrl = `/api/enrich/${encodeURIComponent(domain)}?providerId=${initialProviderId}`;
      const [enrichRes, adsRes] = await Promise.all([
        fetch(enrichUrl, { method: 'GET' }),
        callAdsScannerFor(domain),
      ]);

      if (enrichRes.status === 402) {
        setState({ kind: 'error', message: 'Hết credit — LEADER top-up tại /settings/enrichment-providers.' });
        return;
      }
      if (enrichRes.status === 429) {
        const retry = Number(enrichRes.headers.get('retry-after')) || 5;
        setState({ kind: 'error', message: 'Đang bị giới hạn tốc độ · thử lại sau...', retryAfterSec: retry });
        return;
      }
      if (!enrichRes.ok) {
        const body = await enrichRes.json().catch(() => ({}));
        setState({ kind: 'error', message: String(body?.error ?? `HTTP ${enrichRes.status}`) });
        return;
      }

      const enrichJson = await enrichRes.json() as { ok: boolean; provider: string; traffic?: unknown } & Record<string, unknown>;
      // HF-α consumer contract: panel reads .normalized first (kt-traffic-v2-hf-alpha-pipeline-shape.test HF-α-14).
      const normalized = (enrichJson as unknown as { normalized?: NormalizedResult }).normalized
        ?? (enrichJson as unknown as NormalizedResult);

      // HF-δ-01 (K-TRAFFIC-V2-INTAKE-γ): the endpoint returns the FULL EnrichResult
      // wrapper (pipeline.ts:29-55) — `.network` / `.policy` / `.affiliatePageUrl` live
      // on the OUTER wrapper, not on NormalizedResult. Prior code silently dropped them,
      // so cache-hit renders regressed to `—` on the wrapper columns. Extract wrapper
      // fields explicitly and pass verbatim into makeRow. Landed PolicyResult field
      // names are `enterprise` / `subscription` (bool) at affiliate-policy.ts:180-186.
      const wrapper = enrichJson as unknown as {
        network?: { name: string | null; signals: unknown };
        policy?: PolicyResult;
        affiliatePageUrl?: string;
        cached?: boolean;
        fetchedAt?: string;
      };
      const network = wrapper.network?.name ?? null;
      const netPayout = wrapper.policy?.netPayout ?? '';
      const minPay = wrapper.policy?.minPay ?? '';
      const commissionRate = wrapper.policy?.commission?.rate ?? '';
      const enterprise = Boolean(wrapper.policy?.enterprise);
      const subscription = Boolean(wrapper.policy?.subscription);
      const commission: CommissionInfo = {
        type: wrapper.policy?.commission?.type ?? '',
        months: wrapper.policy?.commission?.months ?? null,
      };

      const row = makeRow(
        domain,
        normalized,
        { advertisers: adsRes.advertisers, creatives: adsRes.creatives },
        commission,
        network,
        netPayout,
        minPay,
        commissionRate,
        enterprise,
        subscription,
      );
      setState({ kind: 'ready', row });
    } catch (err) {
      setState({ kind: 'error', message: (err as Error)?.message ?? 'unknown-error' });
    }
  }, [domain, hasActiveKey, initialProviderId]);

  // γ-04 · compact mode CẤM auto-fetch. If initialEnrichment provided, state
  // starts ready; else stays idle until manual Refetch. traffic-full also does
  // not auto-fetch (γ-02 pre-render shell + explicit Fetch button).

  const applyWriteBack = useCallback(async () => {
    if (state.kind !== 'ready' || !writeBack) return;
    setState({ kind: 'writing-back' });
    try {
      const res = await fetch('/api/enrichment/apply-to-offer', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          offerId: writeBack.offerId,
          enrichment: state.row.enrichment,
          applyToNullOnly: true,
          network: state.row.network,
          netPayout: state.row.netPayout,
          minPay: state.row.minPay,
          commissionRate: state.row.commission.rate,
          commissionType: state.row.commission.type,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        setToast({ level: 'error', text: json?.hint ?? json?.error ?? `HTTP ${res.status}` });
        setState({ kind: 'ready', row: state.row });
        return;
      }
      const applied = Array.isArray(json.applied) ? json.applied.length : 0;
      const skipped = Array.isArray(json.skipped) ? json.skipped.length : 0;
      setToast({ level: 'ok', text: `Đã cập nhật ${applied} trường. Bỏ qua ${skipped} trường (đã có giá trị).` });
      setState({ kind: 'ready', row: state.row });
    } catch (err) {
      setToast({ level: 'error', text: (err as Error)?.message ?? 'unknown-error' });
      setState({ kind: 'ready', row: (state as { row: EnrichmentRow }).row });
    }
  }, [state, writeBack]);

  const activeRow: EnrichmentRow | null = state.kind === 'ready' ? state.row : null;
  const columns = useMemo(
    () => ENRICHMENT_COLUMNS.filter((c) => (mode === 'traffic-full' ? c.mode !== 'compact-only' : c.mode === 'both')),
    [mode],
  );

  const header = (
    <div className="flex items-center justify-between gap-2 border-b border-decorative p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="font-medium">Enrichment</span>
        {mode === 'traffic-full' && (
          <select
            className="rounded border border-decorative bg-transparent px-2 py-1 text-xs"
            defaultValue={initialProviderId}
            disabled
          >
            <option value="sitedata-goany">sitedata-goany</option>
          </select>
        )}
        {probe.probing ? (
          <span className="text-xs text-secondary">key ••••…</span>
        ) : hasActiveKey ? (
          <span className="text-xs text-secondary">
            key ••••{keyLast4 ?? '????'}
          </span>
        ) : (
          <a href="/settings/enrichment-providers" className="text-xs text-link hover:underline">
            Yêu cầu key
          </a>
        )}
      </div>
      <div className="flex items-center gap-2">
        {state.kind !== 'fetching' && (
          <button
            type="button"
            className="rounded bg-action-primary px-3 py-1 text-xs text-on-solid disabled:opacity-50"
            onClick={fetchAll}
            disabled={!hasActiveKey || probe.probing}
          >
            {state.kind === 'idle' ? 'Fetch' : 'Refetch'}
          </button>
        )}
        {state.kind === 'fetching' && <span className="text-xs text-secondary">Fetching…</span>}
      </div>
    </div>
  );

  if (mode === 'traffic-full') {
    // γ-02 · pre-render 17-col shell always. Row body renders real data when
    // state=ready, else placeholder — · error banner surfaces above table.
    return (
      <div className="rounded-lg border border-decorative">
        {header}
        {state.kind === 'error' && (
          <div className="border-b border-decorative bg-status-bad-fg/5 px-3 py-2 text-xs text-status-bad-fg">
            {state.message}
            {state.retryAfterSec ? ` (${state.retryAfterSec}s)` : null}
            <button className="ml-3 underline" onClick={fetchAll}>Thử lại</button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className="border-b border-decorative px-2 py-1 text-left font-medium" style={{ width: c.widthPx }}>
                    {c.tooltip ? <abbr title={c.tooltip} className="cursor-help no-underline">{c.label}</abbr> : c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {columns.map((c) => (
                  <td key={c.key} className="border-b border-decorative px-2 py-1" style={{ textAlign: c.align ?? 'left' }}>
                    {activeRow ? c.render(activeRow) : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {toast && <div className={'px-3 py-2 text-xs ' + TOAST_CLASS[toast.level]}>{toast.text}</div>}
      </div>
    );
  }

  // profile-compact-2-cards · K-AOD-γ 2026-09-14 · restyled per spec:352-403 ·
  // Card 1 = Affiliate Program (Network·Commission·Payout Terms·Min Pay·NQC·CAMPs).
  // Card 2 = Traffic + Keyword + Register Link (Traffic 3mo·Top 3 Country·Top 3
  // Keyword·Category·Register Link). 4 TC chips ALWAYS rendered (met = check +
  // green class · unmet = mute). Endpoints/state machine unchanged (§3.1 lock).
  const row = activeRow;
  const monthlyVisits = row?.enrichment?.metrics?.monthlyVisits ?? null;
  const monthlyTrend = row?.enrichment?.extended?.monthlyTrend ?? {};
  const trendBars = Object.entries(monthlyTrend)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(-3);
  const topCountries = (row?.enrichment?.extended?.topCountries ?? []).slice(0, 3);
  const topKeywords = (row?.enrichment?.extended?.topKeywords ?? []).slice(0, 3);
  const category = row?.enrichment?.metrics?.category ?? null;
  const linkTarget = viewAllHref ?? '';
  const registerLinkHref = row?.network ? (getRegisterLink(row.network, row.domain) || '') : '';

  const anyTargetFieldPresent = row
    ? [row.enrichment?.metrics?.monthlyVisits, row.network, row.netPayout, row.minPay, row.commission.rate].some((v) => v != null && v !== '' && Number.isFinite(Number(v)))
    : false;

  // Spec header (§3.1 · spec:353-358): h2 with travel_explore glyph INSIDE the
  // h2 (γ-03-08 test reads textContent = "travel_exploreQuét Thông Tin Dự Án").
  // Refetch label always when hasActiveKey — compact mounts ready via
  // initialEnrichment (HF-γ-04) or waits idle for manual click.
  const compactHeader = (
    <div className="aod-enrich-head">
      <h2 className="aod-enrich-title">
        <MSIcon name="travel_explore" size={17} className="aod-enrich-title__icon" />Quét Thông Tin Dự Án
      </h2>
      <div className="aod-enrich-head__right">
        {probe.probing ? (
          <span className="aod-keypill" aria-live="polite">key ••••…</span>
        ) : hasActiveKey ? (
          <span className="aod-keypill">key ••••{keyLast4 ?? '????'}</span>
        ) : (
          <a href="/settings/enrichment-providers" className="aod-link">Yêu cầu key</a>
        )}
        {state.kind !== 'fetching' && (
          <button
            type="button"
            className="aod-btn-primary aod-btn-primary--h32"
            onClick={fetchAll}
            disabled={!hasActiveKey || probe.probing}
          >
            <MSIcon name="refresh" size={13} />
            {state.kind === 'idle' ? 'Fetch' : 'Refetch'}
          </button>
        )}
        {state.kind === 'fetching' && <span className="aod-em">Fetching…</span>}
      </div>
    </div>
  );

  const tcRow = (
    <div className="aod-enrich-tc">
      <div className="aod-enrich-tc__label">
        <MSIcon name="checklist" size={11} className="aod-enrich-tc__glyph" /> Tiêu chí đánh giá
      </div>
      <div className="aod-enrich-tc__chips">
        <span className={row?.tc1 ? 'aod-tc aod-tc--met' : 'aod-tc'} title="Nhà Quảng Cáo trong 45 ngày">
          {row?.tc1 && <MSIcon name="check" size={11} />} TC1 (NQC)
        </span>
        <span className={row?.tc2 ? 'aod-tc aod-tc--met' : 'aod-tc'} title="Traffic đang tăng qua 3 tháng">
          {row?.tc2 && <MSIcon name="check" size={11} />} TC2 (TREND)
        </span>
        <span className={row?.tc3 ? 'aod-tc aod-tc--met' : 'aod-tc'} title="Lifetime hoặc recurring ≥ 6 tháng">
          {row?.tc3 && <MSIcon name="check" size={11} />} TC3 (Recurring/Subscription)
        </span>
        <span className={row?.tc4 ? 'aod-tc aod-tc--met' : 'aod-tc'} title="Enterprise/Team plan hoặc subscription physical">
          {row?.tc4 && <MSIcon name="check" size={11} />} TC4 (Enterprise/Team)
        </span>
      </div>
    </div>
  );

  return (
    <div className="aod-enrich-panel" data-mode="profile-compact-2-cards">
      {compactHeader}
      {state.kind === 'error' && (
        <div className="aod-enrich-err">
          {state.message}
          {state.retryAfterSec ? ` (${state.retryAfterSec}s)` : null}
          <button type="button" className="aod-link aod-enrich-err__retry" onClick={fetchAll}>Thử lại</button>
        </div>
      )}
      <div className="aod-enrich-body">
        <div className="aod-enrich-card">
          <div className="aod-enrich-card__head">
            <span className="aod-enrich-card__icon"><MSIcon name="handshake" size={14} /></span>
            <span className="aod-enrich-card__title">Affiliate Program</span>
          </div>
          <dl className="aod-enrich-dl">
            <div className="aod-enrich-dl__row">
              <dt>Network</dt>
              <dd>{row?.network ?? '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Commission</dt>
              <dd>{row?.commission.rate || '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Payout Terms</dt>
              <dd>{row?.netPayout || '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Min Pay</dt>
              <dd>{row?.minPay || '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt><abbr title={NQC_TOOLTIP} className="aod-abbr">NQC</abbr></dt>
              <dd>{row?.adsAdvertiserCount ?? '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt><abbr title={CAMPS_TOOLTIP} className="aod-abbr">CAMPs</abbr></dt>
              <dd>{row?.adsCreativeCount ?? '—'}</dd>
            </div>
          </dl>
        </div>
        <div className="aod-enrich-card">
          <div className="aod-enrich-card__head">
            <span className="aod-enrich-card__icon"><MSIcon name="monitoring" size={14} /></span>
            <span className="aod-enrich-card__title">Traffic + Keyword + Register Link</span>
          </div>
          <dl className="aod-enrich-dl">
            <div className="aod-enrich-dl__row">
              <dt>Traffic (3 tháng)</dt>
              <dd className="aod-enrich-traffic">
                <span>{fmtNumber(monthlyVisits)}</span>
                <span aria-hidden className="aod-enrich-trend">
                  {trendBars.map(([k, v]) => (
                    <span key={k} className="aod-enrich-trend__bar" style={{ height: Math.max(2, Math.min(12, Number(v) / 100000)) }} />
                  ))}
                </span>
              </dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Top 3 country</dt>
              <dd>{topCountries.map((c) => c.code).join(' · ') || '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Top 3 keyword</dt>
              <dd className="aod-enrich-kw">{topKeywords.map((k) => k.keyword).join(' · ') || '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Category</dt>
              <dd>{category ?? '—'}</dd>
            </div>
            <div className="aod-enrich-dl__row">
              <dt>Register Link</dt>
              <dd>
                {registerLinkHref ? (
                  <a className="aod-link" href={registerLinkHref} target="_blank" rel="noreferrer">Mở →</a>
                ) : '—'}
              </dd>
            </div>
          </dl>
          {tcRow}
        </div>
      </div>
      {writeBack && (
        <div className="aod-enrich-foot">
          {linkTarget && (
            <a href={linkTarget} className="aod-link aod-enrich-foot__link">
              <MSIcon name="arrow_forward" size={12} /> Traffic Analysis
            </a>
          )}
          <button
            type="button"
            className={anyTargetFieldPresent && state.kind === 'ready' ? 'aod-btn-primary aod-btn-primary--h32' : 'aod-btn-primary aod-btn-primary--h32 aod-btn-primary--disabled'}
            onClick={applyWriteBack}
            disabled={state.kind !== 'ready' || anyTargetFieldPresent === false}
            title={anyTargetFieldPresent === false ? 'Chưa có dữ liệu enrichment để áp dụng' : undefined}
          >
            {state.kind === 'writing-back' ? 'Đang áp dụng…' : 'Áp vào Offer'}
          </button>
        </div>
      )}
      {toast && <div className={'aod-enrich-toast ' + TOAST_CLASS[toast.level]}>{toast.text}</div>}
    </div>
  );
}
