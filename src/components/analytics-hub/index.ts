// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 barrel export.

export { AnalyticsHubShell } from './AnalyticsHubShell';
export type { AhubVariant, AnalyticsHubShellProps, AhubVerdictSummary } from './AnalyticsHubShell';
export { s2SpecText } from './AnalyticsHubShell';

export { HeaderTrustStrip } from './HeaderTrustStrip';
export type { HeaderTrustStripProps, Severity } from './HeaderTrustStrip';

export { VerdictChipCluster } from './VerdictChipCluster';
export type {
  VerdictChipClusterProps,
  VerdictModeData,
  WhyPart,
  HealthBucket,
  RunwayBucket,
} from './VerdictChipCluster';

export { DeltaBreakdownBars, buildDeltaBars } from './DeltaBreakdownBars';
// HF-1 · money fns re-exported from the SERVER-SAFE pure lib (NOT the 'use client'
// DeltaBreakdownBars), so client consumers importing via the barrel don't drag a client ref.
export { ahubMoney, ahubSignedMoney } from '@/lib/analytics-hub/money-format';
export type { DeltaBreakdownBarsProps, DeltaBar, DeltaTerm, DeltaTermKey, DeltaModeData } from './DeltaBreakdownBars';

export { AttributionPivot } from './AttributionPivot';
export type { AttributionPivotProps, AttributionRow, AttrCell, AttrSeverity } from './AttributionPivot';

export { CashflowTileTriple } from './CashflowTileTriple';
export type { CashflowTileTripleProps, CashflowTile, CashflowTileKey } from './CashflowTileTriple';

export { SixColPivot, moneyS6, moneyUsd, PIVOT_NATIVE_RATE } from './SixColPivot';
export type { SixColPivotProps, PivotRow, PivotAxis, PivotBadge, CurrencyMode } from './SixColPivot';

export { SignalList } from './SignalList';
export type { SignalListProps, SignalItem, SignalSeverity, ResolvedItem } from './SignalList';

export { AiPanel } from './AiPanel';
export type { AiPanelProps } from './AiPanel';

export { AnchorRail } from './AnchorRail';
export type { AnchorRailProps, AnchorRailItem } from './AnchorRail';

export { SpecAside } from './SpecAside';
export type { SpecAsideProps } from './SpecAside';

export { AnalyticsHubFooter, FOOTER_TITLE, FOOTER_QUESTIONS, FOOTER_KBD_HINT } from './AnalyticsHubFooter';
