// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 placeholder data source.
// SHIP-DEBT (K-CAMPAIGN-PAY kỳ 5): wire to real prisma queries. Shape here is the
// contract the page consumes · when data wire lands, mock stays as a fallback for
// pre-golive / test contexts. Number values are realistic small-business scale per
// v8 origin §8.

import type {
  AttributionRow,
  CashflowTile,
  DeltaBar,
  HealthBucket,
  PivotAxis,
  PivotRow,
  RunwayBucket,
  SignalItem,
  Severity,
} from '@/components/analytics-hub';
import type { WhyPart, VerdictChip } from '@/components/analytics-hub/VerdictChipCluster';

export type AhubMockData = {
  title: string;
  periodLabel: string;
  dataAsOfLabel: string;
  reconciledUntilLabel: string;
  reconciliationSeverity: Severity;
  unreconciledCount: number;
  healthBucket: HealthBucket;
  netProfitLabel: string;
  whySentence: string;
  cashPnlLabel: string;
  accrualPnlLabel: string;
  runway: RunwayBucket;
  isMtd: boolean;
  modeLabel: 'Accrual' | 'Cash';
  burnPerMonthLabel: string;
  netPositionLabel: string;
  deltaVsPriorLabel: string;
  bonusChipInline: string | null;
  whyParts: WhyPart[];
  verdictChips: VerdictChip[];
  deltaBars: DeltaBar[];
  attributionRows: AttributionRow[];
  cashflowTiles: [CashflowTile, CashflowTile, CashflowTile];
  pivotAxes: readonly PivotAxis[];
  pivotDefaultAxis: PivotAxis;
  pivotRowsByAxis: Record<PivotAxis, PivotRow[]>;
  cidNaFootnote: string;
  signals: SignalItem[];
  resolvedSeed: import('@/components/analytics-hub/SignalList').ResolvedItem[];
};

export function getAnalyticsHubMock(): AhubMockData {
  return {
    title: 'Báo Cáo Tháng',
    periodLabel: 'Tháng 08/2026',
    dataAsOfLabel: 'Dữ liệu đến 08:32 · 20/09/2026',
    reconciledUntilLabel: 'Đã đối soát đến 15/09/2026',
    reconciliationSeverity: 'warn',
    unreconciledCount: 3,
    healthBucket: 'ILLUSION',
    netProfitLabel: '−$12,450',
    whySentence: 'Net −$12K vì Ads +40% át Commission +8%.',
    cashPnlLabel: 'Cash $84,200',
    accrualPnlLabel: 'Accrual $92,700',
    runway: '3-6m',
    isMtd: false,
    modeLabel: 'Accrual',
    burnPerMonthLabel: '$18.5K',
    netPositionLabel: '+$42.1K',
    deltaVsPriorLabel: '−$8.3K',
    bonusChipInline: 'Threshold Advantage +12%',
    whyParts: [
      { kind: 'wtxt', text: 'Net' },
      { kind: 'pR', text: '−$12K' },
      { kind: 'wtxt', text: 'vì' },
      { kind: 'pR', text: 'Ads +40%' },
      { kind: 'wtxt', text: 'át' },
      { kind: 'pG', text: 'Commission +8%' },
    ],
    verdictChips: [
      { key: 'runway', icon: 'hourglass_top', label: 'Trụ được', value: '3–6 tháng', caption: 'Bucket tháng · nguồn Cash on hand chưa nối module.' },
      { key: 'burn', icon: 'local_fire_department', label: 'Đốt / tháng', value: '$18.5K', caption: 'Trung bình Ads + Pay + OpCost trong kỳ.' },
      { key: 'netpos', icon: 'account_balance', label: 'Vị thế ròng', value: '+$42.1K', caption: 'Chờ về − Chưa trả tại /treasury.' },
      { key: 'delta', icon: 'trending_down', label: 'Δ so kỳ trước', value: '−$8.3K', deltaDirection: 'down', caption: 'Kỳ trước Net +$4K → kỳ này Net −$12K.' },
    ],
    deltaBars: [
      { label: 'Ads', deltaSigned: -24800, deltaLabel: '−$24,800', kyThisAmountLabel: 'kỳ này $62,180', impactOnNet: 'negative' },
      { label: 'Commission', deltaSigned: 6200, deltaLabel: '+$6,200', kyThisAmountLabel: 'kỳ này $84,200', impactOnNet: 'positive' },
      { label: 'Pay', deltaSigned: -2760, deltaLabel: '−$2,760', kyThisAmountLabel: 'kỳ này $18,400', impactOnNet: 'negative' },
      { label: 'Tax + Fee', deltaSigned: -820, deltaLabel: '−$820', kyThisAmountLabel: 'kỳ này $4,100', impactOnNet: 'negative' },
      { label: 'OpCost', deltaSigned: -1100, deltaLabel: '−$1,100', kyThisAmountLabel: 'kỳ này $11,970', impactOnNet: 'negative' },
      { label: 'Net', deltaSigned: -23280, deltaLabel: '−$23,280', kyThisAmountLabel: 'kỳ này −$12,450', impactOnNet: 'negative', isNetTotal: true },
    ],
    attributionRows: [
      {
        category: 'Hoa hồng',
        losers: [
          { name: 'Offer HEALTH-M04', deltaLabel: '−$4,120', severity: 'high', href: '/affiliate-offers/16', rec: 'Pause -30%' },
          { name: 'Offer FIN-K11', deltaLabel: '−$1,860', severity: 'med', href: '/affiliate-offers/16' },
        ],
        winners: [
          { name: 'Offer TTBINH-01', deltaLabel: '+$3,860', severity: 'low', href: '/affiliate-offers/16', rec: 'Scale +20%' },
          { name: 'Offer EVER-L02', deltaLabel: '+$1,220', severity: 'low', href: '/affiliate-offers/16' },
        ],
      },
      {
        category: 'Total Ads',
        losers: [
          { name: 'CID 12345', deltaLabel: '−$9,340', severity: 'crit', href: '/affiliate-offers/16', rec: 'Pause -30%' },
          { name: 'CID 24680', deltaLabel: '−$3,110', severity: 'high', href: '/affiliate-offers/16' },
        ],
        winners: [
          { name: 'CID 67890', deltaLabel: '+$2,180', severity: 'low', href: '/affiliate-offers/16' },
        ],
      },
      {
        category: 'Total Pay',
        losers: [
          { name: 'Traffic source Rentee', deltaLabel: '−$1,940', severity: 'med', href: '/affiliate-offers/16' },
        ],
        winners: [],
      },
      { category: 'Tax + Fee', losers: [], winners: [] },
      { category: 'OpCost', losers: [], winners: [] },
    ],
    cashflowTiles: [
      { key: 'incoming', valueLabel: '$31,600', deltaLabel: '▲ +$6,100', deltaDirection: 'up', subLabel: 'so kỳ trước' },
      { key: 'outstanding', valueLabel: '$8,200', deltaLabel: '▼ +$1,450', deltaDirection: 'down', subLabel: 'so kỳ trước' },
      { key: 'netPosition', valueLabel: '+$23,400', deltaLabel: '▲ +$4,650', deltaDirection: 'up', subLabel: 'AR − AP', positive: true },
    ],
    pivotAxes: ['offer', 'cid', 'gateway', 'month', 'category'] as const,
    pivotDefaultAxis: 'offer',
    pivotRowsByAxis: {
      offer: [
        { id: 'off-1', name: 'Offer TTBINH-01', spendLabel: '$18,400', revenueLabel: '$21,260', netLabel: '$2,860', roiLabel: '+15.5%', deltaLabel: 'Δ +$3.8K', badgeSeverity: 'info', actionHref: '/affiliate-offers/16' },
        { id: 'off-2', name: 'Offer HEALTH-M04', spendLabel: '$12,110', revenueLabel: '$7,990', netLabel: '−$4,120', roiLabel: '−34.0%', deltaLabel: 'Δ −$4.1K', badgeSeverity: 'crit', actionHref: '/affiliate-offers/16' },
        { id: 'off-3', name: 'Offer EVER-L02', spendLabel: '$9,800', revenueLabel: '$11,020', netLabel: '$1,220', roiLabel: '+12.4%', deltaLabel: 'Δ +$0.9K', badgeSeverity: 'info', actionHref: '/affiliate-offers/16' },
      ],
      cid: [
        { id: 'cid-12345', name: 'CID 12345', spendLabel: '$9,340', deltaLabel: 'Δ −$1.8K', actionHref: '/affiliate-offers/16' },
        { id: 'cid-67890', name: 'CID 67890', spendLabel: '$2,180', deltaLabel: 'Δ +$0.4K', actionHref: '/affiliate-offers/16' },
      ],
      gateway: [
        { id: 'gw-bidv', name: 'Bank BIDV *1234', spendLabel: '$14,000', revenueLabel: '$15,200', netLabel: '$1,200', roiLabel: '+8.6%', deltaLabel: 'Δ +$0.6K', badgeSeverity: 'info', actionHref: '/treasury/fund' },
      ],
      month: [
        { id: 'm-2026-08', name: 'Tháng 08/2026', spendLabel: '$96,700', revenueLabel: '$84,200', netLabel: '−$12,500', roiLabel: '−12.9%', deltaLabel: 'Δ −$23.3K', badgeSeverity: 'warn' },
      ],
      category: [
        { id: 'cat-health', name: 'Health', spendLabel: '$41,200', revenueLabel: '$28,900', netLabel: '−$12,300', roiLabel: '−29.9%', deltaLabel: 'Δ −$8.6K', badgeSeverity: 'crit' },
        { id: 'cat-finance', name: 'Finance', spendLabel: '$18,600', revenueLabel: '$22,410', netLabel: '$3,810', roiLabel: '+20.5%', deltaLabel: 'Δ +$1.8K', badgeSeverity: 'info' },
      ],
    },
    cidNaFootnote: 'Commission không tách theo CID vì Aff Network trả gộp cho Offer (Q1). Đo hiệu quả CID qua cột Chi và Δ.',
    signals: [
      { id: 'sig-1', severity: 'crit', text: 'CID 12345 vượt ngưỡng chi · Ads tăng 82% · ROI −34% (cân nhắc pause).', estLabel: '~$9.3K' },
      { id: 'sig-2', severity: 'high', text: 'Offer HEALTH-M04 ROI âm 34% · duy trì spend $12K (kỳ này −$4.1K).', estLabel: '~$4.1K' },
      { id: 'sig-3', severity: 'high', text: 'Threshold Advantage · Offer TTBINH-01 vượt tier · gợi ý scale +20%.', estLabel: '+$1.8K', bonusMarker: true },
      { id: 'sig-4', severity: 'med', text: 'Reconciliation trễ 5 ngày · 3 topup BIDV chưa đối soát.', estLabel: '—' },
      { id: 'sig-5', severity: 'med', text: 'CID 24680 tăng chi 34% liền 2 kỳ · ROI đang giảm dần.', estLabel: '~$3.1K' },
      { id: 'sig-6', severity: 'med', text: 'Traffic source Rentee tăng phí 12% mà lượng traffic giảm.', estLabel: '~$1.9K' },
      { id: 'sig-7', severity: 'low', text: 'Gateway Wise USD số dư mỏng dưới $5K · nạp thêm cân nhắc.', estLabel: '—' },
      { id: 'sig-8', severity: 'low', text: 'Offer EVER-L02 traffic giữ ổn định · Winner mềm của kỳ.', estLabel: '+$1.2K' },
      { id: 'sig-9', severity: 'low', text: 'Kỳ này 3 offer chưa đủ 30 ngày baseline · dùng fallback 7d.', estLabel: '—' },
      { id: 'sig-10', severity: 'low', text: 'Aff Network X trả chậm 4 ngày so với kỳ trước · theo dõi.', estLabel: '—' },
    ],
    resolvedSeed: [
      { id: 'r1', severity: 'med', text: 'CID 99001 bật nhưng 0 chi tiêu 5 ngày · đã pause.', dateLabel: '12/08' },
      { id: 'r2', severity: 'low', text: 'Gateway Wise USD yêu cầu re-verify · đã submit.', dateLabel: '08/08' },
      { id: 'r3', severity: 'high', text: 'Offer GAME-X09 tracking lệch 14% · đã hiệu chỉnh.', dateLabel: '03/08' },
    ],
  };
}
