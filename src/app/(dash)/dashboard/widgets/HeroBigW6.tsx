'use client';

// W6 · Commission hero (big). Paper card with an inner --cat-orange-stroke
// hero band carrying only the 34px number. Every small-text element
// (label · toggle · sub-line · 3 sub-numbers · gateway breakdown) sits on
// paper — K-DASH-HEADLINE vế 2 executed properly (D333 · MASTER FIX round).
// The hero band uses Jason's anchor #e14a0e; a large-text allowlist entry
// with threshold 3.0 (WCAG 1.4.3 large-text floor) legalises the 4.05 CR
// of white on that ground for the 34px semibold numeral only.
// D327 category triple · D332 mode-aware label refinement.
// USD-frozen — payload already USD-summed, no currency-mode swap needed.
//
// Phase E (2026-08-07 · dọn Δ · A) · MỘT dòng Δ duy nhất, nhãn "vs kỳ trước"
// (nhãn cũ mang chữ 30d là di sản sai S1). Khi user tick ?cmp và payload cung
// cấp `prevAbs` (giá trị tuyệt đối `commissionPrevUsd` CÙNG HỆ all-status với
// `delta30dPct` — fetch-data.ts:899 & :933), NỐI vào dòng Δ gốc:
//     "+12.4% vs kỳ trước ($34,567)"
// Không có `prevAbs` → dòng Δ hiện như cũ, không dấu vết.
// KHÔNG dùng `compare.money.commissionEarnedUsd` (non-DECLINED) — khác hệ.
//
// K2b v2 · D311 clarify D304 (29/08 · sau rollback K2b v1) · MỞ RỘNG shape:
// - Mặc định state='prev' → hiển 4 số của kỳ picker−1-tháng:
//     headline: receivedUsd (RECEIVED literal · status='RECEIVED')
//     hàng phụ: Total (all-status · totalUsd) · Approved (APPROVED literal) · Pending (PENDING literal)
//     nhãn kỳ: "Tháng M/YYYY · thu về" từ w6.prevRange
// - Toggle "Xem đúng kỳ" client state → state='current' hiển commissionUsd
//   (all-status kỳ picker) như hero W6 gốc · 3 số phụ ẨN (Lối P fallback ·
//   4 số current đối xứng defer wave 3 nếu Jason request).
// - 5 D294: Trung tính (giữ token màu) · Thoáng (gap-3) · Focus (headline
//   font-34 primary weight) · Mobile (3 số phụ stack) · Reduced-motion (0
//   animation motion-safe).
// - Hiệu ứng thị giác Jason nhấn: RECEIVED headline emphasis · Approved
//   green success · Pending amber warn · Total neutral.
// - null → "—" (D142 · fmtUsd null-safe).
// - showChip GIỮ (data health signal quan trọng · line 41 · MASTER nhắc).
//
// KHÔNG rename `commissionUsd` (backward-compat consumer
// `analytics-hub/commission/page.tsx:154`).
// KHÔNG đẻ widget mới (RULE-3 · bài học K2b v1 rollback lần 5).

import { useState } from 'react';
import type { HeroW6, DataHealth } from '@/lib/dashboard/types';
import type { TimeframeRange } from '@/lib/dashboard/timeframe';
import { fmtUsd, fmtPctSigned } from '../format';
import DataHealthChip from './DataHealthChip';
import { Icon } from '@/components/shell/icons';

// Format kỳ hiển thị: đơn tháng ⇒ "Tháng M/YYYY"; nhiều tháng cùng năm ⇒
// "Tháng M1-M2/YYYY"; custom cross-year ⇒ "YYYY-MM-DD → YYYY-MM-DD".
// Pure-fn route-scoped — test giáng đột biến vào chính hàm này.
//
// K2b-v2-FIX (29/08 · workflow multi-agent w7ff03uu8 HIGH confidence):
// prevRange xuyên `unstable_cache` (fetch-data.ts:9) + biên client (`'use client'`
// DashboardV1Client.tsx:1 → HeroBigW6.tsx:1) bị serialize `Date → ISO string`.
// Signature union chưa cover string case → `from.getUTCFullYear()` throw
// `TypeError` khi state='prev' (mount mặc định) → React error boundary
// "Có lỗi khi tổng hợp số liệu". Try/catch server-side K2b v2 (fetch-data.ts:
// 1279-1305) KHÔNG cứu vì lỗi ở CLIENT render sau khi payload trả OK.
// Coerce `instanceof Date ? x : new Date(x)` ở CLIENT — 2 dòng minimum delta,
// KHÔNG đụng shape server (timeframe.ts:120-124 giữ Date · fetch-data.ts:1575
// assemble giữ · types.ts:61-65 5 field K2b v2 giữ · A0 GUARD giữ).
export function formatPeriodLabel(range: TimeframeRange | { fromDate: Date; toDate: Date }): string {
  const from = range.fromDate instanceof Date ? range.fromDate : new Date(range.fromDate as unknown as string);
  const to = range.toDate instanceof Date ? range.toDate : new Date(range.toDate as unknown as string);
  const fY = from.getUTCFullYear();
  const fM = from.getUTCMonth() + 1;
  const tY = to.getUTCFullYear();
  const tM = to.getUTCMonth() + 1;
  if (fY === tY && fM === tM) return `Tháng ${fM}/${fY}`;
  if (fY === tY) return `Tháng ${fM}-${tM}/${fY}`;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return `${iso(from)} → ${iso(to)}`;
}

export default function HeroBigW6({
  w6,
  dataHealth,
  prevAbs,
}: {
  w6: HeroW6;
  dataHealth: DataHealth;
  prevAbs?: number | null;
}) {
  // L-2c · HeroBigW6 is only rendered by DashboardV1Client when moneyVisible.
  // Guard here as belt-and-braces for the nullable fields (roi1Avg, byGateway).
  const [mode, setMode] = useState<'prev' | 'current'>('prev');

  const showChip = w6.commissionUsd === 0 && dataHealth.commissionEntriesNonUsd > 0;
  const bg = w6.byGateway;
  const showPrev = prevAbs != null;

  // K2b v2 · state='prev' → 4 số kỳ picker−1-tháng · state='current' → 1 số commissionUsd all-status.
  const isPrevMode = mode === 'prev';
  const headlineUsd = isPrevMode ? (w6.receivedUsd ?? null) : w6.commissionUsd;
  // D332 (K-DASH-HEADLINE) · label conveys WHICH QUANTITY: `Commission Received`
  // for the RECEIVED literal (state='prev'), plain `Commission` for the all-status
  // number (state='current') per GLOSSARY §1. Do not collapse to a constant —
  // stating "Received" over an all-status figure is the same shared-word disease
  // GLOSSARY §1 documents (L24 · D088 · D093 · D125).
  const headlineLabel = isPrevMode ? 'Commission Received' : 'Commission';
  // K2b-v2-FIX · V2 null-guard belt-and-braces trước formatPeriodLabel.
  // FIX-3 · Lối β · null-guard now checks `.from/.to` string form (seam #4
  // narrowed via `Omit<TimeframeRange, 'fromDate' | 'toDate'>` at types.ts:65).
  // Nếu prevRange thiếu 2 field string (payload malformed hoặc pre-K2b v2 shape
  // sau invalidate cache), fallback "—" thay vì cho formatPeriodLabel throw.
  // Bridge construction: consumer builds Date instances from strings and hands
  // formatPeriodLabel the existing `{ fromDate: Date; toDate: Date }` shape —
  // formatPeriodLabel body unchanged (K2b-v2-FIX defensive coerce still guards
  // hypothetical bad-Date callers · A1/A2 landed assertions preserved).
  const periodLabel =
    isPrevMode && w6.prevRange?.from && w6.prevRange?.to
      ? formatPeriodLabel({
          fromDate: new Date(w6.prevRange.from),
          toDate: new Date(w6.prevRange.to),
        })
      : (isPrevMode ? '—' : 'kỳ chọn');

  return (
    <article
      aria-labelledby="w6-label"
      className="rounded-box p-5 min-h-[150px] bg-surface-panel border border-cat-orange-stroke flex flex-col gap-3"
    >
      {/* Header · label + toggle on paper (small text off the coloured band). */}
      <div className="flex items-start justify-between gap-2">
        <div id="w6-label" className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
          <Icon name="card_giftcard" size={12} /> {headlineLabel}
        </div>
        {/* Toggle "Xem đúng kỳ" — client state, không đổi URL (D304 vế 3). */}
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'prev' ? 'current' : 'prev'))}
          className="text-[10px] uppercase tracking-wide text-secondary hover:text-primary underline underline-offset-2 whitespace-nowrap"
          aria-label={isPrevMode ? 'Xem đúng kỳ đang chọn' : 'Về kỳ mặc định (dịch lùi 1 tháng)'}
        >
          {isPrevMode ? 'Xem đúng kỳ' : 'Về kỳ mặc định'}
        </button>
      </div>
      {/* Hero band · 34px semibold number on --cat-orange-stroke (Jason anchor
          hex per D327). White text CR = 4.05; WCAG 1.4.3 large-text 3.0 floor
          governs (24px+ regular or 18.66px+ bold); allowlisted at threshold 3.0
          per D333 — snippet anchors THIS line so any restyle invalidates the
          entry. See tests/theme-allowlist.json for the full reason lineage. */}
      <div className="rounded-selector px-4 py-2 bg-cat-orange-stroke">
        <div className="text-[34px] leading-tight font-semibold tabular-nums text-white">{fmtUsd(headlineUsd)}</div>
      </div>
      {/* Sub-line on paper · period label (prev) or ROI-1 + delta (current). */}
      <div className="text-xs text-secondary">
        {isPrevMode ? periodLabel : (
          <>
            ROI-1 trung bình {w6.roi1Avg == null ? '—' : `${w6.roi1Avg.toFixed(2)}x`}
            {' · '}
            {fmtPctSigned(w6.delta30dPct)} vs kỳ trước
            {showPrev ? ` (${fmtUsd(prevAbs)})` : ''}
          </>
        )}
      </div>
      {/* K2b v2 · 3 số phụ font nhỏ CHỈ khi state='prev' (D311 · 4 số kỳ prev).
          state='current' ẩn 3 số phụ (Lối P fallback · 4 số current đối xứng
          defer wave 3 nếu Jason request). Now on paper (K-DASH-HEADLINE vế 2
          · off the coloured band); phân biệt bằng aria-label + LABEL text. */}
      {isPrevMode && (
        <div className="flex flex-col sm:flex-row flex-wrap gap-x-3 gap-y-1 text-[11px] text-secondary">
          <span>Total <span className="tabular-nums text-primary">{fmtUsd(w6.totalUsd ?? null)}</span></span>
          <span aria-label="Approved">Approved <span className="tabular-nums text-primary">{fmtUsd(w6.approvedUsd ?? null)}</span></span>
          <span aria-label="Pending">Pending <span className="tabular-nums text-primary">{fmtUsd(w6.pendingUsd ?? null)}</span></span>
        </div>
      )}
      {/* Gateway breakdown on paper (Phase E · consumer legacy). */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-secondary">
        <span>PayPal {fmtUsd(bg?.PAYPAL)}</span>
        <span>Wise {fmtUsd(bg?.WISE)}</span>
        <span>Payoneer {fmtUsd(bg?.PAYONEER)}</span>
        <span>Crypto {fmtUsd(bg?.CRYPTO)}</span>
      </div>
      {showChip && (
        <DataHealthChip
          nonUsdCount={dataHealth.commissionEntriesNonUsd}
          entity="commission"
          href="/commission"
        />
      )}
    </article>
  );
}
