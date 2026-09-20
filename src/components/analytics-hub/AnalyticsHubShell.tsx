// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 shell (RSC · 8-section scroll narrative)
// D440 PATH B route-scoped .ahub-* classes · variant='ahub' prop chain.

import type { ReactNode } from 'react';

export type AhubVariant = 'ahub';

export type AnalyticsHubShellProps = {
  variant: AhubVariant;
  title: string;                    // "Báo Cáo Tháng" default
  periodLabel: string;              // e.g. "Tháng 08/2026"
  headerControls: ReactNode;        // S1 kỳ picker + Cash|Accrual + Export PDF (Native|USD moved to S6 per Patch J)
  trustStrip: ReactNode;            // S1' Patch E · reconciliation strip
  verdict: ReactNode;               // S2
  deltaBreakdown: ReactNode;        // S3
  attribution: ReactNode;           // S4
  cashflow: ReactNode;              // S5
  pivot: ReactNode;                 // S6 · client
  signals: ReactNode;               // S7 · client
  aiPanel: ReactNode;               // S8 · client
  anchorRail: ReactNode;            // sticky right rail · 8 dots
};

export function AnalyticsHubShell(props: AnalyticsHubShellProps) {
  return (
    <div className="ahub-root" data-variant={props.variant}>
      <header className="ahub-s1" id="s1">
        <div className="ahub-s1-title">
          <h1 className="ahub-h1">{props.title}</h1>
          <span className="ahub-s1-period">{props.periodLabel}</span>
        </div>
        <div className="ahub-s1-controls">{props.headerControls}</div>
      </header>
      <div className="ahub-trust" role="status" aria-live="polite">
        {props.trustStrip}
      </div>
      <main className="ahub-main">
        <section id="s2" className="ahub-section ahub-s2" aria-labelledby="s2-heading">
          <h2 id="s2-heading" className="ahub-h2 ahub-vh">Verdict</h2>
          {props.verdict}
        </section>
        <section id="s3" className="ahub-section ahub-s3" aria-labelledby="s3-heading">
          <h2 id="s3-heading" className="ahub-h2">Phân rã Δ</h2>
          {props.deltaBreakdown}
        </section>
        <section id="s4" className="ahub-section ahub-s4" aria-labelledby="s4-heading">
          <h2 id="s4-heading" className="ahub-h2">Ai là Loser · Winner</h2>
          {props.attribution}
        </section>
        <section id="s5" className="ahub-section ahub-s5" aria-labelledby="s5-heading">
          <h2 id="s5-heading" className="ahub-h2">Vị thế dòng tiền</h2>
          {props.cashflow}
        </section>
        <section id="s6" className="ahub-section ahub-s6" aria-labelledby="s6-heading">
          <h2 id="s6-heading" className="ahub-h2">Xếp hạng theo lát cắt</h2>
          {props.pivot}
        </section>
        <section id="s7" className="ahub-section ahub-s7" aria-labelledby="s7-heading">
          <h2 id="s7-heading" className="ahub-h2">Tín hiệu bất thường</h2>
          {props.signals}
        </section>
        <section id="s8" className="ahub-section ahub-s8" aria-labelledby="s8-heading">
          <h2 id="s8-heading" className="ahub-h2">Hỏi AI</h2>
          {props.aiPanel}
        </section>
      </main>
      <aside className="ahub-rail" aria-label="Điều hướng section">
        {props.anchorRail}
      </aside>
    </div>
  );
}
