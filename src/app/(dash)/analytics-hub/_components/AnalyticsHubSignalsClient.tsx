'use client';

// K-MONEY-GRAIN kỳ 4 · δ · client island around SignalList to hold resolve state.

import { SignalList } from '@/components/analytics-hub';
import type { SignalItem } from '@/components/analytics-hub';

export type AnalyticsHubSignalsClientProps = {
  signals: SignalItem[];
};

export function AnalyticsHubSignalsClient(props: AnalyticsHubSignalsClientProps) {
  return <SignalList variant="ahub" signals={props.signals} />;
}
