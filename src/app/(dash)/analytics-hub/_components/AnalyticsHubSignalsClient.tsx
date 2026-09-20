'use client';

// K-MONEY-HF-δ-2 · client island around SignalList to hold resolve state.

import { SignalList } from '@/components/analytics-hub';
import type { SignalItem } from '@/components/analytics-hub';
import type { ResolvedItem } from '@/components/analytics-hub/SignalList';

export type AnalyticsHubSignalsClientProps = {
  signals: SignalItem[];
  resolvedSeed?: ResolvedItem[];
};

export function AnalyticsHubSignalsClient(props: AnalyticsHubSignalsClientProps) {
  return <SignalList variant="ahub" signals={props.signals} resolvedSeed={props.resolvedSeed} />;
}
