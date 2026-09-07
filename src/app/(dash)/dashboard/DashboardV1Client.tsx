'use client';

// Dashboard V1 · Phase C · client shell.
// K-DASH-V2-SHELL (2026-09-07): rebuilt per Dashboard v2.dc.html spec (D371).
// K-DASH-V2-HF-α (2026-09-07): revert H1 back to "Dashboard" per spec line 122 (Jason phán).
//   D318 "Tổng quan" refers to project sub-tab (superseding "Cockpit"), NOT dashboard landing page.
// - H1 "Dashboard" (spec parity · was misapplied to "Tổng quan" in SHELL cook).
// - Subtitle: workspace + role pill + CID count (drops legacy "Executive · " prefix).
// - Widget composition wrapped in max-width:1560px + padding:28/36/48 (Ambig-4 · /dashboard-scoped ·
//   attribute `data-page="dashboard-v2"` activates the .gag-main:has(...) padding-zero
//   override in globals.css so shell padding doesn't double up).
// - v2fade entrance cascade per spec §composition-shell §7 (delays 0/0.05/0.1/0.15/0.2/0.25/0.3/0.35/0.4/0.45s).
// - Row 1 headline grid: gap 16, mb 16. Row 2: gap 16, mb 20.
// - Bottom 4-col: 2x2 grid at md+ (Flag 2 · no promote to 4-col).
// - Footer per spec §footer: brand mini gradient + 4 links + sync pill. Preserved `data.cachedAt` timestamp.
//
// IA/N5 (2026-08-12 · D13): bỏ render W10 (GatewaySplitW10) + W17 (StrategyMatrixW17).
// W10 payload wiring KEPT (GatewaySplit block still exists · D13 render-only removal).
// W17 removed entirely by HF-STRATEGY-DROP (30/08).
//
// Marked 'use client' so children can use hooks (useCurrencyMode, useRouter).
// Payload comes from Phase B fetchDashboardData — already USD-frozen, filtered,
// role-scoped (W12 loginEmail pre-masked). Widgets only render — no
// client-side aggregate (RULE-9).

import type { DashboardV1Payload, TopProjectsMode } from '@/lib/dashboard/types';
import type { TimeframeInput } from '@/lib/dashboard/timeframe';

import TimeframeControl from '@/components/timeframe/TimeframeControl';
import GranularityBadge from './widgets/GranularityBadge';
import AlertStripW15 from './widgets/AlertStripW15';
import HeroBigW6 from './widgets/HeroBigW6';
import HeroBigW5 from './widgets/HeroBigW5';
import SubTileW3 from './widgets/SubTileW3';
import SubTileW2 from './widgets/SubTileW2';
import MonthlyPLBarsW8 from './widgets/MonthlyPLBarsW8';
import ExpenseChipsW13 from './widgets/ExpenseChipsW13';
import TasksCard from './widgets/side/TasksCard';
import CidRiskW12 from './widgets/side/CidRiskW12';
import NewProjectsW18 from './widgets/side/NewProjectsW18';
import TeamActivityCard from './widgets/side/TeamActivityCard';
import TopProjectsW11 from './widgets/TopProjectsW11';

import SystemLensBanner from './SystemLensBanner';
import TrackPageView from './TrackPageView';
// K-DASH-V2-HF-α (Jason phán · Issue 3): ExplainButton removed from date range picker.
// Header already has help chip (AppBar `dv2-chrome-btn` /help/money link) · no duplicate.
// import ExplainButton from '@/components/ExplainButton';

// v2fade cascade delays per spec §composition-shell §7.
// Kept as constants so worker cook + verify harness align on values.
const FADE = {
  header: '0s',
  alert: '0.05s',
  row1:  '0.1s',   // hero W6 + W5
  row2:  '0.2s',   // sub W3 + W2
  chart: '0.3s',
  donut: '0.35s',
  table: '0.4s',
  bottom:'0.45s',
} as const;

const v2fade = (delay: string) => ({
  animation: `v2fade 0.45s ease-out ${delay} backwards`,
});

export default function DashboardV1Client({
  data,
  timeframe,
  tpMode,
}: {
  data: DashboardV1Payload;
  timeframe: TimeframeInput;
  tpMode: TopProjectsMode;
}) {
  const showSystemBanner = data.role === 'SYSTEM' && data.viewMode === 'all';

  return (
    <>
      <TrackPageView action="dashboard.view" />
      {showSystemBanner && <SystemLensBanner workspaceCount={data.visibleCidCount} />}

      {/* K-DASH-V2-SHELL wrapper · Ambig-4 · /dashboard-scoped 1560px + 28/36/48.
         data-page="dashboard-v2" attribute activates the .gag-main:has() padding
         zero override in globals.css (single selector, other routes unaffected). */}
      <div
        data-page="dashboard-v2"
        style={{ maxWidth: 1560, margin: '0 auto', padding: '28px 36px 48px', background: 'var(--dv2-canvas)', minHeight: '100%', color: 'var(--dv2-fg-strong)' }}
      >
        {/* Header · H1 "Dashboard" + subtitle + timeframe segmented + Tuỳ chọn */}
        <header
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 20, ...v2fade(FADE.header) }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 650, letterSpacing: '-0.015em', lineHeight: 1.25, color: 'var(--dv2-fg-strong)' }}>Dashboard</h1>
            <div style={{ fontSize: 12, color: 'var(--dv2-fg-mute-2)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>{data.workspaceName || 'Workspace'}</span>
              <span style={{ background: 'var(--dv2-role-pill-bg)', color: 'var(--dv2-role-pill-fg)', fontSize: 10, padding: '2px 8px', borderRadius: 999, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {data.role}
              </span>
              <span>{data.visibleCidCount} CID</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <TimeframeControl active={timeframe} />
          </div>
        </header>

        {/* Timeframe v2 · Phase B · badge granularity DAY (CANON §B9).
            KHÔNG ẩn widget — chỉ giải thích vì sao hoa hồng/P&L có thể lệch. */}
        <GranularityBadge granularity={data.granularity} />

        <div style={v2fade(FADE.alert)}>
          <AlertStripW15 alerts={data.w15_alerts} />
        </div>

        {/* Row 1 · Hero W6 + W5 · gap 16 · mb 16 */}
        {data.moneyVisible ? (
          <div
            style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, marginBottom: 16, ...v2fade(FADE.row1) }}
          >
            <HeroBigW6
              w6={data.hero.w6}
              dataHealth={data.dataHealth}
              prevAbs={data.hero.w6.prevCommissionUsd}
            />
            <HeroBigW5 w5={data.hero.w5} />
          </div>
        ) : null}

        {/* Row 2 · Total Pay + Total Ads · gap 16 · mb 20 (spec §composition-shell §4).
            SubTileW5 deleted at K-DASH-HEADLINE (D323). */}
        <div
          style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, marginBottom: 20, ...v2fade(FADE.row2) }}
        >
          <SubTileW3 totalPayUsd={data.sub.w3.totalPayUsd} delta30dPct={data.sub.w3.delta30dPct} source={data.sub.w3.source} />
          <SubTileW2 netCostWorkspaceUsd={data.sub.w2.netCostWorkspaceUsd} delta30dPct={data.sub.w2.delta30dPct} activeCid={data.sub.w2.activeCid} />
        </div>

        {/* W8 monthly P&L bars — L-2b · hidden when !moneyVisible. */}
        {data.moneyVisible ? (
          <div style={v2fade(FADE.chart)}>
            <MonthlyPLBarsW8 rows={data.w8_monthlyPL} />
          </div>
        ) : null}

        {/* W13 expense chips (opCost) */}
        <div style={v2fade(FADE.donut)}>
          <ExpenseChipsW13 expense={data.w13_expense} dataHealth={data.dataHealth} />
        </div>

        {/* W11 Top Offers table */}
        <div style={v2fade(FADE.table)}>
          <TopProjectsW11 block={data.w11_topProjects} activeMode={tpMode} moneyVisible={data.moneyVisible} />
        </div>

        {/* Bottom · Tasks + TeamActivity + CidRisk + NewProjects · 2×2 grid (Flag 2 · no promote to 4-col) */}
        <div
          style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, marginBottom: 16, ...v2fade(FADE.bottom) }}
        >
          <TasksCard tasks={data.side.tasks} />
          <TeamActivityCard rows={data.side.teamActivity} />
          <CidRiskW12 rows={data.side.cidRisk} />
          <NewProjectsW18 projects={data.side.newProjects} />
        </div>

        {/* Footer per spec §footer · brand mini gradient + 4 links + sync pill */}
        <footer
          style={{ marginTop: 24, paddingTop: 14, borderTop: '1px solid var(--dv2-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
            {/* EXCEPTION site 3 of 3 · var(--dv2-brand-grad-footer) declared in globals.css :root. */}
            <span style={{ fontSize: 12.5, fontWeight: 750, letterSpacing: '-0.01em', background: 'var(--dv2-brand-grad-footer)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
              Lucky CRM
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 14, fontSize: 11.5, fontWeight: 500 }}>
              <a href="/help/money" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>Trợ giúp</a>
              <a href="/docs" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>Tài liệu</a>
              <a href="/help/shortcuts" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>Phím tắt</a>
              <a href="/status" className="dv2-footer-link" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>Trạng thái hệ thống</a>
            </span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 500, color: 'var(--dv2-fg-mute)', background: 'var(--dv2-surface)', border: '1px solid var(--dv2-border)', borderRadius: 999, padding: '4px 12px' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--dv2-live-dot)', boxShadow: 'var(--dv2-sync-dot-ring)' }} />
            <span>Đồng bộ lần cuối</span>
            <span className="sync-timestamp" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--dv2-mono-fg)' }}>
              {new Date(data.cachedAt).toLocaleTimeString('vi-VN')}
            </span>
            <span style={{ color: 'var(--dv2-mid-dot)' }}>·</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="dv2-refresh-btn"
              style={{ color: 'var(--dv2-refresh-fg)', fontWeight: 600, cursor: 'pointer', background: 'none', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 11 }}
            >
              Làm mới
            </button>
          </span>
        </footer>
      </div>
    </>
  );
}
