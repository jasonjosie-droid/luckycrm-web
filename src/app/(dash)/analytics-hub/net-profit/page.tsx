// Analytics Hub · net-profit · Phase A STUB (per PLAN §5.A.2 "blank page tạm").
// Real content lands in Phase B (4-tile FourTile + WaterfallChart + Explain
// Dialog + list body per DATA_CONTRACT §7.1). Phase A only needs the route
// to exist so the /analytics-hub → /analytics-hub/net-profit redirect (D18)
// has a valid destination and the shared shell (TabBar/TimeframePill/Export)
// renders for visual QA.

export const dynamic = 'force-dynamic';

export default function NetProfitStub() {
  return (
    <div className="rounded-xl border border-dash-border bg-dash-panel p-6 text-center">
      <div className="text-lg font-semibold text-dash-ink-strong mb-1">Net Profit</div>
      <div className="text-sm text-dash-muted">
        Phase A shell shipped — 4-tile + waterfall + Explain Dialog nội dung sẽ ship trong Phase B.
      </div>
    </div>
  );
}
