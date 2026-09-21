// K-MONEY-HF-δ-2 · Analytics Hub v8 shell (RSC · 8-section scroll narrative)
// Rewritten against Analytics-Hub-v8-canonical.dc.html (976 lines).
// Section header pattern: eyebrow "S<n> · <LABEL>" in Geist Mono violet + h2 title.
// K-MONEY-HF (2026-09-21 · D445 carve-out): the mockup's design-spec annotation
// layer (per-section spec asides + the hanging-questions footer) was scaffolding,
// not shippable UI — stripped. Real eyebrow/title/anchor + every section stay.

import type { ReactNode } from 'react';
import {
  AhubControlsProvider,
  CashAccrualToggle,
  ExportPdfButton,
  type AhubMode,
  type AhubPeriod,
  type AhubPeriodId,
} from '@/app/(dash)/analytics-hub/_components/CashAccrualToggle';
import { PeriodPicker } from '@/app/(dash)/analytics-hub/_components/PeriodPicker';
import { AhubToastProvider } from '@/app/(dash)/analytics-hub/_components/Toast';

export type AhubVariant = 'ahub';

export type AhubSectionSpec = {
  eyebrow: string;   // "S2 · KẾT LUẬN"
  title: string;     // "Kết quả lợi nhuận & sức bền dòng tiền"
  anchor?: string;   // canonical data-comment-anchor on the h2 (only S2 carries one · line 118)
};

const SECTION_SPECS: Record<'s2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8', AhubSectionSpec> = {
  s2: {
    eyebrow: 'S2 · KẾT LUẬN',
    title: 'Kết quả lợi nhuận & sức bền dòng tiền',
    anchor: 'cab7da41fd-h2',   // canonical line 118 · only S2 h2 carries a data-comment-anchor (δ.17)
  },
  s3: {
    eyebrow: 'S3 · PHÂN RÃ BIẾN ĐỘNG',
    title: 'Biến động theo khoản mục',
  },
  s4: {
    eyebrow: 'S4 · QUY TRÁCH NHIỆM 5×3',
    title: 'Winner & Loser theo khoản mục',
  },
  s5: {
    eyebrow: 'S5 · VỊ THẾ DÒNG TIỀN',
    title: 'Vị thế tiền mặt cuối kỳ',
  },
  s6: {
    eyebrow: 'S6 · XẾP HẠNG NHIỀU CHIỀU',
    title: 'Xếp hạng theo chiều phân tích',
  },
  s7: {
    eyebrow: 'S7 · CẢNH BÁO',
    title: 'Cảnh báo cần xử lý',
  },
  s8: {
    eyebrow: 'S8 · HỎI AI',
    title: 'Trợ lý phân tích AI',
  },
};

type SectionId = keyof typeof SECTION_SPECS;

function SectionHead({ id }: { id: SectionId }) {
  const spec = SECTION_SPECS[id];
  return (
    <div className="ahub-section-head">
      <div>
        <div className="ahub-eyebrow" role="doc-subtitle">{spec.eyebrow}</div>
        <h2 id={`${id}-heading`} className="ahub-h2" data-comment-anchor={spec.anchor}>{spec.title}</h2>
      </div>
    </div>
  );
}

export type AnalyticsHubShellProps = {
  variant: AhubVariant;
  title: string;                    // "Báo Cáo Tháng"
  periods: readonly AhubPeriod[];   // S1 PeriodPicker rows (canonical PERIODS line 573-578)
  initialPeriodId?: AhubPeriodId;   // default first row ('aug')
  initialMode?: AhubMode;           // default 'accrual' (canonical line 565)
  trustStrip: ReactNode;            // Patch E reconciliation strip (HeaderTrustStrip renders .ahub-trust-inner)
  verdict: ReactNode;               // S2
  deltaBreakdown: ReactNode;        // S3
  attribution: ReactNode;           // S4
  cashflow: ReactNode;              // S5
  pivot: ReactNode;                 // S6 · client
  signals: ReactNode;               // S7 · client
  aiPanel: ReactNode;               // S8 · client
  anchorRail: ReactNode;            // sticky right rail · 8 dots + hover labels
};

export function AnalyticsHubShell(props: AnalyticsHubShellProps) {
  return (
    <div className="ahub-root" data-variant={props.variant}>
      {/* Toast (canonical line 33-35) renders first inside .ahub-root · showToast via useAhubToast() */}
      <AhubToastProvider>
      {/* Mode + period state shared by S1 controls · trust strip · S2 · S3 (canonical state line 565) */}
      <AhubControlsProvider periods={props.periods} initialPeriodId={props.initialPeriodId} initialMode={props.initialMode}>
      {/* Anchor rail + hamburger · canonical line 33-66 · FIRST siblings inside .ahub-root, before S1 (δ.12 · DOM + keyboard tab order precede S1-S8) */}
      {props.anchorRail}
      {/* S1 · canonical line 68-102 */}
      <header id="s1" className="ahub-s1" data-screen-label="S1 Header">
        <div className="ahub-s1-inner">
          <div className="ahub-s1-title">
            <h1 className="ahub-h1">{props.title}</h1>
            <span className="ahub-s1-byline">LKCRM · Analytics Hub v8</span>
            {/* Honest interim marker: S2–S8 render SAMPLE numbers until a data-wiring
                block lands. Prints too (no data-noprint) so exported reports stay honest. */}
            <span className="ahub-demo-badge" role="note">DEMO · dữ liệu mẫu — chưa nối nguồn thật</span>
          </div>
          <div className="ahub-s1-controls" data-noprint="1">
            <PeriodPicker />
            <CashAccrualToggle />
            <ExportPdfButton />
          </div>
        </div>
      </header>
      {/* Trust strip bar · canonical line 104-110 (outer full-width bar · inner 1240 wrapper from HeaderTrustStrip) */}
      <div className="ahub-trust" data-noprint="1" role="status" aria-live="polite">
        {props.trustStrip}
      </div>
      <main className="ahub-main">
        <section id="s2" data-screen-label="S2 Kết luận" className="ahub-section" aria-labelledby="s2-heading">
          <SectionHead id="s2" />
          {props.verdict}
        </section>
        <section id="s3" data-screen-label="S3 Phân rã Δ" className="ahub-section" aria-labelledby="s3-heading">
          <SectionHead id="s3" />
          {props.deltaBreakdown}
        </section>
        <section id="s4" data-screen-label="S4 Quy trách nhiệm" className="ahub-section" aria-labelledby="s4-heading">
          <SectionHead id="s4" />
          {props.attribution}
        </section>
        <section id="s5" data-screen-label="S5 Vị thế dòng tiền" className="ahub-section" aria-labelledby="s5-heading">
          <SectionHead id="s5" />
          {props.cashflow}
        </section>
        <section id="s6" data-screen-label="S6 Xếp hạng nhiều chiều" className="ahub-section" aria-labelledby="s6-heading">
          <SectionHead id="s6" />
          {props.pivot}
        </section>
        <section id="s7" data-screen-label="S7 Cảnh báo" className="ahub-section" aria-labelledby="s7-heading">
          <SectionHead id="s7" />
          {props.signals}
        </section>
        <section id="s8" data-screen-label="S8 Hỏi AI" className="ahub-section" aria-labelledby="s8-heading">
          <SectionHead id="s8" />
          {props.aiPanel}
        </section>
      </main>
      </AhubControlsProvider>
      </AhubToastProvider>
    </div>
  );
}

export { SECTION_SPECS };
