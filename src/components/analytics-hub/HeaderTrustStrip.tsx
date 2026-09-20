'use client';

// K-MONEY-HF-δ-2 · Analytics Hub v8 · trust strip bar under S1 (Patch E)
// Canonical Analytics-Hub-v8-canonical.dc.html line 104-110 + renderVals line 790-791 / 920-925:
//   outer bar  bg #f8fafc · border-bottom #e2e8f0 (AnalyticsHubShell `.ahub-trust`)
//   inner      max-width 1240 · 0 32px · min-height 32 · flex · gap 24 · Geist Mono 11px #64748b
//   cell 1     "Dữ liệu đến <value #0f172a>"
//   cell 2     inline-flex gap 6 · 7px dot (GREEN/WARN/RED by cur.recon) · "Đã đối soát đến <value>"
//   link       margin-left auto · 11px/600 · #7c3aed, GREEN when 0 open · label + open_in_new 12px
//   reconOpen  cur.recon==='green' ? 3 : 7  → reconOpenLabel 'Đã đối soát đủ' | N+' mục chưa đối soát'
// Period-dependent → reads the current period from <AhubControlsProvider>; falls back to props.recon.

import { MSIcon } from '@/components/shell/icons';
import { useAhubControls, type AhubPeriodRecon } from '@/app/(dash)/analytics-hub/_components/CashAccrualToggle';
import type { AhubVariant } from './AnalyticsHubShell';

export type Severity = 'ok' | 'warn' | 'crit';

/** canonical reconDotColor line 791: green → GREEN · amber → WARN · red → RED */
const RECON_SEVERITY: Record<AhubPeriodRecon, Severity> = { green: 'ok', amber: 'warn', red: 'crit' };

export type HeaderTrustStripProps = {
  variant: AhubVariant;
  dataAsOf: string;                                    // '2026-09-19 06:40'
  reconTo: string;                                     // '2026-08-31'
  unreconciledByRecon: Record<AhubPeriodRecon, number>; // canonical line 790 · {green:3, amber:7, red:7}
  recon?: AhubPeriodRecon;                             // fallback outside <AhubControlsProvider>
  reconciliationHref?: string;                         // default /treasury/reconciliation
};

export function HeaderTrustStrip(props: HeaderTrustStripProps) {
  const ctl = useAhubControls();
  const recon: AhubPeriodRecon = ctl?.period.recon ?? props.recon ?? 'green';
  const open = props.unreconciledByRecon[recon];
  const href = props.reconciliationHref ?? '/treasury/reconciliation';
  return (
    <div className="ahub-trust-inner" data-severity={RECON_SEVERITY[recon]}>
      <span>
        Dữ liệu đến <span className="ahub-trust-value">{props.dataAsOf}</span>
      </span>
      <span className="ahub-trust-cell">
        <span className="ahub-trust-dot" aria-hidden="true" />
        Đã đối soát đến <span className="ahub-trust-value">{props.reconTo}</span>
      </span>
      <a className="ahub-trust-link" href={href} data-zero={open === 0 ? 'true' : 'false'}>
        {open === 0 ? 'Đã đối soát đủ' : `${open} mục chưa đối soát`} <MSIcon name="open_in_new" size={12} />
      </a>
    </div>
  );
}
