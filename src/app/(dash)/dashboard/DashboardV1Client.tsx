'use client';

// Dashboard V1 · Phase C · client shell composing 17 widgets per M11 v2.
// Marked 'use client' so children can use hooks (useCurrencyMode, useRouter).
// Payload comes from Phase B fetchDashboardData — already USD-frozen, filtered,
// role-scoped (W17 null for MEMBER, W12 loginEmail pre-masked). Widgets only
// render — no client-side aggregate (RULE-9).

import type { DashboardV1Payload, TopProjectsMode } from '@/lib/dashboard/types';
import type { TimeframeInput } from '@/lib/dashboard/timeframe';

import TimeframeControl from './widgets/TimeframeControl';
import GranularityBadge from './widgets/GranularityBadge';
import AlertStripW15 from './widgets/AlertStripW15';
import HeroBigW6 from './widgets/HeroBigW6';
import HeroBigW5 from './widgets/HeroBigW5';
import SubTileW5 from './widgets/SubTileW5';
import SubTileW3 from './widgets/SubTileW3';
import SubTileW2 from './widgets/SubTileW2';
import BudgetRingW9 from './widgets/BudgetRingW9';
import MonthlyPLBarsW8 from './widgets/MonthlyPLBarsW8';
import ExpenseChipsW13 from './widgets/ExpenseChipsW13';
import TasksCard from './widgets/side/TasksCard';
import CidRiskW12 from './widgets/side/CidRiskW12';
import NewProjectsW18 from './widgets/side/NewProjectsW18';
import TeamActivityCard from './widgets/side/TeamActivityCard';
import GatewaySplitW10 from './widgets/GatewaySplitW10';
import TopProjectsW11 from './widgets/TopProjectsW11';
import StrategyMatrixW17 from './widgets/StrategyMatrixW17';

import SystemLensBanner from './SystemLensBanner';
import TrackPageView from './TrackPageView';
import ExplainButton from '@/components/ExplainButton';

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

      <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-dash-bg min-h-full text-dash-ink">
        {/* Header · title + role tag + timeframe pill */}
        <header className="flex justify-between items-start gap-4 flex-wrap mb-4">
          <div>
            <h1 className="text-[22px] font-semibold text-dash-ink-strong leading-tight">Dashboard</h1>
            <div className="text-xs text-dash-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>Executive · {data.workspaceName || 'Workspace'}</span>
              <span aria-hidden>·</span>
              <span className="bg-dash-pill-bg text-dash-muted-2 text-[11px] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wide">
                {data.role}
              </span>
              <span aria-hidden>·</span>
              <span>{data.visibleCidCount} CID</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ExplainButton topic="billing-canon" />
            <TimeframeControl active={timeframe} />
          </div>
        </header>

        {/* Timeframe v2 · Phase B · badge granularity DAY (CANON §B9).
            KHÔNG ẩn widget — chỉ giải thích vì sao hoa hồng/P&L có thể lệch. */}
        <GranularityBadge granularity={data.granularity} />

        <AlertStripW15 alerts={data.w15_alerts} />

        {/* Row 1 · Hero W6 + W5
            L-2c · both hero cards hidden when !moneyVisible. Layer 2 UI defense:
            once every revenue signal in W6 is nulled (commissionUsd, roi1Avg,
            delta30dPct, byGateway), the card carries zero meaning to a MEMBER.
            Phase E (2026-08-07 · dọn Δ · A) · truyền `prevAbs` = giá trị tuyệt
            đối kỳ trước CÙNG HỆ với `delta30dPct/Usd`:
              w6 → hero.w6.prevCommissionUsd (commissionPrevUsd all-status)
              w5 → hero.w5.prevNetProfitUsd  (netProfitPrev legacy)
            Phase D dùng compare.money.pnlAccrual/commissionEarnedUsd (Accrual)
            = LỆCH HỆ. Đã đổi. */}
        {data.moneyVisible ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 mb-3.5">
            <HeroBigW6
              w6={data.hero.w6}
              dataHealth={data.dataHealth}
              prevAbs={data.hero.w6.prevCommissionUsd}
            />
            <HeroBigW5
              w5={data.hero.w5}
              prevAbs={data.hero.w5.prevNetProfitUsd}
            />
          </div>
        ) : null}

        {/* Row 2 · Sub tiles W5 / W3 / W2 / W9
            L-2b · SubTileW5 hidden when !moneyVisible; other tiles stay (spend-side). */}
        <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {data.moneyVisible ? (
            <SubTileW5 netProfitUsd={data.sub.w5.netProfitUsd} marginPct={data.sub.w5.marginPct} />
          ) : null}
          <SubTileW3 totalPayUsd={data.sub.w3.totalPayUsd} delta30dPct={data.sub.w3.delta30dPct} source={data.sub.w3.source} />
          <SubTileW2 totalAdsUsd={data.sub.w2.totalAdsUsd} delta30dPct={data.sub.w2.delta30dPct} activeCid={data.sub.w2.activeCid} />
          <BudgetRingW9
            budgetEffPct={data.sub.w9.budgetEffPct}
            optBudgetUsd={data.sub.w9.optBudgetUsd}
            totalAdsUsd={data.sub.w9.totalAdsUsd}
          />
        </div>

        {/* W8 monthly P&L bars — L-2b · hidden when !moneyVisible (fully revenue-derived). */}
        {data.moneyVisible ? <MonthlyPLBarsW8 rows={data.w8_monthlyPL} /> : null}

        {/* W13 expense chips */}
        <ExpenseChipsW13 expense={data.w13_expense} dataHealth={data.dataHealth} />

        {/* Side row · 4 col ≥xl · 2 col md · 1 col mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
          <TasksCard tasks={data.side.tasks} />
          <CidRiskW12 rows={data.side.cidRisk} />
          <NewProjectsW18 projects={data.side.newProjects} />
          <TeamActivityCard rows={data.side.teamActivity} />
        </div>

        {/* W10 gateway split — L-2c · hidden when !moneyVisible (whole card
             is revenue-by-gateway; nothing meaningful survives the mask). */}
        {data.moneyVisible ? (
          <GatewaySplitW10 rows={data.w10_gateway} dataHealth={data.dataHealth} />
        ) : null}

        {/* W11 top projects with W16 aggregate/detail toggle — moneyVisible drops
             "Comm / ROI-1 / Lãi-Lỗ" columns for MEMBER; spend cols still show. */}
        <TopProjectsW11 block={data.w11_topProjects} activeMode={tpMode} moneyVisible={data.moneyVisible} />

        {/* W17 strategy matrix — null-guard for MEMBER role inside component */}
        <StrategyMatrixW17 matrix={data.w17_strategyMatrix} />

        {/* Footer meta · cached-at + cache key debug */}
        <footer className="text-[10px] text-dash-muted text-right mt-6 opacity-70">
          Cached {new Date(data.cachedAt).toLocaleTimeString('vi-VN')} · {data.cacheKey}
        </footer>
      </div>
    </>
  );
}
