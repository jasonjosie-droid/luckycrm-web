// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 scroll narrative root (Option A merge).
// D440 PATH B route-scoped .ahub-* + --ahub-*. 8-section 0-tab.
// SHIP-DEBT (K-CAMPAIGN-PAY kỳ 5): wire real data via getAnalyticsHubData(period).

import {
  AnalyticsHubShell,
  HeaderTrustStrip,
  VerdictChipCluster,
  DeltaBreakdownBars,
  AttributionPivot,
  CashflowTileTriple,
} from '@/components/analytics-hub';
import { AI_PROVIDERS, AI_SCOPES, defaultProvider } from '@/lib/analytics-hub/ai-providers.mjs';
import { getAnalyticsHubMock } from './_data/ahub-mock';
import { AnalyticsHubPivotClient } from './_components/AnalyticsHubPivotClient';
import { AnalyticsHubSignalsClient } from './_components/AnalyticsHubSignalsClient';
import { AnalyticsHubAiClient } from './_components/AnalyticsHubAiClient';
import { AnalyticsHubAnchorRailClient } from './_components/AnalyticsHubAnchorRailClient';
import './analytics-hub-v8.css';

export const dynamic = 'force-dynamic';

export default function AnalyticsHubV8Page() {
  const data = getAnalyticsHubMock();
  return (
    <AnalyticsHubShell
      variant="ahub"
      title={data.title}
      periodLabel={data.periodLabel}
      headerControls={
        <>
          <span className="ahub-s1-period" data-role="cash-accrual">Cash | Accrual</span>
          <a className="ahub-trust-link" href="#s2">Export PDF →</a>
        </>
      }
      trustStrip={
        <HeaderTrustStrip
          variant="ahub"
          dataAsOfLabel={data.dataAsOfLabel}
          reconciledUntilLabel={data.reconciledUntilLabel}
          severity={data.reconciliationSeverity}
          unreconciledCount={data.unreconciledCount}
        />
      }
      verdict={
        <VerdictChipCluster
          variant="ahub"
          healthBucket={data.healthBucket}
          netProfitLabel={data.netProfitLabel}
          modeLabel="Accrual"
          periodLabel={data.periodLabel}
          whySentence={data.whySentence}
          cashPnlLabel={data.cashPnlLabel}
          accrualPnlLabel={data.accrualPnlLabel}
          runway={data.runway}
          burnPerMonthLabel={data.burnPerMonthLabel}
          netPositionLabel={data.netPositionLabel}
          deltaVsPriorLabel={data.deltaVsPriorLabel}
          bonusChipInline={data.bonusChipInline ?? undefined}
        />
      }
      deltaBreakdown={<DeltaBreakdownBars variant="ahub" bars={data.deltaBars} />}
      attribution={<AttributionPivot variant="ahub" rows={data.attributionRows} />}
      cashflow={<CashflowTileTriple variant="ahub" tiles={data.cashflowTiles} />}
      pivot={
        <AnalyticsHubPivotClient
          axes={data.pivotAxes}
          defaultAxis={data.pivotDefaultAxis}
          rowsByAxis={data.pivotRowsByAxis}
          cidNaFootnote={data.cidNaFootnote}
        />
      }
      signals={<AnalyticsHubSignalsClient signals={data.signals} />}
      aiPanel={
        <AnalyticsHubAiClient
          providers={AI_PROVIDERS}
          scopes={AI_SCOPES}
          defaultProviderId={defaultProvider().id}
        />
      }
      anchorRail={<AnalyticsHubAnchorRailClient />}
    />
  );
}
