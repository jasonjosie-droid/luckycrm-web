// K-AFFOFF-V2-β · D381 · Workflow ladder chips for /affiliate-offers stage filter.
//
// Semantically distinct from StatusChipRow (D357 · filter-tool chip row · ≤6 rectangle).
// This is a LIFECYCLE-STAGE bar: 4 chevron-clipped chips (Research→Pause) + separator
// + 3 aux flat chips (Stop/Rejected/Scam) + separator + primary "All" reset button.
//
// Spec: plans/20260908-affoff-v2/VERIFY/Affiliate Offers v2.baked.html:168-199.
// Renders server-side via form-GET submission — each stage button submits with
// name="stage" and its own value. "All" submits value="" to clear the filter.
//
// D380 §WORKFLOW-LADDER GUARD: MAX_LADDER_CHIPS = 7 (runtime throw beyond).
// D381 GUARD: SOLE consumer of --ladder-* tokens (see globals.css K-AFFOFF-V2-β block).

import { MSIcon, type MSIconName } from '@/components/shell/icons';

export const MAX_LADDER_CHIPS = 7;

export type LadderStageKey = 'research' | 'testing' | 'scale' | 'pause' | 'stop' | 'rejected' | 'scam';

export type LadderChip = {
  key: LadderStageKey;
  label: string;
  count: number;
  active: boolean;
  icon: MSIconName;
};

export type WorkflowLadderChipsProps = {
  chips: LadderChip[];
  allActive: boolean;
  allCount: number;
  action: string;
  hiddenParams?: Record<string, string>;
};

// Fixed spec layout — 4 chevron + 3 aux flat (spec:170-198).
const CHEVRON_KEYS: readonly LadderStageKey[] = ['research', 'testing', 'scale', 'pause'];
const FLAT_KEYS: readonly LadderStageKey[] = ['stop', 'rejected', 'scam'];
const CHEVRON_POS_CLASS = ['ladder-chevron-first', 'ladder-chevron-mid-a', 'ladder-chevron-mid-b', 'ladder-chevron-last'] as const;

export function WorkflowLadderChips({ chips, allActive, allCount, action, hiddenParams }: WorkflowLadderChipsProps) {
  if (chips.length > MAX_LADDER_CHIPS) {
    throw new Error(`WorkflowLadderChips: chips.length ${chips.length} exceeds MAX_LADDER_CHIPS=${MAX_LADDER_CHIPS} (D380 §WORKFLOW-LADDER GUARD)`);
  }

  const chipMap = new Map(chips.map((c) => [c.key, c]));
  const chevronRow = CHEVRON_KEYS.map((k) => chipMap.get(k)).filter((c): c is LadderChip => Boolean(c));
  const flatRow = FLAT_KEYS.map((k) => chipMap.get(k)).filter((c): c is LadderChip => Boolean(c));

  return (
    <form method="GET" action={action} className="ladder-form">
      {hiddenParams &&
        Object.entries(hiddenParams).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      <div className="ladder-row">
        {chevronRow.length > 0 && (
          <div className="ladder-chevron-group">
            {chevronRow.map((chip, i) => (
              <button
                key={chip.key}
                type="submit"
                name="stage"
                value={chip.key}
                className={`ladder-chip ${CHEVRON_POS_CLASS[i]} ladder-chip-${chip.key}`}
                aria-pressed={chip.active}
              >
                <MSIcon name={chip.icon} size={15} />
                {chip.label}
                {' '}
                <b className="ladder-count">{chip.count}</b>
              </button>
            ))}
          </div>
        )}
        <span className="ladder-separator" aria-hidden="true" />
        {flatRow.length > 0 && (
          <div className="ladder-flat-group">
            {flatRow.map((chip) => (
              <button
                key={chip.key}
                type="submit"
                name="stage"
                value={chip.key}
                className={`ladder-flat ladder-flat-${chip.key}`}
                aria-pressed={chip.active}
              >
                <MSIcon name={chip.icon} size={15} />
                {chip.label}
                {' '}
                <span className={chip.count > 0 ? 'ladder-count' : 'ladder-count-mute'}>{chip.count}</span>
              </button>
            ))}
          </div>
        )}
        <span className="ladder-separator" aria-hidden="true" />
        <button
          type="submit"
          name="stage"
          value=""
          className="ladder-primary"
          aria-pressed={allActive}
        >
          All <span className="ladder-primary-count">{allCount}</span>
        </button>
      </div>
    </form>
  );
}
