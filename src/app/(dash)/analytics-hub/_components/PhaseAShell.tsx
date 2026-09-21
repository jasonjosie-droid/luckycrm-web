// K-MONEY-HF-δ-2 · PhaseAShell (Option C · Master 9 phán 20/09)
// Hoisted from layout.tsx to a per-page wrapper so Phase A subdirs
// (/commission /net-profit /top-projects /total-pay /total-ads /expense /ai)
// keep their h1 + TimeframePillShared + TabBar + ExportButton shell while
// /analytics-hub root gets full-viewport v8 scroll narrative via passthrough
// layout.
//
// Async server component · owns session + role gate lookup so page.tsx callers
// only need to `<PhaseAShell>{children}</PhaseAShell>` at the outermost return.
//
// K-ANALYTICS-HUB-UNIFY (kỳ 5+ debt): retire Phase A subdirs alongside migrating
// 6 source-truth guards (kt-hf-sync-silent · kt-k10-cash-baseline ·
// kt-k8b-canon-surface · money-risk · ia-n7-explain · kt-ui-law G-07) to point
// at v8 scroll-narrative section anchors.

import type { ReactNode } from 'react';
import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import type { Timeframe } from '@/lib/dashboard/timeframe';
import TabBar from './TabBar';
import TimeframePillShared from './TimeframePillShared';
import ExportButton from './ExportButton';

export type PhaseAShellProps = {
  children: ReactNode;
  defaultTf?: Timeframe;
};

export async function PhaseAShell({ children, defaultTf = 'MTD' }: PhaseAShellProps) {
  const session = await requireSession();
  const { allowed: leaderOrAbove } = await evaluateWsRole(session, 'LEADER');
  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full">
      <header className="mb-4 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-primary">Analytics Hub</h1>
          <div className="text-xs text-secondary mt-1">
            Soi số theo từng dòng, từng CID, từng ref, từng danh mục.
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <TimeframePillShared defaultActive={defaultTf} />
          <ExportButton />
        </div>
      </header>

      <TabBar leaderOrAbove={leaderOrAbove} />

      <main className="mt-4">{children}</main>
    </div>
  );
}
