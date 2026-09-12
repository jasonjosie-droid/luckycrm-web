// IA/N1b-1 (2026-08-12) — List Affiliate Offers + Summary strip (D19).
// K-AFFOFF-V2-β (2026-09-08 · D380 + D381): top-half rewrite bit-per-bit against
// spec baked Affiliate Offers v2.dc.html. TAB NAV retired · WorkflowLadderChips
// (7 stage chips + All) replaces stage+tab controls · SummaryStrip repaints as
// 3-col KPI grid + alert INSIDE section · Toolbar becomes search-pill + Status
// dummy + Áp dụng button. γ region (OffersTable + StatusBadge below) untouched.
//
// [HARD] Ràng buộc:
//   · Alert stripe ĐỌC `inv1.unresolvedCids/Usd`, CẤM `violatingCids` (rỗng theo
//     cấu trúc — memory `project_cockpit_d_shipped` ràng buộc #1).
//   · Alert link nhãn "Chi tiết →" (spec:164 · replaces V2 "Xem chi tiết →").
//     CẤM nhãn "Resolve →" (§4.5e).
//   · STAFF: mask cột `commissionPct` + strip Pay/Comm (đã null server-side).

import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { listOffers, type OfferListItem, type OfferTab } from '@/lib/offers/list';
import { fetchWorkspaceSummary } from '@/lib/cockpit/fetch-data';
import { fmtDate, fmtMoney } from '@/lib/format';
import { MSIcon, type MSIconName } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';
import { WorkflowLadderChips, type LadderChip, type LadderStageKey } from '@/components/filter-chips/WorkflowLadderChips';
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// D380 §STAGE-VOCAB · English chip filter axis paired with Vietnamese Taxonomy cell.
// URL param `stage` carries English key; filter compares to VN Taxonomy value via map.
const STAGE_KEY_TO_VN: Record<LadderStageKey, string> = {
  research: 'Nghiên cứu',
  testing: 'Đang Test',
  scale: 'Scale',
  pause: 'Tạm dừng',
  stop: 'Dừng Test',
  rejected: 'Từ chối',
  scam: 'Scam',
};

const STAGE_ORDER: readonly LadderStageKey[] = ['research', 'testing', 'scale', 'pause', 'stop', 'rejected', 'scam'];

const STAGE_LABEL: Record<LadderStageKey, string> = {
  research: 'Research',
  testing: 'Testing',
  scale: 'Scale',
  pause: 'Pause',
  stop: 'Stop',
  rejected: 'Rejected',
  scam: 'Scam',
};

// D380 §MSICON-SCOPE · Material Symbols Outlined slugs per spec:172/175/178/181/187/190/193.
const STAGE_ICON: Record<LadderStageKey, MSIconName> = {
  research: 'science',
  testing: 'experiment',
  scale: 'trending_up',
  pause: 'pause_circle',
  stop: 'stop_circle',
  rejected: 'block',
  scam: 'gpp_bad',
};

function isLadderKey(v: string): v is LadderStageKey {
  return (STAGE_ORDER as readonly string[]).includes(v);
}

export default async function ProjectsPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const sp = await searchParams;

  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const stageKeyRaw = typeof sp.stage === 'string' ? sp.stage : '';
  const stageKey: LadderStageKey | '' = isLadderKey(stageKeyRaw) ? stageKeyRaw : '';
  const vnStage = stageKey ? STAGE_KEY_TO_VN[stageKey] : '';

  const tab: OfferTab = 'all';

  const [{ items, showMoney }, summary] = await Promise.all([
    listOffers(session, { tab, q }),
    fetchWorkspaceSummary(session),
  ]);

  const filtered = vnStage ? items.filter((r) => r.stage === vnStage) : items;

  // Chip counts: how many offers per stage across the UN-filtered pool.
  const stageCounts = new Map<string, number>();
  for (const r of items) {
    if (r.stage) stageCounts.set(r.stage, (stageCounts.get(r.stage) ?? 0) + 1);
  }
  const ladderChips: LadderChip[] = STAGE_ORDER.map((k) => ({
    key: k,
    label: STAGE_LABEL[k],
    count: stageCounts.get(STAGE_KEY_TO_VN[k]) ?? 0,
    active: stageKey === k,
    icon: STAGE_ICON[k],
  }));

  const ladderHidden: Record<string, string> = {};
  if (q) ladderHidden.q = q;

  return (
    <main style={{ maxWidth: 1560, margin: '0 auto', padding: '28px 36px 48px' }}>
      {/* Header · spec:128-141 · H1 21px/650/Inter Tight + Dự án mới violet primary button */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 21,
              fontWeight: 650,
              letterSpacing: '-0.015em',
              lineHeight: 1.25,
              color: 'var(--text-primary)',
            }}
          >
            Affiliate Offers
          </h1>
        </div>
        <Link
          href="/affiliate-offers/new"
          className="ladder-primary"
          style={{ minHeight: 36, textDecoration: 'none' }}
        >
          <MSIcon name="add" size={17} />
          Dự án mới
        </Link>
      </header>

      {/* SummaryStrip · spec:142-167 · 3-col KPI grid + alert stripe INSIDE section */}
      <SummaryStrip summary={summary} />

      {/* Filter row · spec:168-211 · WorkflowLadderChips (left) + Toolbar (right) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 14,
        }}
      >
        <WorkflowLadderChips
          chips={ladderChips}
          allActive={!stageKey}
          allCount={items.length}
          action="/affiliate-offers"
          hiddenParams={ladderHidden}
        />
        <OffersToolbar q={q} stageKey={stageKey} />
      </div>

      {/* γ region · TABLE — untouched by β */}
      <OffersTable
        rows={filtered}
        tab={tab}
        showMoney={showMoney}
        totalRaw={items.length}
        filteredCount={filtered.length}
      />

      {/* δ · FOOTER — spec baked lines 317-334
          Static timestamp per K-AFFOFF-V2-δ MASTER-5e default (câu treo #a).
          Future dynamic bind path: workspace.syncedAt or Date.now() at SSR render → K-AFFOFF-V2-δ-HF.
          Tokens: --dv2-border · --dv2-brand-grad-footer · --dv2-link-mute · --dv2-surface
          · --dv2-live-dot · --dv2-sync-dot-ring · --font-mono · --dv2-mono-fg · --dv2-mid-dot
          · --dv2-refresh-fg — all K-DASH-V2 shipped, no new tokens minted. */}
      <PageFooter />
    </main>
  );
}

// ─── δ · PageFooter · spec:316-334 ──────────────────────────────────────
// Route-level footer for /affiliate-offers only (spec observation scope 1 route).
// Placement: below OffersTable inside route <main> per MASTER-5e default.
// Refresh: <a href> for hard nav re-fetch (page is force-dynamic — no client component needed).

function PageFooter() {
  return (
    <footer
      style={{
        marginTop: 24,
        paddingTop: 'var(--sp-14px)',
        borderTop: '1px solid var(--dv2-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
        {/* Brand mini gradient · reuses --dv2-brand-grad-footer (K-DASH-V2 EXCEPTION site 4)
            fontSize 13 (on-scale) vs spec 12.5px · G-16 R9-1 lock font-size scale · nearest approved. */}
        <span
          style={{
            fontSize: 13,
            fontWeight: 'var(--weight-brand)',
            letterSpacing: '-0.01em',
            background: 'var(--dv2-brand-grad-footer)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          Lucky CRM
        </span>
        {/* Links fontSize 12 (on-scale) vs spec 11.5px · G-16 R9-1 lock · nearest approved. */}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-14px)', fontSize: 12, fontWeight: 500 }}>
          <a href="/help" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>
            Trợ giúp
          </a>
          <a href="/docs" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>
            Tài liệu
          </a>
          <a href="/help/shortcuts" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>
            Phím tắt
          </a>
        </span>
      </span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 11,
          fontWeight: 500,
          color: 'var(--dv2-fg-mute)',
          background: 'var(--dv2-surface)',
          border: '1px solid var(--dv2-border)',
          borderRadius: 999,
          padding: '4px 12px',
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: 'var(--dv2-live-dot)',
            boxShadow: 'var(--dv2-sync-dot-ring)',
          }}
        />
        <span>Đồng bộ lần cuối</span>
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--dv2-mono-fg)' }}>
          13:18:20
        </span>
        <span style={{ color: 'var(--dv2-mid-dot)' }}>·</span>
        <a
          href="/affiliate-offers"
          style={{
            color: 'var(--dv2-refresh-fg)',
            fontWeight: 600,
            textDecoration: 'none',
            fontSize: 11,
          }}
        >
          Làm mới
        </a>
      </span>
    </footer>
  );
}

// ─── SummaryStrip · K-AFFOFF-V2-β · spec:142-167 ────────────────────────

function SummaryStrip({
  summary,
}: {
  summary: {
    moneyVisible: boolean;
    netCostWorkspaceUsd: number;
    totalPayUsd: number;
    commAccrualUsd: number;
    unresolvedCids: string[];
    unresolvedUsd: number;
  };
}) {
  const unresolvedCount = summary.unresolvedCids.length;
  const hasUnresolved = unresolvedCount > 0;
  const kpiLabelStyle: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.07em',
    color: 'var(--text-secondary)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
  };
  const kpiValueStyle: React.CSSProperties = {
    fontSize: 24,
    fontWeight: 'var(--weight-vi-strong)',
    letterSpacing: '-0.015em',
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--text-primary)',
  };
  return (
    <section
      style={{
        background: 'var(--surface-panel)',
        border: '1px solid var(--dv2-border)',
        borderRadius: 12,
        padding: 'var(--sp-18px) var(--sp-22px)',
        marginBottom: 16,
        boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0 }}>
        {/* Column 1 · Total Ads · spec:144-148 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingRight: 24 }}>
          <span style={kpiLabelStyle}>
            <MSIcon name="attach_money" size={14} style={{ color: 'var(--affoff-kpi-ads-icon)' }} />
            {' '}{MONEY_LABELS.totalAds.label} (USD)
          </span>
          <span style={kpiValueStyle}>{fmtMoney(summary.netCostWorkspaceUsd, 'USD')}</span>
        </div>

        {/* Column 2 · Total Pay · spec:149-153 · gated moneyVisible */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            padding: '0 24px',
            borderLeft: '1px solid var(--dv2-hairline)',
          }}
        >
          <span style={kpiLabelStyle}>
            <MSIcon name="credit_card" size={14} style={{ color: 'var(--affoff-kpi-pay-icon)' }} />
            {' '}{MONEY_LABELS.totalPay.label} (USD)
          </span>
          {summary.moneyVisible ? (
            <span style={kpiValueStyle}>{fmtMoney(summary.totalPayUsd, 'USD')}</span>
          ) : (
            <span style={{ ...kpiValueStyle, fontStyle: 'italic', fontSize: 13, color: 'var(--text-secondary)' }}>—</span>
          )}
        </div>

        {/* Column 3 · Commission (accrual) · spec:154-158 · gated moneyVisible */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            paddingLeft: 24,
            borderLeft: '1px solid var(--dv2-hairline)',
          }}
        >
          <span style={kpiLabelStyle}>
            <MSIcon name="redeem" size={14} style={{ color: 'var(--affoff-kpi-comm-icon)' }} />
            {' '}Commission (accrual)
          </span>
          {summary.moneyVisible ? (
            <span style={kpiValueStyle}>{fmtMoney(summary.commAccrualUsd, 'USD')}</span>
          ) : (
            <span style={{ ...kpiValueStyle, fontStyle: 'italic', fontSize: 13, color: 'var(--text-secondary)' }}>—</span>
          )}
        </div>
      </div>

      {/* Alert stripe · spec:161-165 · v2ring warning icon + count/USD + Chi tiết → link
          [HARD] Uses inv1.unresolvedCids/Usd via fetchWorkspaceSummary contract. */}
      {hasUnresolved && (
        <div
          style={{
            marginTop: 14,
            border: '1px solid var(--dv2-status-danger-border)',
            borderLeft: '3px solid var(--dv2-status-danger-stripe)',
            background: 'var(--dv2-status-danger-bg)',
            borderRadius: 8,
            padding: 'var(--sp-9px) var(--sp-14px) var(--sp-9px) 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--sp-10px)',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 7,
              background: 'var(--surface-panel)',
              color: 'var(--dv2-status-danger-stripe)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              animation: 'v2ring 2.5s ease-out infinite',
            }}
          >
            <MSIcon name="warning" size={15} />
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--dv2-status-danger-fg)' }}>
            <b style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 'var(--weight-avatar-letter)' }}>{unresolvedCount}</b>
            {' '}CID chưa gán ref ·{' '}
            <b style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 'var(--weight-avatar-letter)' }}>{fmtMoney(summary.unresolvedUsd, 'USD')}</b>
            {' '}chưa vào dự án nào
          </span>
          <Link
            href="/cid-risk?status=unresolved"
            style={{
              marginLeft: 'auto',
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--dv2-status-danger-fg)',
              textDecoration: 'none',
            }}
          >
            Chi tiết →
          </Link>
        </div>
      )}
    </section>
  );
}

// ─── OffersToolbar · K-AFFOFF-V2-β · spec:201-209 ───────────────────────
// Search pill + Status dummy + Áp dụng · form GET preserves stage.
// Status button spec-parity UI only (backend filter deferred to γ · A55/A72 covered).

function OffersToolbar({ q, stageKey }: { q: string; stageKey: LadderStageKey | '' }) {
  return (
    <form method="GET" action="/affiliate-offers" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {stageKey && <input type="hidden" name="stage" value={stageKey} />}
      <label
        style={{
          height: 34,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          background: 'var(--surface-panel)',
          border: '1px solid var(--dv2-border)',
          borderRadius: 999,
          padding: '0 12px',
          minWidth: 250,
          color: 'var(--text-secondary)',
          fontSize: 12.5,
          boxShadow: 'inset 0 1px 2px rgba(24,24,27,0.03)',
          cursor: 'text',
        }}
      >
        <MSIcon name="search" size={15} style={{ color: 'var(--dv2-fg-mute-3)' }} />
        <input
          type="text"
          name="q"
          defaultValue={q}
          placeholder="Tìm kiếm..."
          style={{
            flex: 1,
            minWidth: 0,
            border: 0,
            outline: 'none',
            background: 'transparent',
            fontSize: 12.5,
            color: 'var(--text-primary)',
          }}
        />
      </label>
      <button
        type="button"
        style={{
          height: 34,
          padding: '0 12px',
          fontSize: 12,
          fontWeight: 500,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'var(--surface-panel)',
          border: '1px solid var(--dv2-border)',
          borderRadius: 999,
          color: 'var(--text-primary)',
          cursor: 'pointer',
        }}
      >
        Status: All
        <MSIcon name="expand_more" size={14} style={{ color: 'var(--dv2-fg-mute-3)' }} />
      </button>
      <button
        type="submit"
        style={{
          height: 34,
          padding: '0 14px',
          fontSize: 12,
          fontWeight: 600,
          borderRadius: 999,
          border: '1px solid var(--affoff-apply-border)',
          background: 'var(--affoff-apply-bg)',
          color: 'var(--affoff-apply-fg)',
          cursor: 'pointer',
        }}
      >
        Áp dụng
      </button>
    </form>
  );
}

// ─── OffersTable · K-AFFOFF-V2-γ · spec:218-315 ─────────────────────────
// 11-column layout mirrors spec baked table region. Người tìm (createdByName)
// dropped γ (spec has one person column · Người chạy = assignedEmployee).
// Two avatar bubbles per row via color-hash: Offer 26px (7px radius) in Offer
// cell · Runner 18px (50% radius) in Người chạy cell · both bind --raw-avatar-*
// through HUE_STYLES map (D380 §AVATAR-AMBER GUARD · single-consumer identity).
// Blacklisted row: opacity 0.75 on Offer inner + line-through on link + muted
// --dv2-fg-mute-3 on other cells (spec:302-315).

function OffersTable({
  rows,
  tab,
  showMoney,
  totalRaw,
  filteredCount,
}: {
  rows: OfferListItem[];
  tab: OfferTab;
  showMoney: boolean;
  totalRaw: number;
  filteredCount: number;
}) {
  return (
    <section className="rounded-box border border-decorative bg-surface-panel overflow-x-auto">
      <div className="px-3 py-2 text-xs text-secondary border-b border-decorative">
        {filteredCount === totalRaw
          ? <>Hiển thị <span className="font-semibold text-primary tabular-nums">{filteredCount}</span> offer</>
          : <>Hiển thị <span className="font-semibold text-primary tabular-nums">{filteredCount}</span>/{totalRaw} offer (lọc theo stage)</>}
      </div>
      <table className="lp-table min-w-full text-sm">
        <thead>
          <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
            <th scope="col" className="text-left px-3 py-2">Offer</th>
            <th scope="col" className="text-left px-3 py-2">Code</th>
            <th scope="col" className="text-left px-3 py-2">Stage</th>
            <th scope="col" className="text-left px-3 py-2">Niche</th>
            <th scope="col" className="text-right px-3 py-2">Traffic/mo</th>
            <th scope="col" className="text-left px-3 py-2">Network</th>
            <th scope="col" className="text-right px-3 py-2">%Comm</th>
            <th scope="col" className="text-right px-3 py-2">Refs</th>
            <th scope="col" className="text-right px-3 py-2">CIDs</th>
            <th scope="col" className="text-left px-3 py-2">Người chạy</th>
            <th scope="col" className="text-left px-3 py-2">Cập nhật</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={11} className="text-center text-secondary py-8">
                {tab === 'blacklist'
                  ? 'Chưa có offer nào bị blacklist (chờ N4a mở luồng).'
                  : 'Không có offer nào khớp bộ lọc hiện tại.'}
              </td>
            </tr>
          ) : (
            rows.map((r) => {
              const isBlacklisted = (r.status || '').toUpperCase() === 'BLACKLISTED';
              const offerHue = HUE_STYLES[avatarHue(r.offerName)];
              const offerLetter = ((r.offerName ?? '').trim().charAt(0) || '·').toUpperCase();
              const runnerName = r.assignedEmployee?.name ?? null;
              const runnerHue = HUE_STYLES[avatarHue(runnerName)];
              const runnerLetter = ((runnerName ?? '').trim().charAt(0) || '·').toUpperCase();
              const mutedCell = isBlacklisted
                ? { color: 'var(--dv2-fg-mute-3)' as const }
                : undefined;
              return (
                <tr key={r.id} className="border-b border-decorative last:border-0">
                  {/* Offer cell · avatar 26px + link + status chip + optional "thiếu domain" · spec:236-247 */}
                  <td className="text-left px-3 py-2">
                    <div
                      className="flex items-center gap-2.5"
                      style={isBlacklisted ? { opacity: 0.75 } : undefined}
                    >
                      <span
                        className="inline-flex items-center justify-center flex-shrink-0"
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 7,
                          background: offerHue.bg,
                          color: offerHue.fg,
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                        aria-hidden="true"
                      >
                        {offerLetter}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Link
                            href={`/affiliate-offers/${r.id}`}
                            className="text-link font-semibold hover:underline"
                            style={isBlacklisted ? { textDecoration: 'line-through' } : undefined}
                          >
                            {r.offerName || '—'}
                          </Link>
                          <StatusBadge status={r.status} />
                          {tab === 'all' && r.hasEmptyDomain && (
                            <span className="inline-flex items-center rounded-field border border-status-warn-line bg-status-warn-bg text-status-warn-fg px-1.5 py-0.5 text-xs font-medium">
                              thiếu domain
                            </span>
                          )}
                        </div>
                        {r.landingDomain ? (
                          <div className="text-xs text-secondary mt-0.5 flex items-center gap-2">
                            <span>{r.landingDomain}</span>
                            {/* K-TRAFFIC-V2-INTAKE-β · per-row deep-link. Server-rendered (RSC) —
                                no client state introduced; static href built from landingDomain.
                                Skipped when landingDomain absent (guard above). */}
                            <Link
                              href={`/traffic-analysis?domains=${encodeURIComponent(r.landingDomain)}`}
                              className="text-link hover:underline"
                              title={`Mở Traffic Analysis cho ${r.landingDomain}`}
                            >
                              → Traffic Analysis
                            </Link>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td
                    className="text-left px-3 py-2 font-mono text-xs text-secondary"
                    style={mutedCell}
                  >
                    {r.projectCode || '—'}
                  </td>
                  <td className="text-left px-3 py-2 text-secondary text-xs" style={mutedCell}>
                    {r.stage || '—'}
                  </td>
                  <td className="text-left px-3 py-2 text-secondary text-xs" style={mutedCell}>
                    {r.niche || '—'}
                  </td>
                  <td className="text-right px-3 py-2 tabular-nums text-secondary" style={mutedCell}>
                    {r.trafficMonthly != null ? r.trafficMonthly.toLocaleString('en-US') : '—'}
                  </td>
                  <td className="text-left px-3 py-2 text-secondary text-xs" style={mutedCell}>
                    {r.affiliateNetwork || '—'}
                  </td>
                  <td className="text-right px-3 py-2 tabular-nums" style={mutedCell}>
                    {showMoney
                      ? (r.commissionPct != null ? `${Number(r.commissionPct).toFixed(2)}%` : '—')
                      : <span className="text-secondary italic">ẩn</span>}
                  </td>
                  <td className="text-right px-3 py-2 tabular-nums text-secondary" style={mutedCell}>
                    {r._count.childOffers}
                  </td>
                  <td className="text-right px-3 py-2 tabular-nums text-secondary" style={mutedCell}>
                    {r._count.assignedAccounts}
                  </td>
                  {/* Người chạy cell · avatar 18px round + name · spec:246 */}
                  <td className="text-left px-3 py-2 text-secondary text-xs" style={mutedCell}>
                    {runnerName ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-flex items-center justify-center flex-shrink-0"
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            background: runnerHue.bg,
                            color: runnerHue.fg,
                            fontSize: 9,
                            fontWeight: 700,
                          }}
                          aria-hidden="true"
                        >
                          {runnerLetter}
                        </span>
                        {runnerName}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="text-left px-3 py-2 text-secondary text-xs" style={mutedCell}>
                    {fmtDate(r.updatedAt)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </section>
  );
}

function StatusBadge({ status }: { status: string }) {
  const s = (status || 'ACTIVE').toUpperCase();
  if (s === 'BLACKLISTED') {
    return (
      <span className="inline-flex items-center rounded-field border border-status-bad-line bg-status-bad-bg text-status-bad-fg px-1.5 py-0.5 text-xs font-medium">
        {s}
      </span>
    );
  }
  if (s === 'PAUSED') {
    return (
      <span className="inline-flex items-center rounded-field border border-status-warn-line bg-status-warn-bg text-status-warn-fg px-1.5 py-0.5 text-xs font-medium">
        {s}
      </span>
    );
  }
  if (s === 'RESEARCH') {
    return (
      <span
        className="inline-flex items-center rounded-field px-1.5 py-0.5 text-xs font-medium"
        style={{
          background: 'var(--affoff-status-research-bg)',
          color: 'var(--affoff-status-research-fg)',
          border: '1px solid var(--affoff-status-research-border)',
        }}
      >
        {s}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-field border border-status-good-line bg-status-good-bg text-status-good-fg px-1.5 py-0.5 text-xs font-medium">
      {s}
    </span>
  );
}
