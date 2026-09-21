// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 scroll narrative root (Option A merge · HF-2 δ canonical bit-for-bit · D445).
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
// HF-1 · RSC page imports the money formatter DIRECTLY from the server-safe pure lib
// (ARCH §5 · server → bản pure), never through the component barrel (which also re-exports
// 'use client' components). Calling a client-homed fn from the server throws at RSC serialize.
import { ahubSignedMoney } from '@/lib/analytics-hub/money-format';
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
      periods={data.periods}
      verdictSummary={{
        cashPnlLabel: ahubSignedMoney(data.verdict.cashPnl),
        accrualPnlLabel: ahubSignedMoney(data.verdict.accrualPnl),
        healthBucket: data.verdict.healthBucket,
      }}
      trustStrip={<HeaderTrustStrip variant="ahub" {...data.trust} />}
      verdict={<VerdictChipCluster variant="ahub" {...data.verdict} />}
      deltaBreakdown={<DeltaBreakdownBars variant="ahub" {...data.delta} />}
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
      signals={<AnalyticsHubSignalsClient signals={data.signals} resolvedSeed={data.resolvedSeed} />}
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
