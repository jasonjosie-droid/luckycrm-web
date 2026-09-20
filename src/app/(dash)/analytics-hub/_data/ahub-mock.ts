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
        category: 'Commission',
        loser: { label: 'Offer HEALTH-M04', impactOnNetLabel: '−$4,120', rawLabel: 'raw −$4,120 revenue', deepLinkHref: '/affiliate-offers/16' },
        winner: { label: 'Offer TTBINH-01', impactOnNetLabel: '+$3,860', rawLabel: 'raw +$3,860 revenue', deepLinkHref: '/affiliate-offers/16' },
      },
      {
        category: 'Ads',
        loser: { label: 'CID 12345', impactOnNetLabel: '−$9,340 tác động', rawLabel: 'raw +$9,340 chi', deepLinkHref: '/affiliate-offers/16' },
        winner: { label: 'CID 67890', impactOnNetLabel: '+$2,180 tác động', rawLabel: 'raw −$2,180 chi', deepLinkHref: '/affiliate-offers/16' },
      },
      {
        category: 'Pay',
        loser: { label: 'Traffic source Rentee', impactOnNetLabel: '−$1,940 tác động', deepLinkHref: '/affiliate-offers/16' },
        winner: null,
      },
      { category: 'Tax + Fee', loser: null, winner: null },
      { category: 'OpCost', loser: null, winner: null },
    ],
    cashflowTiles: [
      { key: 'runway', bucketLabel: '3–6 tháng', caption: 'Nguồn Cash on hand chưa nối module. Xem /treasury để cập nhật.', href: '/treasury/fund' },
      { key: 'cashOnHand', valueLabel: '$182,450', deltaLabel: 'Δ −$4.1K', href: '/treasury/fund' },
      { key: 'monthlyBurn', valueLabel: '$18,540', deltaLabel: 'Δ +$1.2K', href: '/treasury/reconciliation' },
    ],
    pivotAxes: ['offer', 'cid', 'gateway', 'refLink', 'month', 'category'] as const,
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
      refLink: [
        { id: 'ref-EVR-TTBINH-01-L01', name: 'EVR-TTBINH-01-L01', spendLabel: '$8,400', revenueLabel: '$10,120', netLabel: '$1,720', roiLabel: '+20.5%', deltaLabel: 'Δ +$1.2K', badgeSeverity: 'info', actionHref: '/affiliate-offers/16' },
      ],
      month: [
        { id: 'm-2026-08', name: 'Tháng 08/2026', spendLabel: '$96,700', revenueLabel: '$84,200', netLabel: '−$12,500', roiLabel: '−12.9%', deltaLabel: 'Δ −$23.3K', badgeSeverity: 'warn' },
      ],
      category: [
        { id: 'cat-health', name: 'Health', spendLabel: '$41,200', revenueLabel: '$28,900', netLabel: '−$12,300', roiLabel: '−29.9%', deltaLabel: 'Δ −$8.6K', badgeSeverity: 'crit' },
        { id: 'cat-finance', name: 'Finance', spendLabel: '$18,600', revenueLabel: '$22,410', netLabel: '$3,810', roiLabel: '+20.5%', deltaLabel: 'Δ +$1.8K', badgeSeverity: 'info' },
      ],
    },
    cidNaFootnote: 'CID N/A dùng Offer-level. Commission không breakdown theo CID vì Aff Network trả gộp per Offer.',
    signals: [
      {
        id: 'sig-1',
        severity: 'crit',
        label: 'CID 12345 vượt ngưỡng chi',
        body: 'Ads spend CID 12345 tăng 82% so với kỳ trước · ROI hiện âm 34%. Cân nhắc pause / giới hạn ngân sách.',
        impactLabel: 'Ước ~$9.3K tác động Net',
        bonusMarker: false,
      },
      {
        id: 'sig-2',
        severity: 'warn',
        label: 'Threshold Advantage · Offer TTBINH-01',
        body: 'Offer đã vượt ngưỡng payout tier · gợi ý scale +20% trong kỳ tiếp theo.',
        impactLabel: 'Ước +$1.8K nếu scale',
        bonusMarker: true,
      },
      {
        id: 'sig-3',
        severity: 'info',
        label: 'Reconciliation trễ 5 ngày',
        body: '3 topup chưa đối soát với BIDV. Xem /treasury/reconciliation để cập nhật.',
      },
    ],
  };
}
