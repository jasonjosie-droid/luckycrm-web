// K-ADS-SCANNER-UX-EXTRACT · O10 OUTBOUND · D357 palette on fixed status chip rows ≤6.
//
// D357: allow per-chip hue triples on a filter chip row whose members are a CLOSED
// MUTUALLY EXCLUSIVE identity set of ≤6. Chrome-mono chip ("Tất cả" / reset) has
// undefined `hueSlot`; hue chips declare `hueSlot: 'orange' | 'green' | 'violet'`.
// Active state uses D331 solid inversion — bg swaps to solid text color, fg to white.
//
// GUARD (enforced downstream via tests + theme-guard):
//   • >6 chips ⇒ BLOCK (row shape violation)
//   • hueSlot value not minted in globals.css ⇒ FIX
//   • `--focus-ring` / `--nav-active-bg` used as chip bg ⇒ FIX (S-18 · they're accent CTA)
//   • chip active state changes HUE (must invert solid, not shift hue) ⇒ FIX (D331)
//   • adjacency <25° OKLCH between two chip hues ⇒ FIX (S-17)
//   • label font-weight <500 on hue chip ⇒ FIX (S-19 · Vietnamese diacritic legibility)

'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/shell/icons';

export type ChipHueSlot = 'orange' | 'green' | 'violet';

export type ChipEntry<V extends string = string> = {
  v: V;
  l: string;
  icon?: IconName;
  hint?: string;
  /**
   * D357: per-chip hue slot from the mint at `globals.css` `--cat-<slot>-{stroke,fill,text}`.
   * Undefined = chrome mono (D357 · Q88 chrome mono B chốt — no `--cat-neutral-*` minted).
   */
  hueSlot?: ChipHueSlot;
};

export type StatusChipRowProps<V extends string = string> = {
  chips: ReadonlyArray<ChipEntry<V>>;
  active: V;
  onChange: (v: V) => void;
  className?: string;
  ariaLabel?: string;
  extraContent?: ReactNode;
};

const CHIP_BASE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--sp-2)',
  padding: 'var(--sp-2) var(--sp-4)',
  fontSize: 12,
  borderRadius: 4,
  cursor: 'pointer',
  fontWeight: 500, // S-19 · Vietnamese diacritic legibility floor
};

// D357 · per-chip hue triple → idle / active pair. Active = D331 solid inversion
// (bg = --cat-<slot>-text, fg = white). Idle keeps fill/stroke/text triple.
// Static per-slot lookup (not template-interpolated var()) so kt-ds-orphan REV can
// trace the var() references back to their declarations in globals.css:336-338.
const HUE_TOKENS: Record<ChipHueSlot, { stroke: string; fill: string; text: string }> = {
  orange: { stroke: 'var(--cat-orange-stroke)', fill: 'var(--cat-orange-fill)', text: 'var(--cat-orange-text)' },
  green:  { stroke: 'var(--cat-green-stroke)',  fill: 'var(--cat-green-fill)',  text: 'var(--cat-green-text)'  },
  violet: { stroke: 'var(--cat-violet-stroke)', fill: 'var(--cat-violet-fill)', text: 'var(--cat-violet-text)' },
};

function chipStyleFor(hueSlot: ChipHueSlot | undefined, active: boolean): CSSProperties {
  if (!hueSlot) {
    // Chrome mono (Q88 B). Undefined `hueSlot` = "Tất cả" / reset chip.
    return active
      ? { ...CHIP_BASE, background: 'var(--action-primary-bg)', color: 'var(--action-primary-fg)', border: '1px solid var(--action-primary-bg)', fontWeight: 700 }
      : { ...CHIP_BASE, background: 'var(--surface-panel)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)' };
  }
  const { stroke, fill, text } = HUE_TOKENS[hueSlot];
  return active
    ? { ...CHIP_BASE, background: text, color: 'white', border: `1px solid ${text}`, fontWeight: 700 }
    : { ...CHIP_BASE, background: fill, color: text, border: `1px solid ${stroke}` };
}

export function StatusChipRow<V extends string = string>({
  chips, active, onChange, className, ariaLabel, extraContent,
}: StatusChipRowProps<V>) {
  if (chips.length > 6) {
    // D357 GUARD — row shape violation. Log + still render so surface never blanks.
    if (typeof console !== 'undefined') console.warn('[StatusChipRow] D357: >6 chips violates row shape');
  }
  return (
    <div
      className={className}
      role="group"
      aria-label={ariaLabel}
      style={{ display: 'flex', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)', flexWrap: 'wrap' }}
    >
      {chips.map((s) => (
        <button
          key={s.v}
          type="button"
          onClick={() => onChange(s.v)}
          title={s.hint}
          aria-pressed={active === s.v}
          style={chipStyleFor(s.hueSlot, active === s.v)}
        >
          {s.icon && <Icon name={s.icon} size={12} />}
          {s.l}
        </button>
      ))}
      {extraContent}
    </div>
  );
}
