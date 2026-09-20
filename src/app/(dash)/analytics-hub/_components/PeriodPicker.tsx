'use client';

// K-MONEY-HF-δ-2 · group C · δ.1.12 + δ.1.13 · S1 period picker button + popover.
// Canonical Analytics-Hub-v8-canonical.dc.html:
//   line 75-81  button: calendar_month 16px #7c3aed · {{ periodLabel }} · optional tag chip · expand_more 16px #94a3b8
//   line 83-92  popover: absolute top calc(100% + 6px) right 0 · bg #fff · border #e2e8f0 · r10 ·
//               shadow 0 12px 32px rgba(15,23,42,.14) · padding 5px · min-width 240px · z 70 · column
//   line 797    item: flex space-between gap 10 · bg #f5f3ff|transparent · color #7c3aed|#0f172a · r6 · 8px 12px · 12.5/600
//   line 798-802 tag chip: 10px/700 · r4 · 1px 6px · nowrap · mtd amber #fffbeb/#fde68a/#b45309 · closed green #f0fdf4/#bbf7d0/#047857
//   line 704-707 togglePeriod / pickPeriod: 'custom' → close + toast 'Chọn khoảng tùy chỉnh: date-picker mở ở bản build'
// Period rows + state come from <AhubControlsProvider> (CashAccrualToggle.tsx).

import { useEffect, useId, useRef, useState } from 'react';
import { MSIcon } from '@/components/shell/icons';
import { useAhubControls, type AhubPeriod, type AhubPeriodId } from './CashAccrualToggle';
import { useAhubToast } from './Toast';

export const AHUB_CUSTOM_PERIOD_TOAST = 'Chọn khoảng tùy chỉnh: date-picker mở ở bản build';

function PeriodTag({ period }: { period: AhubPeriod }) {
  if (!period.tag) return null;
  return (
    <span className="ahub-period-tag" data-mtd={period.mtd ? 'true' : 'false'}>
      {period.tag}
    </span>
  );
}

export type PeriodPickerProps = {
  /** Fallback rows when rendered outside <AhubControlsProvider> (static button, no popover). */
  periods?: readonly AhubPeriod[];
};

export function PeriodPicker(props: PeriodPickerProps) {
  const ctl = useAhubControls();
  const showToast = useAhubToast();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const periods = ctl?.periods ?? props.periods ?? [];
  const cur = ctl?.period ?? periods[0];

  // Close on outside pointer-down / Escape (interaction affordance only · no visual change).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!cur) return null;

  const pick = (id: AhubPeriodId) => {
    if (id === 'custom') {
      setOpen(false);
      showToast(AHUB_CUSTOM_PERIOD_TOAST);
      return;
    }
    ctl?.setPeriodId(id);
    setOpen(false);
  };

  return (
    <div className="ahub-period" ref={rootRef}>
      <button
        type="button"
        className="ahub-period-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        <MSIcon name="calendar_month" size={16} className="ahub-period-btn-cal" />
        <span>{cur.label}</span>
        <PeriodTag period={cur} />
        <MSIcon name="expand_more" size={16} className="ahub-period-btn-chev" />
      </button>
      {open ? (
        <div className="ahub-period-menu" id={menuId} role="menu">
          {periods.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={p.id === cur.id}
              className="ahub-period-item"
              data-active={p.id === cur.id ? 'true' : 'false'}
              data-id={p.id}
              onClick={() => pick(p.id)}
            >
              <span>{p.label}</span>
              <PeriodTag period={p} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
