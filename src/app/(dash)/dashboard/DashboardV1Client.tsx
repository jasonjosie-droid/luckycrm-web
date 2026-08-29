'use client';

// Dashboard V1 · Phase C · client shell.
// IA/N5 (2026-08-12 · D13): bỏ render W10 (GatewaySplitW10) + W17 (StrategyMatrixW17).
// Payload fetch-data.ts GIỮ NGUYÊN: w17 nuôi /strategy-matrix (route sống D4,
// leaderOnly — strategy-matrix/page.tsx:81 đọc payload.w17_strategyMatrix);
// w10 không còn consumer sau khối này (đo bằng grep trong report), khối kế
// tiếp có thể xoá khỏi fetch-data. Đây là khối UI THUẦN — không đụng fetch-data.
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
import SubTileW5 from './widgets/SubTileW5';
import SubTileW3 from './widgets/SubTileW3';
import SubTileW2 from './widgets/SubTileW2';
import MonthlyPLBarsW8 from './widgets/MonthlyPLBarsW8';
import ExpenseChipsW13 from './widgets/ExpenseChipsW13';
import CommissionWidget from './widgets/CommissionWidget';
import TasksCard from './widgets/side/TasksCard';
import CidRiskW12 from './widgets/side/CidRiskW12';
import NewProjectsW18 from './widgets/side/NewProjectsW18';
import TeamActivityCard from './widgets/side/TeamActivityCard';
import TopProjectsW11 from './widgets/TopProjectsW11';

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

      <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full text-primary">
        {/* Header · title + role tag + timeframe pill */}
        <header className="flex justify-between items-start gap-4 flex-wrap mb-4">
          <div>
            <h1 className="text-[22px] font-semibold text-primary leading-tight">Dashboard</h1>
            <div className="text-xs text-secondary mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>Executive · {data.workspaceName || 'Workspace'}</span>
              <span aria-hidden>·</span>
              <span className="bg-nav-active text-nav-active-fg text-[11px] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wide">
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
            delta30dPct, byGateway), the card carries zero meaning to a STAFF.
            Phase E (2026-08-07 · dọn Δ · A) · W6 truyền `prevAbs = commissionPrevUsd`
            (all-status, cùng hệ delta30dPct). FIX-E: W5 KHÔNG truyền prevAbs
            vì `netProfitPrev` trộn 3 hệ (commissionPrev/gwFeePrev theo kỳ +
            totalPayUsd LUỸ KẾ + opCostUsd kỳ hiện tại) — chỉ hợp lệ trong hiệu
            số. Xem widget HeroBigW5.tsx comment header. */}
        {data.moneyVisible ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 mb-3.5">
            <HeroBigW6
              w6={data.hero.w6}
              dataHealth={data.dataHealth}
              prevAbs={data.hero.w6.prevCommissionUsd}
            />
            <HeroBigW5 w5={data.hero.w5} />
          </div>
        ) : null}

        {/* Row 2 · Sub tiles W5 / W3 / W2
            L-2b · SubTileW5 hidden when !moneyVisible; other tiles stay (spend-side). */}
        <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          {data.moneyVisible ? (
            <SubTileW5 netProfitUsd={data.sub.w5.netProfitUsd} marginPct={data.sub.w5.marginPct} />
          ) : null}
          <SubTileW3 totalPayUsd={data.sub.w3.totalPayUsd} delta30dPct={data.sub.w3.delta30dPct} source={data.sub.w3.source} />
          <SubTileW2 netCostWorkspaceUsd={data.sub.w2.netCostWorkspaceUsd} delta30dPct={data.sub.w2.delta30dPct} activeCid={data.sub.w2.activeCid} />
        </div>

        {/* K2b · D304 · widget Hoa hồng ghim kỳ-chọn − 1 tháng cùng độ dài
             (previousRange). Server đã redact: commissionWidget = null khi
             !moneyVisible ⇒ component tự return null (D292 GUARD component
             không tự đọc quyền). */}
        <div className="grid grid-cols-1 lg:grid-cols-1 gap-3.5 mb-3.5">
          <CommissionWidget
            widget={data.commissionWidget}
            currentRange={data.timeframeRange}
            currentMoney={data.money}
          />
        </div>

        {/* W8 monthly P&L bars — L-2b · hidden when !moneyVisible (fully revenue-derived). */}
        {data.moneyVisible ? <MonthlyPLBarsW8 rows={data.w8_monthlyPL} /> : null}

        {/* W13 expense chips */}
        <ExpenseChipsW13 expense={data.w13_expense} dataHealth={data.dataHealth} />

        {/* IA/N5 (D13) · sau W13 Expense → TopProjectsW11 (đổi label "Top Offers")
             → cụm 2×2 [Tasks · TeamActivity / CidRiskW12 · NewProjectsW18].
             W10 (GatewaySplit) và W17 (StrategyMatrix) đã bỏ render (D13). */}

        {/* W11 top projects with W16 aggregate/detail toggle — moneyVisible drops
             "Comm / ROI-1 / Lãi-Lỗ" columns for STAFF; spend cols still show. */}
        <TopProjectsW11 block={data.w11_topProjects} activeMode={tpMode} moneyVisible={data.moneyVisible} />

        {/* Cụm 2×2 · min-height 500px (chiều cao ×3 so trước, DEMO_NOTES §2:149). */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <TasksCard tasks={data.side.tasks} />
          <TeamActivityCard rows={data.side.teamActivity} />
          <CidRiskW12 rows={data.side.cidRisk} />
          <NewProjectsW18 projects={data.side.newProjects} />
        </div>

        {/* Footer meta · cached-at + cache key debug */}
        <footer className="text-[10px] text-secondary text-right mt-6 opacity-70">
          Cached {new Date(data.cachedAt).toLocaleTimeString('vi-VN')} · {data.cacheKey}
        </footer>
      </div>
    </>
  );
}
