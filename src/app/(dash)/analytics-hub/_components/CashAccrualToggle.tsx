'use client';

// K-MONEY-HF-δ-2 · group C · δ.1.11 · S1 Cash | Accrual segmented toggle + the shared
// header-controls state (mode + period) that S1 trust strip / S2 Verdict / S3 Δ breakdown read.
// Canonical Analytics-Hub-v8-canonical.dc.html:
//   line 93-96  <div style="display:flex;background:#f1f5f9;border-radius:8px;padding:2px">
//                 <button style="{{ cashBtn }}">Cash</button><button style="{{ accrualBtn }}">Accrual</button>
//   line 766    seg(on) → padding 6px 12px · radius 6px · 12px/600 · bg #fff|transparent ·
//               color #7c3aed|#64748b · shadow 0 1px 2px rgba(15,23,42,.12)|none
//   line 708-709 setCash / setAccrual · initial state mode:'accrual' (line 565)
//   line 573-578 PERIODS rows (id · label · tag · mtd · recon)
//
// State home: the page is RSC (force-dynamic) and the toggle lives in S1 while S2/S3 are
// mode-dependent, so mode lives in a client context that AnalyticsHubShell mounts inside
// .ahub-root. Period state (PeriodPicker) shares the same provider because S2 reads
// isMtd + periodLabel from the current period and the trust strip reads cur.recon
// (canonical renderVals line 787-791).
// Consumers outside the provider get `null` from useAhubControls() and fall back to props.
//
// ExportPdfButton (δ.1.14) is co-located here: it is the third S1 control and needs a
// client onClick (window.print) that the RSC shell cannot own.

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { MSIcon } from '@/components/shell/icons';

export type AhubMode = 'accrual' | 'cash';

export type AhubPeriodId = 'aug' | 'sep' | 'ytd' | 'custom';

/** Reconciliation state of a period (canonical PERIODS.recon · drives trust-strip dot + open count). */
export type AhubPeriodRecon = 'green' | 'amber' | 'red';

/** Canonical PERIODS row (line 573-578). */
export type AhubPeriod = {
  id: AhubPeriodId;
  label: string;                       // 'Tháng 8/2026' · 'Tháng 9/2026 (MTD)' · 'YTD 2026' · 'Chọn khoảng tùy chỉnh…'
  tag: string;                         // 'đã đóng sổ' · 'chưa đóng sổ' · '' (no chip)
  mtd: boolean;
  recon: AhubPeriodRecon;
};

export type AhubControls = {
  mode: AhubMode;
  setMode: (m: AhubMode) => void;
  periods: readonly AhubPeriod[];
  period: AhubPeriod;
  setPeriodId: (id: AhubPeriodId) => void;
};

const AhubControlsContext = createContext<AhubControls | null>(null);

export type AhubControlsProviderProps = {
  periods: readonly AhubPeriod[];
  initialPeriodId?: AhubPeriodId;      // default: first period (canonical state.period 'aug')
  initialMode?: AhubMode;              // default 'accrual' (canonical line 565)
  children: ReactNode;
};

export function AhubControlsProvider(props: AhubControlsProviderProps) {
  const [mode, setMode] = useState<AhubMode>(props.initialMode ?? 'accrual');
  const [periodId, setPeriodId] = useState<AhubPeriodId>(props.initialPeriodId ?? props.periods[0]?.id ?? 'aug');
  const value = useMemo<AhubControls>(() => {
    const period = props.periods.find((p) => p.id === periodId) ?? props.periods[0];
    return { mode, setMode, periods: props.periods, period, setPeriodId };
  }, [mode, periodId, props.periods]);
  return <AhubControlsContext.Provider value={value}>{props.children}</AhubControlsContext.Provider>;
}

/** null when rendered outside <AhubControlsProvider> — callers fall back to their props. */
export function useAhubControls(): AhubControls | null {
  return useContext(AhubControlsContext);
}

/** canonical line 927: modeLabel = mode==='cash' ? 'Thực thu' : 'Dồn tích' */
export const AHUB_MODE_LABEL: Record<AhubMode, string> = {
  accrual: 'Dồn tích',
  cash: 'Thực thu',
};

export function CashAccrualToggle() {
  const ctl = useAhubControls();
  const mode = ctl?.mode ?? 'accrual';
  return (
    <div className="ahub-s1-seg-group" role="group" aria-label="Cash | Accrual">
      <button
        type="button"
        className="ahub-s1-seg-btn"
        data-active={mode === 'cash' ? 'true' : 'false'}
        aria-pressed={mode === 'cash'}
        onClick={() => ctl?.setMode('cash')}
      >
        Cash
      </button>
      <button
        type="button"
        className="ahub-s1-seg-btn"
        data-active={mode === 'accrual' ? 'true' : 'false'}
        aria-pressed={mode === 'accrual'}
        onClick={() => ctl?.setMode('accrual')}
      >
        Accrual
      </button>
    </div>
  );
}

// δ.1.14 · canonical line 97-99: <button onClick="{{ doPrint }}" …><span picture_as_pdf 16px/> Xuất PDF</button>
export function ExportPdfButton() {
  return (
    <button type="button" className="ahub-s1-cta" onClick={() => window.print()}>
      <MSIcon name="picture_as_pdf" size={16} /> Xuất PDF
    </button>
  );
}
