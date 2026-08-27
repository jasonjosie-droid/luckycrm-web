// Analytics Hub · Phase B · Net Profit waterfall (server SVG).
// commission → -totalPay/totalAds → -taxFee → -opCost → netProfit.
// H2 · aggregate luôn USD (D13).
//
// K9a · V3-FIX-1 (D133b · §0.1e): `WaterfallBlock` + `Step` đã dời sang
// `src/components/charts/WaterfallBlock.tsx` để `/treasury/reconciliation` tái
// dùng mà KHÔNG import chéo private `_components/` của route này (CẤM · §0.1e
// vế 3 — di dời được). File này giờ CHỈ khai `WaterfallChart` (Cash/Accrual P&L
// riêng của Net Profit), tuỳ chọn fmtValue = fmtUsdCompact.

import { fmtUsdCompact } from '../../_components/format';
import { WaterfallBlock, type Step } from '@/components/charts/WaterfallBlock';
import { MONEY_LABELS } from '@/lib/field-registry';

type Props = {
  commissionUsd: number;
  totalPayUsd: number;
  // D208 · HF-1 (23/08) · v2 accrual grain (netCost diff per-period).
  // Nhãn UI vẫn "- Total Ads" (GLOSSARY §1 v2) — chỉ tên prop đổi.
  netCostAccrualUsd: number;
  taxFeeUsd: number;
  opCostUsd: number;
  cashPnlUsd: number;
  accrualPnlUsd: number;
};

export default function WaterfallChart(props: Props) {
  const cash: Step[] = [
    { label: 'Commission', delta: props.commissionUsd, kind: 'start' },
    { label: `- ${MONEY_LABELS.totalPay.label}`, delta: -props.totalPayUsd, kind: 'sub' },
    { label: '- Tax + Fee', delta: -props.taxFeeUsd, kind: 'sub' },
    { label: '- OpCost', delta: -props.opCostUsd, kind: 'sub' },
    { label: 'Cash P&L', delta: props.cashPnlUsd, kind: 'end' },
  ];
  const accrual: Step[] = [
    { label: 'Commission', delta: props.commissionUsd, kind: 'start' },
    { label: `- ${MONEY_LABELS.totalAds.label}`, delta: -props.netCostAccrualUsd, kind: 'sub' },
    { label: '- Tax + Fee', delta: -props.taxFeeUsd, kind: 'sub' },
    { label: '- OpCost', delta: -props.opCostUsd, kind: 'sub' },
    { label: 'Accrual P&L', delta: props.accrualPnlUsd, kind: 'end' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <WaterfallBlock title="Cash P&L breakdown" steps={cash} fmtValue={fmtUsdCompact} />
      <WaterfallBlock title="Accrual P&L breakdown" steps={accrual} fmtValue={fmtUsdCompact} />
    </div>
  );
}
