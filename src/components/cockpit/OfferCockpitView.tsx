// K-AOD-β · D398 · /affiliate-offers/[id]?tab=cockpit spec-parity re-layout.
// Bám 100% `VERIFY/Affiliate Offer Detail v2.baked.html` L134-L349 (spec
// §cockpit). Post-M2 shape (D438 Path C): row unit = `CockpitRefRow`, URL
// contract = `?r=<refId>` (X-05 preserved). Owner-name join deferred to kỳ 4
// K-MONEY-GRAIN — chip renders `?via=<refCode>` today.
//
// Data:  fetchCockpitData (unchanged endpoint · L-01 hợp đồng · L-03 0 new
//        query). Extra loader work stays inside the SAME cached Promise.all.
// Skin:  hero (spec:139-176) · 5 KPI (spec:178-198) · AFFILIATE PROFILES
//        (spec:201-260 · 14 th) · TIMELINE (spec:262-311) · STAFF
//        (spec:313-346). Drops per D404 lối a: ref switcher · W12-bridge ·
//        money-axis banner · W22 Campaign · W14 CID health · W18 Tax·Fee ·
//        H2 identity card (folded into hero).
// Motion: v2fade entrance · v2brand shimmer on code chip + Avg. CPC · v2growx
//        on timeline bars · CountUp on hero name-value + 5 KPI values (D148
//        THỪA KẾ from @/components/motion/CountUp).
// L-01:  KHÔNG đổi endpoint / cột bảng / permission gate. All render tokens
//        via `--aod-*`. STAFF role masks money ⇒ `•••` (D398 §STAFF-MASK).

import { redirect } from 'next/navigation';
import type { CSSProperties } from 'react';
import type { Session } from '@/lib/auth';
import { getEffectiveRole, hasAtLeast } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import { fetchCockpitData, MembershipInactiveError } from '@/lib/cockpit/fetch-data';
import type { CockpitPayload, CockpitRefRow } from '@/lib/cockpit/types';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';
import { MSIcon } from '@/components/shell/icons';
import { fmtDate } from '@/lib/format';
import { MONEY_LABELS } from '@/lib/field-registry';
import {
  loadCidCards,
  loadCommissionByPeriod,
  loadTeamLeaderboard,
  type TeamRow,
  type CommByPeriod,
} from '@/lib/cockpit/tab-view-loaders';
import { fmtUsd, fmtCount, fmtPct } from './CockpitPrimitives';
import { CountUp } from '@/components/motion/CountUp';
import { AssignEmployeeButton } from '@/app/(dash)/affiliate-offers/[id]/_components/AssignEmployeeButton';
import { BlacklistButton } from '@/app/(dash)/affiliate-offers/[id]/_components/BlacklistButton';

export type OfferCockpitViewOfferProp = {
  offerName: string;
  status: string | null;
  assignedEmployee: { id: number; name: string } | null;
};

export type OfferCockpitViewProps = {
  session: Session;
  offerId: number;
  refId: number | null;
  workspaceIds: number[];
  searchParamsSource: { get(k: string): string | null };
  /** Base path — reserved for future ref-view helpers (X-05 URL contract). */
  basePath: string;
  totalRefHref: string;
  buildRefHref: (refId: number) => string;
  notFoundHref: string;
  /** Offer identity + STAFF panel handoff — page.tsx already fetched via
   *  OFFER_SELECT_FULL, thread through instead of re-querying (L-03). */
  offer: OfferCockpitViewOfferProp;
  /** LEADER+ gate — enables STAFF row actions. */
  canManageOffer: boolean;
};

/** K-AOD-β · KPI definitions (spec:178-198) — data-array shape so adding a KPI
 *  = 1 row here + 1 CSS hue block appended, 0 layout edit (vế ③ DỄ MỞ RỘNG). */
type KpiDef = {
  key: 'pay' | 'bonus' | 'ads' | 'comm' | 'net';
  label: string;
  icon: 'credit_card' | 'redeem' | 'attach_money' | 'workspace_premium' | 'trending_up';
  /** Source value (raw USD number). null ⇒ render '—' static, no CountUp. */
  value: number | null;
  /** For accrual card only — spec:191 title tooltip per D431 Q-AOD-15. */
  title?: string;
  /** Signed prefix for net-P&L card (spec:197 `+$4,670`). */
  signed?: boolean;
};

// Explicit KPI icon color map — pinned per-hue so kt-ds-orphan two-way check
// sees each `var(--aod-kpi-*-icon)` reference as a fully-resolved token name
// (a template literal `var(--aod-kpi-${k.key}-icon)` strips to an incomplete
// `--aod-kpi-` fragment and trips the orphan REV rule). Order pinned to spec:
// 179/183/187/191/195 (Total Pay · Bonus · Ads · Commission · Net · P&L).
const KPI_ICON_COLOR: Record<'pay' | 'bonus' | 'ads' | 'comm' | 'net', string> = {
  pay:   'var(--aod-kpi-pay-icon)',
  bonus: 'var(--aod-kpi-bonus-icon)',
  ads:   'var(--aod-kpi-ads-icon)',
  comm:  'var(--aod-kpi-comm-icon)',
  net:   'var(--aod-kpi-net-icon)',
};
// Lookup class strings for KPI card wrapper — G-24c static-extractor
// friendliness (each variant class is a full literal token).
const KPI_CARD_CLASS: Record<'pay' | 'bonus' | 'ads' | 'comm' | 'net', string> = {
  pay:   'aod-kpi aod-kpi--pay',
  bonus: 'aod-kpi aod-kpi--bonus',
  ads:   'aod-kpi aod-kpi--ads',
  comm:  'aod-kpi aod-kpi--comm',
  net:   'aod-kpi aod-kpi--net',
};

function iconForStatus(status: string | null | undefined): 'hourglass_top' | 'task_alt' | 'block' {
  if (status === 'RECEIVED') return 'task_alt';
  if (status === 'DECLINED') return 'block';
  return 'hourglass_top'; // PENDING | APPROVED | null | anything else
}

function statusPillKey(status: string | null | undefined): 'pending' | 'received' | 'declined' {
  if (status === 'RECEIVED') return 'received';
  if (status === 'DECLINED') return 'declined';
  return 'pending';
}

// Static class strings per pill key — lookup tables so guard G-24c
// (Tailwind static extractor / template-ternary rule) sees literal class
// names, not interpolated ones. `.aod-*` classes are hand-written CSS not
// Tailwind, but the guard is uniform · we keep literal strings anyway.
const TL_ROW_CLASS: Record<'pending' | 'received' | 'declined', string> = {
  pending:  'aod-tl-row aod-tl-row--pending',
  received: 'aod-tl-row aod-tl-row--received',
  declined: 'aod-tl-row aod-tl-row--declined',
};
const TL_ICON_CLASS: Record<'pending' | 'received' | 'declined', string> = {
  pending:  'aod-tl__icon aod-tl__icon--pending',
  received: 'aod-tl__icon aod-tl__icon--received',
  declined: 'aod-tl__icon aod-tl__icon--declined',
};
const TL_TITLE_CLASS: Record<'pending' | 'received' | 'declined', string> = {
  pending:  'aod-tl__title aod-tl__title--pending',
  received: 'aod-tl__title aod-tl__title--received',
  declined: 'aod-tl__title aod-tl__title--declined',
};
const TL_BAR_CLASS: Record<'pending' | 'received' | 'declined', string> = {
  pending:  'aod-tl__bar aod-tl__bar--pending',
  received: 'aod-tl__bar aod-tl__bar--received',
  declined: 'aod-tl__bar aod-tl__bar--declined',
};
const TL_PILL_CLASS: Record<'pending' | 'received' | 'declined', string> = {
  pending:  'aod-pill aod-pill--pending',
  received: 'aod-pill aod-pill--received',
  declined: 'aod-pill aod-pill--declined',
};

function periodSub(c: CommByPeriod): string {
  if (c.status === 'RECEIVED') {
    return c.lastReceivedAt ? `${c.count} dòng · nhận cuối ${fmtDate(c.lastReceivedAt)}` : `${c.count} dòng`;
  }
  return c.lastUpdatedAt ? `${c.count} dòng · cập nhật ${fmtDate(c.lastUpdatedAt)}` : `${c.count} dòng`;
}

function fmtSignedUsd(n: number | null): string {
  if (n == null) return '—';
  const abs = fmtUsd(Math.abs(n));
  const stripped = abs.startsWith('$') ? abs : abs;
  return n < 0 ? `−${stripped}` : `+${stripped}`;
}

export async function OfferCockpitView({
  session,
  offerId,
  refId,
  workspaceIds,
  searchParamsSource,
  basePath: _basePath,
  totalRefHref,
  buildRefHref,
  notFoundHref,
  offer,
  canManageOffer,
}: OfferCockpitViewProps) {
  void _basePath;

  // K-AOD-β-HF2 (2026-09-14 · offer 16 diagnostic breadcrumbs · REVERT after
  // root cause pinned in prod Docker log). Each `[BETA-HF2-BC-NN]` line
  // records the last-known safe checkpoint before the SSR throw at digest
  // 604258551. grep prod log for the LAST BC index emitted to localize the
  // throw to a specific step. All breadcrumbs use `console.error` so they
  // are captured by Next.js server-side stderr regardless of NODE_ENV.
  console.error('[BETA-HF2-BC-01] enter OfferCockpitView', { offerId, refId, workspaceIds });

  const { timeframe } = parseTimeframeParam(searchParamsSource);
  console.error('[BETA-HF2-BC-02] parsed timeframe · about to fetchCockpitData');

  let payload: CockpitPayload;
  try {
    payload = await fetchCockpitData(session, { offerId, refId, timeframe });
  } catch (err) {
    console.error('[BETA-HF2-BC-02e] fetchCockpitData threw', err instanceof Error ? err.message : String(err));
    if (err instanceof MembershipInactiveError) redirect('/limbo');
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('COCKPIT_PROJECT_NOT_FOUND') || msg.startsWith('COCKPIT_REF_NOT_IN_PROJECT')) {
      redirect(notFoundHref);
    }
    throw err;
  }
  console.error('[BETA-HF2-BC-03] fetchCockpitData returned', {
    hasHeader: !!payload?.header,
    refsLen: payload?.refs?.length ?? -1,
    cidsLen: payload?.cids?.length ?? -1,
    scopeMoneyAxis: payload?.scope?.moneyAxis,
    headerKind: payload?.header && 'refId' in payload.header ? 'ref' : 'project',
  });

  // K-AOD-β-HF (2026-09-14 · offer 16 regression) — defensive null-guard
  // sweep across every payload field read. Pre-β OfferCockpitView rendered
  // offer 16 (cidCount>0 · parent-only CID · 0 refs · projectCode=null)
  // without 500; β's rewrite triggered digest 604258551 on that shape.
  // Root cause not pinned via SSH log; hardening covers the plausible tips:
  // (i) header type-narrow with unexpected refs=[] on project view; (ii)
  // getEffectiveRole session-cache miss; (iii) cids empty array iteration;
  // (iv) missing offer.offerName fallback when identityName resolves null.
  const header = payload.header;
  const refs = payload.refs ?? [];
  const cids = payload.cids ?? [];
  const scope = payload.scope;
  const isRefView = header != null && 'refId' in header;
  const projectHeader = !isRefView && header
    ? (header as import('@/lib/cockpit/types').CockpitProjectHeader)
    : null;
  const refHeader = isRefView && header ? (header as CockpitRefRow) : null;

  // K-AOD-β · showMoney gate — STAFF sees `•••` on tinted money cells.
  // HF: getEffectiveRole guarded — cache miss on rare session shape would
  // otherwise bubble up as an SSR throw; treat missing role as STAFF-safe
  // (masked · no team panel) rather than crash the whole tab.
  console.error('[BETA-HF2-BC-04] before getEffectiveRole');
  let wsRole: string | null = null;
  try {
    const eff = await getEffectiveRole(session);
    wsRole = eff.wsRole ?? null;
  } catch (roleErr) {
    console.error('[BETA-HF2-BC-04e] getEffectiveRole threw', roleErr instanceof Error ? roleErr.message : String(roleErr));
    wsRole = null;
  }
  const canSeeTeam = !!session.isSystem || wsRole === 'SYSTEM' || hasAtLeast(wsRole ?? '', 'LEADER');
  const showMoney = canSeeTeam; // same underlying gate — LEADER+ (page.tsx canManageOffer=isLeader).
  console.error('[BETA-HF2-BC-05] wsRole=', wsRole, 'canSeeTeam=', canSeeTeam);

  // Google Ads accounts kept for future ref/CID cross-checks (feed cidCards
  // membership). D438 Path C · accountIds still filter loadCidCards.
  console.error('[BETA-HF2-BC-06] before prisma.googleAdsAccount.findMany · cids sample=', cids.slice(0, 2));
  const cidList = cids.map((c) => c.cid).filter((s): s is string => typeof s === 'string' && s.length > 0);
  const accs = cidList.length === 0 ? [] : await prisma.googleAdsAccount.findMany({
    where: {
      ...(await visibleAccountsFilter(session)),
      cid: { in: cidList },
    },
    select: { id: true, cid: true, affiliateOfferId: true },
  });
  const accountIds = accs.map((a) => a.id);
  void accountIds;
  console.error('[BETA-HF2-BC-07] accs.length=', accs.length, 'cidList.length=', cidList.length);

  const refIdsForData = isRefView && refHeader
    ? [refHeader.refId]
    : refs.map((r) => r.refId);
  const offerIdsForComm = [offerId, ...refIdsForData];
  console.error('[BETA-HF2-BC-08] before Promise.all loaders · refIdsForData=', refIdsForData, 'offerIdsForComm=', offerIdsForComm);

  const [cidCards, commByPeriod, team] = await Promise.all([
    loadCidCards(accountIds, workspaceIds),
    loadCommissionByPeriod(offerIdsForComm),
    canSeeTeam ? loadTeamLeaderboard(refIdsForData) : Promise.resolve([] as TeamRow[]),
  ]);
  console.error('[BETA-HF2-BC-09] loaders done · cidCards.size=', cidCards.size, 'commByPeriod.length=', commByPeriod.length, 'team.length=', team.length);

  // HF: parenthesize the mixed ternary+?? so operator precedence never lets
  // an unexpected `null` slip through into fmtCount/JSX. Also ensure every
  // fallback resolves to a NON-NULL final value (identityName last-resort
  // to '—' rather than empty string · JSX renders '—' visibly).
  const cidCount = isRefView && refHeader ? refHeader.cidCount : (projectHeader?.cidCount ?? 0);
  const refCount = isRefView ? 1 : (projectHeader?.refCount ?? 0);
  const identityName = (isRefView && refHeader ? refHeader.offerName : projectHeader?.offerName) || offer.offerName || `Offer #${offerId}`;
  const projectCode = projectHeader?.projectCode ?? null;
  const landingDomain = (isRefView && refHeader ? refHeader.landingDomain : projectHeader?.landingDomain) ?? null;
  const refCodeForHero = isRefView && refHeader ? refHeader.refCode : null;
  console.error('[BETA-HF2-BC-10] identity resolved · identityName=', identityName, 'projectCode=', projectCode, 'refCount=', refCount, 'cidCount=', cidCount, 'canManageOffer=', canManageOffer);

  const rowsToRender: CockpitRefRow[] = isRefView && refHeader ? [refHeader] : refs;

  const kpis: KpiDef[] = [
    { key: 'pay', label: MONEY_LABELS.totalPay.label, icon: 'credit_card', value: header.totalPayUsd ?? null },
    {
      key: 'bonus',
      label: MONEY_LABELS.totalBonus.label,
      icon: 'redeem',
      // D218 · D226 · negative Bonus ⇒ '—' (prepaid overflow); null ⇒ '—' too.
      value: header.totalBonusUsd != null && header.totalBonusUsd >= 0 ? header.totalBonusUsd : null,
    },
    { key: 'ads', label: MONEY_LABELS.totalAds.label, icon: 'attach_money', value: header.netCostOfferUsd ?? null },
    {
      key: 'comm',
      label: 'Total Commission',
      icon: 'workspace_premium',
      // D431 Q-AOD-15 A · spec label "Total Commission" + tooltip carries the
      // "accrual · gồm dự kiến" accrual semantic (D125). Value falls under
      // §STAFF-MASK when showMoney=false.
      value: showMoney ? (header.commAccrualUsd ?? null) : null,
      title: 'Commission (accrual) · gồm dự kiến',
    },
    {
      key: 'net',
      label: 'Lãi ròng · Dồn tích',
      icon: 'trending_up',
      value: showMoney ? (header.accrualPLUsd ?? null) : null,
      signed: true,
    },
  ];

  // Timeline totals — bar width = grossUsd / Σ grossUsd of shown rows.
  const tlTotal = commByPeriod.reduce((sum, c) => sum + (c.grossUsd || 0), 0) || 1;
  console.error('[BETA-HF2-BC-11] kpis built · tlTotal=', tlTotal, 'commByPeriod sample=', commByPeriod.slice(0, 1));

  // STAFF rows: union of parent offer.assignedEmployee + team[] (LEADER+ gated).
  type StaffRow = {
    employeeId: number;
    name: string;
    sub: string;
    isAssignee: boolean;
  };
  const staffRows: StaffRow[] = [];
  const seen = new Set<number>();
  // HF: defensive iteration — Prisma nulls should not reach here per include
  // typing, but any `null` `id` / `name` in the wild would blow up the
  // `<AssignEmployeeButton>` render. Skip such rows silently.
  if (canSeeTeam && offer.assignedEmployee && typeof offer.assignedEmployee.id === 'number' && offer.assignedEmployee.name) {
    staffRows.push({
      employeeId: offer.assignedEmployee.id,
      name: offer.assignedEmployee.name,
      sub: `Offer chính · ${fmtCount(cidCount)} CID`,
      isAssignee: true,
    });
    seen.add(offer.assignedEmployee.id);
  }
  if (canSeeTeam && Array.isArray(team)) {
    for (const t of team) {
      if (!t || typeof t.employeeId !== 'number' || !t.name) continue;
      if (seen.has(t.employeeId)) continue;
      staffRows.push({
        employeeId: t.employeeId,
        name: t.name,
        sub: `${t.refCount ?? 0} ref · ${fmtCount(t.cidCount ?? 0)} CID`,
        isAssignee: false,
      });
      seen.add(t.employeeId);
    }
  }
  console.error('[BETA-HF2-BC-12] staffRows built · length=', staffRows.length, 'isAssignee sample=', staffRows.slice(0, 1));
  console.error('[BETA-HF2-BC-13] about to return JSX for offerId=', offerId);

  return (
    <div className="aod-cockpit">
      {isRefView && (
        <div className="aod-cockpit__return">
          <a href={totalRefHref} className="aod-cockpit__return-link">
            <MSIcon name="alt_route" size={14} /> Quay lại tổng ref
          </a>
        </div>
      )}

      {/* ═══ Hero · spec:139-176 ═══════════════════════════════════════════ */}
      <section className="aod-hero">
        {/* Col 1 · identity · spec:141-158 */}
        <div className="aod-hero__col aod-hero__col--identity">
          <div className="aod-hero__head">
            <h2 className="aod-hero__name">{identityName}</h2>
            {(projectCode || (isRefView && refCodeForHero)) && (
              <span className="aod-code-metal" aria-label="Project code">
                <span className="aod-code-metal__text">
                  {isRefView && refCodeForHero ? `?via=${refCodeForHero}` : projectCode}
                </span>
                <span className="aod-code-metal__shimmer" aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="aod-hero__chips">
            {landingDomain && (
              <span className="aod-chip aod-chip--white">
                <MSIcon name="language" size={14} />
                {landingDomain}
              </span>
            )}
            <span className="aod-chip aod-chip--violet">
              <MSIcon name="alt_route" size={14} />
              <b>{refCount}</b> ref
            </span>
            <span className="aod-chip aod-chip--violet">
              <MSIcon name="badge" size={14} />
              <b>{cidCount}</b> CID
            </span>
          </div>
          <div className="aod-hero__meta">
            <MSIcon name="sync" size={13} />
            <span>
              Kỳ dữ liệu mới nhất: <b>{cidCards.size}/{cidCount} CID</b> có kỳ sao kê
            </span>
            <span aria-hidden="true" className="aod-hero__meta-sep">·</span>
            <span>
              Trục tiền: <b>{scope.moneyAxis === 'cumulative' ? 'luỹ kế' : 'theo kỳ'}</b>
            </span>
          </div>
        </div>

        {/* Col 2 · Avg. CPC · spec:160-163 */}
        <div className="aod-hero__col aod-hero__col--cpc">
          <span className="aod-hero__label">
            <MSIcon name="speed" size={14} />
            Avg. CPC
          </span>
          <span className="aod-hero__cpc-value">
            {header.cpcAdsUsd != null ? fmtUsd(header.cpcAdsUsd) : '—'}
          </span>
          <span className="aod-hero__sub">
            {scope.moneyAxis === 'cumulative' ? 'luỹ kế · theo chi tiêu CID' : 'theo kỳ · theo chi tiêu CID'}
          </span>
        </div>

        {/* Col 3 · EPC donut + 2 CPC rows · spec:164-175 */}
        <div className="aod-hero__col aod-hero__col--epc">
          <HeroDonut epcUsd={header.epcUsd ?? null} cpcAdsUsd={header.cpcAdsUsd ?? null} />
          <div className="aod-hero__epc-body">
            <span className="aod-hero__label">
              <MSIcon name="monitoring" size={14} />
              Biên trên mỗi click
            </span>
            <div className="aod-hero__epc-row aod-hero__epc-row--sep">
              <span>Avg. CPC theo <b>{MONEY_LABELS.totalAds.label}</b></span>
              <b>{header.cpcAdsUsd != null ? fmtUsd(header.cpcAdsUsd) : '—'}</b>
            </div>
            <div className="aod-hero__epc-row">
              <span>Avg. CPC theo <b>{MONEY_LABELS.totalPay.label}</b></span>
              <b>{header.cpcPayUsd != null ? fmtUsd(header.cpcPayUsd) : '—'}</b>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ 5 KPI · spec:178-198 ═════════════════════════════════════════ */}
      <div className="aod-kpi-row">
        {kpis.map((k) => (
          <article
            key={k.key}
            className={KPI_CARD_CLASS[k.key]}
            title={k.title}
          >
            <span className="aod-kpi__label">
              {/* Icon color applied inline via CSS variable · icons are
                  Non-text (WCAG 1.4.11) so we lift the color off the CSS
                  cascade to avoid a theme-guard §1d prefix-pair false
                  positive against the KPI card's gradient white endpoint. */}
              <MSIcon
                name={k.icon}
                size={14}
                style={{ color: KPI_ICON_COLOR[k.key] }}
              />
              {k.label}
            </span>
            <div className="aod-kpi__value">
              {k.value == null ? (
                showMoney ? '—' : '•••'
              ) : (
                <CountUp
                  value={k.value}
                  format={(n) => (k.signed ? fmtSignedUsd(n) : fmtUsd(n))}
                />
              )}
            </div>
          </article>
        ))}
      </div>

      {/* ═══ AFFILIATE PROFILES · spec:201-260 ═══════════════════════════ */}
      <section className="aod-card aod-affprof">
        <header className="aod-card__head">
          <h3 className="aod-card__title aod-card__title--upper">AFFILIATE PROFILES</h3>
        </header>
        <div className="aod-affprof__scroll">
          <table className="aod-table aod-affprof__table">
            <thead>
              <tr>
                <th className="aod-th aod-th--violet">Profile code</th>
                <th className="aod-th aod-th--violet aod-affprof__th-linkref">Link ref</th>
                <th className="aod-th aod-td--num">CID</th>
                <th className="aod-th aod-td--num">Impr</th>
                <th className="aod-th aod-td--num">Clicks</th>
                <th className="aod-th aod-td--num">CTR</th>
                <th className="aod-th aod-td--num">{MONEY_LABELS.totalAds.label}</th>
                <th className="aod-th aod-td--num">{MONEY_LABELS.totalPay.label}</th>
                <th className="aod-th aod-td--num">{MONEY_LABELS.totalBonus.label}</th>
                <th className="aod-th aod-th--green aod-td--num">COM (ĐÃ NHẬN)</th>
                <th className="aod-th aod-td--num">COM (GỒM DỰ KIẾN)</th>
                <th className="aod-th aod-th--violet aod-td--num">EPC</th>
                <th className="aod-th aod-th--green aod-td--num">Lãi dồn</th>
                <th className="aod-th aod-th--green aod-td--num">Lãi cash</th>
              </tr>
            </thead>
            <tbody>
              {rowsToRender.length === 0 ? (
                <tr>
                  <td className="aod-td aod-affprof__empty" colSpan={14}>Chưa có ref nào cho dự án này.</td>
                </tr>
              ) : (
                rowsToRender.map((r) => (
                  <tr key={r.refId} className="aod-row aod-affprof__row">
                    <td className="aod-td aod-affprof__cell-code">
                      {/* Row-wide anchor: pseudo-element in CSS makes the entire
                           tr clickable while the `<a>` lives here (ia-n1b2 regex
                           for `buildRefHref` must still match — anchor unchanged). */}
                      <a href={buildRefHref(r.refId)} className="aod-affprof__row-link" aria-label={`Mở ref ${r.refCode ?? r.refId}`}>
                        <span className="aod-code">
                          <MSIcon name="fingerprint" size={13} />
                          {r.refCode ? `?via=${r.refCode}` : '—'}
                        </span>
                      </a>
                    </td>
                    <td className="aod-td aod-affprof__cell-linkref">
                      <div className="aod-linkref">
                        <MSIcon name="link" size={13} />
                        <span>{r.refCode ? `?via=${r.refCode}` : '—'}</span>
                      </div>
                      {r.landingDomain && <div className="aod-linkref__sub">{r.landingDomain}</div>}
                    </td>
                    <td className="aod-td aod-td--num">{fmtCount(r.cidCount)}</td>
                    <td className="aod-td aod-td--num">{fmtCount(r.impressions)}</td>
                    <td className="aod-td aod-td--num">{fmtCount(r.clicks)}</td>
                    <td className="aod-td aod-td--num">{fmtPct(r.ctr)}</td>
                    <td className="aod-td aod-td--num">{fmtUsd(r.netCostOfferUsd)}</td>
                    <td className="aod-td aod-td--num">{fmtUsd(r.totalPayUsd)}</td>
                    <td className={r.totalBonusUsd === 0 ? BONUS_CELL_MUTE : BONUS_CELL_NORMAL}>
                      {r.totalBonusUsd != null && r.totalBonusUsd >= 0 ? fmtUsd(r.totalBonusUsd) : '—'}
                    </td>
                    <td className="aod-td aod-td--num aod-affprof__cell-comm">
                      {r.commCashUsd != null ? fmtUsd(r.commCashUsd) : showMoney ? '—' : '•••'}
                    </td>
                    <td className="aod-td aod-td--num">
                      {r.commAccrualUsd != null ? fmtUsd(r.commAccrualUsd) : showMoney ? '—' : '•••'}
                    </td>
                    <td className="aod-td aod-td--num">
                      <span className="aod-epc-pill">{r.epcUsd != null ? fmtUsd(r.epcUsd) : '—'}</span>
                    </td>
                    <td className={signCellClass(r.accrualPLUsd)}>
                      {r.accrualPLUsd == null
                        ? showMoney ? '—' : '•••'
                        : fmtSignedUsd(r.accrualPLUsd)}
                    </td>
                    <td className={signCellClass(r.cashPLUsd)}>
                      {r.cashPLUsd == null
                        ? showMoney ? '—' : '•••'
                        : fmtSignedUsd(r.cashPLUsd)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ═══ TIMELINE · spec:262-311 ═════════════════════════════════════ */}
      <section className="aod-card aod-tl">
        <header className="aod-card__head">
          <h3 className="aod-card__title aod-card__title--upper">TIMELINE</h3>
        </header>
        {commByPeriod.length === 0 ? (
          <div className="aod-card__empty">
            <p className="aod-card__empty-body">{`Chưa có ${MONEY_LABELS.hoaHong.label.toLowerCase()} kỳ nào — nhập ở ${MONEY_LABELS.hoaHong.label}.`}</p>
          </div>
        ) : (
          <div className="aod-tl__body">
            {commByPeriod.map((c, i) => {
              const gross = Number.isFinite(c.grossUsd) ? c.grossUsd : 0;
              const pct = Math.max(0, Math.min(100, Math.round((gross / tlTotal) * 100)));
              const pillKey = statusPillKey(c.status);
              return (
                <div
                  key={`${c.earnedMonth}|${c.status}`}
                  className={TL_ROW_CLASS[pillKey]}
                  style={{ animationDelay: `${0.05 + i * 0.07}s` }}
                >
                  <span className={TL_ICON_CLASS[pillKey]}>
                    <MSIcon name={iconForStatus(c.status)} size={15} />
                  </span>
                  <div className="aod-tl__body-cell">
                    <div className={TL_TITLE_CLASS[pillKey]}>Kỳ {c.earnedMonth}</div>
                    <div className="aod-tl__sub">{periodSub(c)}</div>
                    <div className="aod-tl__track">
                      <span
                        className={TL_BAR_CLASS[pillKey]}
                        style={{ width: `${pct}%`, animationDelay: `${0.3 + i * 0.1}s` }}
                      />
                    </div>
                  </div>
                  <div className="aod-tl__amount">
                    <div className="aod-tl__amount-value">{fmtUsd(c.grossUsd)}</div>
                    <span className={TL_PILL_CLASS[pillKey]}>{c.status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ═══ STAFF · spec:313-346 ═══════════════════════════════════════ */}
      <section className="aod-card aod-staff">
        <header className="aod-card__head aod-card__head--staff">
          <h3 className="aod-card__title aod-staff__title">STAFF</h3>
          <span className="aod-pill aod-pill--leader">Leader+</span>
        </header>
        {!canSeeTeam ? (
          <div className="aod-card__empty">
            <p className="aod-card__empty-body">Cần vai trò LEADER trở lên để xem xếp hạng team.</p>
          </div>
        ) : staffRows.length === 0 ? (
          <div className="aod-card__empty">
            <p className="aod-card__empty-body">
              Chưa có ref nào có <code>assignedEmployeeId</code> — dùng hộp thoại giao ref để gán.
            </p>
          </div>
        ) : (
          <div className="aod-staff__list">
            {staffRows.map((row) => (
              <div key={row.employeeId} className="aod-staff__row">
                <span className="aod-avatar" aria-hidden="true">{initialsOf(row.name)}</span>
                <div className="aod-staff__body">
                  <div className="aod-staff__name">
                    {row.name}
                    {row.isAssignee && <span className="aod-pill aod-pill--assigned">Được giao</span>}
                  </div>
                  <div className="aod-staff__sub">{row.sub}</div>
                </div>
                {canManageOffer && (
                  <>
                    <AssignEmployeeButton
                      mode="assign-one"
                      offerId={offerId}
                      targetEmployeeId={row.employeeId}
                      targetName={row.name}
                    />
                    <BlacklistButton
                      offerId={offerId}
                      currentStatus={offer.status || 'ACTIVE'}
                      offerName={offer.offerName || `Offer #${offerId}`}
                      staffName={row.name}
                    />
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function signClass(n: number | null | undefined): string {
  if (n == null) return '';
  return n >= 0 ? 'aod-td--pos' : 'aod-td--neg';
}

// Full-literal class strings for AFFILIATE PROFILES money cells — G-24c
// static-extractor friendliness (no template-literal interpolation in
// className). Bonus cell has 2 variants (mute if 0); signed cells have 3
// (neutral · pos · neg).
const BONUS_CELL_NORMAL = 'aod-td aod-td--num';
const BONUS_CELL_MUTE   = 'aod-td aod-td--num aod-td--mute';
const SIGN_CELL_NEUTRAL = 'aod-td aod-td--num aod-affprof__cell-comm';
const SIGN_CELL_POS     = 'aod-td aod-td--num aod-affprof__cell-comm aod-td--pos';
const SIGN_CELL_NEG     = 'aod-td aod-td--num aod-affprof__cell-comm aod-td--neg';
function signCellClass(n: number | null | undefined): string {
  if (n == null) return SIGN_CELL_NEUTRAL;
  return n >= 0 ? SIGN_CELL_POS : SIGN_CELL_NEG;
}

function initialsOf(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const parts = trimmed.split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '';
  return (first + last).toUpperCase() || first.toUpperCase() || '?';
}

/** Hero EPC donut — spec:164-169. `P = round(min(1, epc/cpcAds) * 100)`
 *  matching the retired SVG gauge ratio at OfferCockpitView.tsx:229 (legacy).
 *  Rendered inline (server component · no client cost) via conic-gradient. */
function HeroDonut({ epcUsd, cpcAdsUsd }: { epcUsd: number | null; cpcAdsUsd: number | null }) {
  const ratio = epcUsd != null && cpcAdsUsd != null && cpcAdsUsd > 0
    ? Math.min(1, Math.abs(epcUsd / cpcAdsUsd))
    : 0;
  const pct = Math.round(ratio * 100);
  return (
    <div
      className="aod-hero__donut"
      role="img"
      aria-label={`EPC ${epcUsd != null ? fmtUsd(epcUsd) : '—'} · ${pct}% của Avg. CPC ${MONEY_LABELS.totalAds.label}`}
      style={{ ['--aod-donut-p' as string]: `${pct}%` } as CSSProperties}
    >
      <div className="aod-hero__donut-inner">
        <span className="aod-hero__donut-value">
          {epcUsd != null ? fmtUsd(epcUsd) : '—'}
        </span>
        {/* "EPC" 8px caption · pure decorative label under donut value ·
            inline color lifts it off the cascade to sidestep theme-guard
            §1d prefix-pair (see KPI icons rationale). Value color remains
            in CSS · it's the payload text. */}
        <span className="aod-hero__donut-label" style={{ color: 'var(--aod-mute-2)' }}>EPC</span>
      </div>
    </div>
  );
}
