// K-MONEY-HF-δ-2 · Analytics Hub v8 shell (RSC · 8-section scroll narrative)
// Rewritten against Analytics-Hub-v8-canonical.dc.html (976 lines).
// Section header pattern: eyebrow "S<n> · <LABEL>" in Geist Mono violet + h2 title + SPEC aside on right.

import type { ReactNode } from 'react';
import { SpecAside } from './SpecAside';
import { AnalyticsHubFooter } from './AnalyticsHubFooter';
import type { HealthBucket } from './VerdictChipCluster';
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
  spec?: string;     // SPEC aside text (Geist Mono · optional · toggled by showSpec)
  anchor?: string;   // canonical data-comment-anchor on the h2 (only S2 carries one · line 118)
};

// Canonical line 122 · S2 SPEC line 2 interpolates the two P&L strings (signedMoney) and
// names the ONE resolved bucket: `badge: bucketOf(cashPnl {{ cashPnlStr }}, accrualPnl
// {{ accrualPnlStr }}) → ILLUSION`. Fed by the optional shell prop `verdictSummary`.
export type AhubVerdictSummary = {
  cashPnlLabel: string;      // canonical cashPnlStr · signedMoney(cashPnl) e.g. "+$46,430"
  accrualPnlLabel: string;   // canonical accrualPnlStr · signedMoney(accrualPnl) e.g. "−$24,570"
  healthBucket: HealthBucket;
};

export function s2SpecText(v: AhubVerdictSummary): string {
  const badgeLine = `badge: bucketOf(cashPnl ${v.cashPnlLabel}, accrualPnl ${v.accrualPnlLabel}) → ${v.healthBucket}`;
  return `SPEC · S2 Kết luận\n${badgeLine}\nnguồn: src/lib/analytics/four-tile.ts · KHÔNG do LLM\nrunway: bucket tháng (Patch B) · nguồn chưa nối module\ninteractive: 0`;
}

const SECTION_SPECS: Record<'s2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8', AhubSectionSpec> = {
  s2: {
    eyebrow: 'S2 · KẾT LUẬN',
    title: 'Kết quả lợi nhuận & sức bền dòng tiền',
    anchor: 'cab7da41fd-h2',   // canonical line 118 · only S2 h2 carries a data-comment-anchor (δ.17)
    // canonical line 121-125 · S2 SPEC line 2 is computed from the REQUIRED verdictSummary in
    // SectionHead (δ.14) — no static/invented fallback baked into SECTION_SPECS.
  },
  s3: {
    eyebrow: 'S3 · PHÂN RÃ BIẾN ĐỘNG',
    title: 'Biến động theo khoản mục',
    spec: 'SPEC · S3 Δ BREAKDOWN\nsắp xếp: |Δ| giảm dần trong khoản mục\nbar: Δ có dấu quanh trục 0 · KHÔNG giá trị tuyệt đối (Patch C)\nmàu: theo tác động lên Net (§5.5) · Net bar theo bucket (Patch L)\ninteractive: 0',
  },
  s4: {
    eyebrow: 'S4 · QUY TRÁCH NHIỆM 5×3',
    title: 'Winner & Loser theo khoản mục',
    spec: 'SPEC · S4 Quy trách nhiệm\ncell: entity · tác động Net · severity dot · deep-link /offers/[id]\nquy ước: impact-on-Net (Patch D) · gợi ý theo quy tắc (Q4)\ninteractive: 1 (row deep-link)',
  },
  s5: {
    eyebrow: 'S5 · VỊ THẾ DÒNG TIỀN',
    title: 'Vị thế tiền mặt cuối kỳ',
    spec: 'SPEC · S5 Vị thế dòng tiền\nvị thế ròng = chờ về − chưa trả\ndeep-link: /treasury\ninteractive: 1 (link Treasury)',
  },
  s6: {
    eyebrow: 'S6 · XẾP HẠNG NHIỀU CHIỀU',
    title: 'Xếp hạng theo chiều phân tích',
    spec: 'SPEC · S6 Xếp hạng\ntrục: 1 chiều · KHÔNG cross-tab 2D (§5.6)\ntheo CID: 4 cột (Patch H) · footnote Q1\nUSD|Native chỉ scope bảng này (D13 · Patch J)\nmở rộng row ≤10 dòng · deep-link Chi tiết Offer\ninteractive: 3 (trục · mở row · tiền tệ)',
  },
  s7: {
    eyebrow: 'S7 · CẢNH BÁO',
    title: 'Cảnh báo cần xử lý',
    spec: 'SPEC · S7 Cảnh báo\nnguồn: AI anomaly thụ động · baseline 7d fallback (Q2)\nđã xử: toggle idempotent · log gập\nAI ngang hàng · KHÔNG verdict (§5.7)\ninteractive: 2 (đã xử · log gập)',
  },
  s8: {
    eyebrow: 'S8 · HỎI AI',
    title: 'Trợ lý phân tích AI',
    spec: 'SPEC · S8 Hỏi AI\nguard: Q7 · hardening + PII mask\nngang hàng S1–S7 · KHÔNG hero · DEMO watermark (Patch I)\ninteractive: 4 (phạm vi · nội dung · model · effort) — Jason yêu cầu',
  },
};

type SectionId = keyof typeof SECTION_SPECS;

function SectionHead({
  id,
  showSpec,
  verdictSummary,
}: {
  id: SectionId;
  showSpec?: boolean;
  verdictSummary?: AhubVerdictSummary;
}) {
  const spec = SECTION_SPECS[id];
  const specText = id === 's2' && verdictSummary ? s2SpecText(verdictSummary) : spec.spec;
  return (
    <div className="ahub-section-head">
      <div>
        <div className="ahub-eyebrow" role="doc-subtitle">{spec.eyebrow}</div>
        <h2 id={`${id}-heading`} className="ahub-h2" data-comment-anchor={spec.anchor}>{spec.title}</h2>
      </div>
      {showSpec && specText ? <SpecAside text={specText} /> : null}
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
  showSpec?: boolean;               // toggles SPEC aside per section (canonical default: true)
  verdictSummary: AhubVerdictSummary; // S2 SPEC line 2 interpolation (canonical line 122) · REQUIRED (δ.14 · no invented fallback)
};

export function AnalyticsHubShell(props: AnalyticsHubShellProps) {
  const showSpec = props.showSpec ?? true;
  const verdictSummary = props.verdictSummary;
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
          <SectionHead id="s2" showSpec={showSpec} verdictSummary={verdictSummary} />
          {props.verdict}
        </section>
        <section id="s3" data-screen-label="S3 Phân rã Δ" className="ahub-section" aria-labelledby="s3-heading">
          <SectionHead id="s3" showSpec={showSpec} />
          {props.deltaBreakdown}
        </section>
        <section id="s4" data-screen-label="S4 Quy trách nhiệm" className="ahub-section" aria-labelledby="s4-heading">
          <SectionHead id="s4" showSpec={showSpec} />
          {props.attribution}
        </section>
        <section id="s5" data-screen-label="S5 Vị thế dòng tiền" className="ahub-section" aria-labelledby="s5-heading">
          <SectionHead id="s5" showSpec={showSpec} />
          {props.cashflow}
        </section>
        <section id="s6" data-screen-label="S6 Xếp hạng nhiều chiều" className="ahub-section" aria-labelledby="s6-heading">
          <SectionHead id="s6" showSpec={showSpec} />
          {props.pivot}
        </section>
        <section id="s7" data-screen-label="S7 Cảnh báo" className="ahub-section" aria-labelledby="s7-heading">
          <SectionHead id="s7" showSpec={showSpec} />
          {props.signals}
        </section>
        <section id="s8" data-screen-label="S8 Hỏi AI" className="ahub-section" aria-labelledby="s8-heading">
          <SectionHead id="s8" showSpec={showSpec} />
          {props.aiPanel}
        </section>
        <AnalyticsHubFooter />
      </main>
      </AhubControlsProvider>
      </AhubToastProvider>
    </div>
  );
}

export { SECTION_SPECS };
