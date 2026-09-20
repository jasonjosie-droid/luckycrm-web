// K-MONEY-HF-δ-2 · Master 9 phán Option C (20/09 HF-2 gap-list δ.0.1)
// Layout is now passthrough — v8 scroll narrative at /analytics-hub root
// renders full-viewport. Phase A subdirs (/commission /net-profit /etc)
// wrap own children with <PhaseAShell/> (moved from here) to preserve
// their h1 + tab bar + timeframe pill + export controls while keeping
// the 6 source-truth guard bindings intact (kt-hf-sync-silent · kt-k10-cash-
// baseline · kt-k8b-canon-surface · money-risk · ia-n7-explain · kt-ui-law G-07).
// K-ANALYTICS-HUB-UNIFY (kỳ 5+ debt) retires Phase A subdirs alongside guard
// migration to v8 section anchors.

import type { ReactNode } from 'react';

export const dynamic = 'force-dynamic';

export default function AnalyticsHubLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
