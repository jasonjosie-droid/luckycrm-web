'use client';

// K-MONEY-GRAIN kỳ 4 · δ · client island around SixColPivot to hold axis + currency state.
// HF-δ-2 group B: axes forwarded · rows are numeric PivotRow (moneyS6 formats under USD/Native inside SixColPivot).

import { useState } from 'react';
import { SixColPivot } from '@/components/analytics-hub';
import type { PivotAxis, PivotRow, CurrencyMode } from '@/components/analytics-hub';

export type AnalyticsHubPivotClientProps = {
  axes: readonly PivotAxis[];
  defaultAxis: PivotAxis;
  rowsByAxis: Record<PivotAxis, PivotRow[]>;
  cidNaFootnote?: string;
};

export function AnalyticsHubPivotClient(props: AnalyticsHubPivotClientProps) {
  const [axis, setAxis] = useState<PivotAxis>(props.defaultAxis);
  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>('usd');
  const rows = props.rowsByAxis[axis] ?? [];
  return (
    <SixColPivot
      variant="ahub"
      axes={props.axes}
      axis={axis}
      onAxisChange={setAxis}
      currencyMode={currencyMode}
      onCurrencyModeChange={setCurrencyMode}
      rows={rows}
      cidNaFootnote={props.cidNaFootnote}
    />
  );
}
