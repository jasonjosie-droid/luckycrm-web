// Shared avatar hue utility · MASTER phán Ambig-5 for K-DASH-V2 sub-blocks.
// Deterministic mapping from a name (person / domain / any string) to one of
// 5 category color slots. Does NOT include amber (reserved for Total Ads
// headline per D374/D375). Reserved 5-slot set matches Dashboard v2 mockup accents.
//
// Consumers (single-consumer identity discipline per D376 GUARD):
//   - src/app/(dash)/dashboard/widgets/TopProjectsW11.tsx (K-DASH-V2-TABLE · Domain avatar tile)
//   - src/app/(dash)/dashboard/widgets/side/TasksCard.tsx (K-DASH-V2-BOTTOM · person avatar bubble)
//   - src/app/(dash)/dashboard/widgets/side/TeamActivityCard.tsx (K-DASH-V2-BOTTOM · person avatar)
//
// D376 · palette source: --avatar-*-{bg,fg} Tier 2 semantic aliases at globals.css L2 §2.9
// backed by --raw-avatar-*-{bg,fg} at L1 §1.17. HUE_STYLES map uses var() refs
// (not inline hex) per D334 §1c + theme-guard v4 §1g compliance.

export type CatSlot = 'cyan' | 'orange' | 'violet' | 'green' | 'rose';

const SLOTS: readonly CatSlot[] = ['cyan', 'orange', 'violet', 'green', 'rose'];

/**
 * Deterministic name → slot hash. Same name always maps to same slot across
 * renders and viewers. Null/undefined/empty falls to SLOTS[0] (cyan).
 */
export function avatarHue(name: string | null | undefined): CatSlot {
  if (!name) return SLOTS[0];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SLOTS[h % SLOTS.length];
}

/**
 * Style helpers · returns background + text color CSS var refs for the given slot.
 * Consumers spread into inline style: `style={{ background: HUE_STYLES[slot].bg, color: HUE_STYLES[slot].fg }}`.
 * Value chain: --avatar-*-bg/-fg (L2 §2.9) → --raw-avatar-*-bg/-fg (L1 §1.17) → Tailwind primitive hex.
 * See globals.css L1 §1.17 comment for source hex values (cyan-100/700 · orange-200/700 ·
 * violet-100/800 · emerald-100/800 · pink-100/700).
 */
export const HUE_STYLES: Record<CatSlot, { bg: string; fg: string }> = {
  cyan:   { bg: 'var(--avatar-cyan-bg)',   fg: 'var(--avatar-cyan-fg)'   },
  orange: { bg: 'var(--avatar-orange-bg)', fg: 'var(--avatar-orange-fg)' },
  violet: { bg: 'var(--avatar-violet-bg)', fg: 'var(--avatar-violet-fg)' },
  green:  { bg: 'var(--avatar-green-bg)',  fg: 'var(--avatar-green-fg)'  },
  rose:   { bg: 'var(--avatar-rose-bg)',   fg: 'var(--avatar-rose-fg)'   },
};
