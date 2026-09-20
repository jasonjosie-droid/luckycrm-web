// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S1 trust strip (Patch E)
// 32-px strip below S1 header · "Dữ liệu đến ..." + "Đã đối soát đến ..." + severity dot +
// deep-link "N mục chưa đối soát → /treasury/reconciliation".

import type { AhubVariant } from './AnalyticsHubShell';

export type Severity = 'ok' | 'warn' | 'crit';

export type HeaderTrustStripProps = {
  variant: AhubVariant;
  dataAsOfLabel: string;              // Formatted VI · "Dữ liệu đến 08:32 · 20/09/2026"
  reconciledUntilLabel: string;       // Formatted VI · "Đã đối soát đến 15/09/2026"
  severity: Severity;
  unreconciledCount: number;
  reconciliationHref?: string;        // default /treasury/reconciliation
};

const SEVERITY_LABEL: Record<Severity, string> = {
  ok: 'Đối soát khớp',
  warn: 'Đối soát trễ',
  crit: 'Đối soát lệch',
};

export function HeaderTrustStrip(props: HeaderTrustStripProps) {
  const href = props.reconciliationHref ?? '/treasury/reconciliation';
  return (
    <div className="ahub-trust-strip" data-severity={props.severity}>
      <span className="ahub-trust-cell ahub-trust-dataasof">{props.dataAsOfLabel}</span>
      <span className="ahub-trust-sep" aria-hidden="true">·</span>
      <span className="ahub-trust-cell ahub-trust-reconciled">
        <span className="ahub-trust-dot" aria-hidden="true" />
        <span className="ahub-trust-sronly">{SEVERITY_LABEL[props.severity]}</span>
        {props.reconciledUntilLabel}
      </span>
      {props.unreconciledCount > 0 ? (
        <>
          <span className="ahub-trust-sep" aria-hidden="true">·</span>
          <a className="ahub-trust-link" href={href}>
            {props.unreconciledCount} mục chưa đối soát →
          </a>
        </>
      ) : null}
    </div>
  );
}
