'use client';

// K2b · D304 · Widget "Hoa hồng đã nhận" ghim kỳ-chọn−1-tháng cùng độ dài
// (previousRange). Ba số theo Jason nguyên văn 29/08 R1:
//   Headline (lớn):  RECEIVED literal — status='RECEIVED' (đếm bằng
//                    commissionRowUsdReceivedWithCtx server-side)
//   Phụ 1 (nhỏ):     Total Commission — accrual gộp P+A+R
//                    (commissionRowUsdPendingWithCtx server-side)
//   Phụ 2 (nhỏ):     PENDING/APPROVED gộp = Total − RECEIVED (Jason đọc GỘP
//                    2 status literal, KHÔNG tách riêng)
//
// Kỳ hiển thị = ctx.prev (previousRange = kỳ-chọn dịch lùi 1 tháng cùng độ
// dài · GATE G6). Nút "Xem đúng kỳ" toggle sang kỳ picker chọn — client state
// (useState), KHÔNG đổi URL (D304 vế 3), KHÔNG đổi TimeframeControl trang.
//
// Redact: nếu payload block = null (STAFF không moneyVisible) ⇒ return null,
// widget ẨN client-side (D292 GUARD component không tự đọc quyền).
//
// D142 · CẤM `?? 0` — số null render '—' (fmtUsd đã null-safe).
// D272 · nhãn tiền lấy từ MONEY_LABELS.hoaHong (registry KHÔNG có `commission`).

import { useState } from 'react';
import { MONEY_LABELS } from '@/lib/field-registry';
import { Icon } from '@/components/shell/icons';
import { fmtUsd } from '../format';
import type { CommissionWidgetBlock, MoneyBlock } from '@/lib/dashboard/types';
import type { TimeframeRange } from '@/lib/dashboard/timeframe';

// Format kỳ hiển thị: đơn tháng ⇒ "Tháng M/YYYY"; nhiều tháng cùng năm ⇒
// "Tháng M1-M2/YYYY"; custom cross-year ⇒ "YYYY-MM-DD → YYYY-MM-DD".
// Pure-fn — test giáng đột biến vào chính hàm này.
export function formatPeriodLabel(range: TimeframeRange | { fromDate: Date; toDate: Date }): string {
  const from = range.fromDate;
  const to = range.toDate;
  const fY = from.getUTCFullYear();
  const fM = from.getUTCMonth() + 1;
  const tY = to.getUTCFullYear();
  const tM = to.getUTCMonth() + 1;
  if (fY === tY && fM === tM) return `Tháng ${fM}/${fY}`;
  if (fY === tY) return `Tháng ${fM}-${tM}/${fY}`;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return `${iso(from)} → ${iso(to)}`;
}

// Pure-fn compute 3 số hiển thị từ (receivedUsd, earnedUsd).
// PENDING/APPROVED gộp = earnedUsd − receivedUsd (D304 R1 Jason "PENDING/APPROVED" gộp).
// receivedUsd/earnedUsd null (moneyVisible=false đã redact server-side) ⇒ tất cả null;
// hai số khớp nhau ⇒ pendingApprovedUsd = 0 (kỳ chỉ có RECEIVED, hợp lệ).
export function computeWidgetNumbers(receivedUsd: number | null, earnedUsd: number | null): {
  headlineUsd: number | null;
  totalUsd: number | null;
  pendingApprovedUsd: number | null;
} {
  if (receivedUsd == null || earnedUsd == null) {
    return { headlineUsd: null, totalUsd: null, pendingApprovedUsd: null };
  }
  return {
    headlineUsd: receivedUsd,
    totalUsd: earnedUsd,
    pendingApprovedUsd: earnedUsd - receivedUsd,
  };
}

export default function CommissionWidget({
  widget,
  currentRange,
  currentMoney,
}: {
  widget: CommissionWidgetBlock | null;
  // Kỳ picker HIỆN TẠI (dùng khi toggle "Xem đúng kỳ"). Đọc từ payload.money.
  currentRange: TimeframeRange;
  currentMoney: Pick<MoneyBlock, 'commissionReceivedUsd' | 'commissionEarnedUsd'>;
}) {
  const [mode, setMode] = useState<'prev' | 'current'>('prev');

  if (widget == null) return null;

  const activeRange = mode === 'prev' ? widget.range : currentRange;
  const activeReceived = mode === 'prev' ? widget.receivedUsd : currentMoney.commissionReceivedUsd;
  const activeEarned = mode === 'prev' ? widget.earnedUsd : currentMoney.commissionEarnedUsd;
  const { headlineUsd, totalUsd, pendingApprovedUsd } = computeWidgetNumbers(activeReceived, activeEarned);
  const periodLabel = formatPeriodLabel(activeRange);
  const suffix = mode === 'prev' ? 'đã nhận' : 'đã nhận · kỳ chọn';
  const hoaHongLabel = MONEY_LABELS.hoaHong.label;

  return (
    <article
      aria-labelledby="commission-widget-label"
      className="rounded-xl p-5 min-h-[150px] text-white bg-gradient-to-br from-badge-good to-badge-good-hover flex flex-col"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div id="commission-widget-label" className="text-[11px] uppercase tracking-wider text-white/90 flex items-center gap-1.5">
          <Icon name="account_balance_wallet" size={12} /> {hoaHongLabel} {suffix}
        </div>
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'prev' ? 'current' : 'prev'))}
          className="text-[10px] uppercase tracking-wide text-white/85 hover:text-white underline underline-offset-2 whitespace-nowrap"
          aria-label={mode === 'prev' ? 'Xem đúng kỳ đang chọn' : 'Về kỳ mặc định (dịch lùi 1 tháng)'}
        >
          {mode === 'prev' ? 'Xem đúng kỳ' : 'Về kỳ mặc định'}
        </button>
      </div>
      <div className="text-[34px] leading-tight font-semibold tabular-nums">{fmtUsd(headlineUsd)}</div>
      <div className="text-xs text-white/85 mt-1.5">
        {periodLabel}
      </div>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1 mt-2.5 text-[11px] text-white/80">
        <span>Total Commission {fmtUsd(totalUsd)}</span>
        <span>PENDING/APPROVED {fmtUsd(pendingApprovedUsd)}</span>
      </div>
    </article>
  );
}
