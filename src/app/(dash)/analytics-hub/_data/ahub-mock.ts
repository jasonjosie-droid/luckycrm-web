// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 placeholder data source.
// SHIP-DEBT (K-CAMPAIGN-PAY kỳ 5): wire to real prisma queries. Shape here is the
// contract the page consumes · when data wire lands, mock stays as a fallback for
// pre-golive / test contexts. Number values are realistic small-business scale per
// v8 origin §8.

import type {
  AttributionRow,
  CashflowTile,
  HeaderTrustStripProps,
  DeltaBreakdownBarsProps,
  PivotAxis,
  PivotRow,
  RunwayBucket,
  SignalItem,
  VerdictChipClusterProps,
} from '@/components/analytics-hub';
import type { DeltaModeData } from '@/components/analytics-hub/DeltaBreakdownBars';
import type { AhubMode, AhubPeriod } from '../_components/CashAccrualToggle';

// ─── S1 · PERIODS (canonical line 573-578 · verbatim) ────────────────────────
export const AHUB_PERIODS: readonly AhubPeriod[] = [
  { id: 'aug', label: 'Tháng 8/2026', tag: 'đã đóng sổ', mtd: false, recon: 'green' },
  { id: 'sep', label: 'Tháng 9/2026 (MTD)', tag: 'chưa đóng sổ', mtd: true, recon: 'amber' },
  { id: 'ytd', label: 'YTD 2026', tag: '', mtd: false, recon: 'amber' },
  { id: 'custom', label: 'Chọn khoảng tùy chỉnh…', tag: '', mtd: false, recon: 'green' },
];

// ─── S2/S3 · DATA (canonical line 580-599 · Patch A four-tile.ts signatures) ──
// cashPnl    = Comm received − Total Pay − Tax − OpCost = 78,100−15,600−4,100−11,970 = +46,430
// accrualPnl = Comm accrual  − Total Ads − Tax − OpCost = 84,200−92,700−4,100−11,970 = −24,570
// bucketOf(+46,430, −24,570) → ILLUSION
const AHUB_DATA: Record<AhubMode, DeltaModeData> = {
  accrual: {
    pnl: -24570,
    delta: -20000,
    terms: [
      { key: 'ads', label: 'Total Ads', dir: 'cost', value: 92700, delta: 26490, pct: 40.0 },
      { key: 'comm', label: 'Hoa hồng (dồn tích)', dir: 'income', value: 84200, delta: 6240, pct: 8.0 },
      { key: 'opcost', label: 'OpCost', dir: 'cost', value: 11970, delta: -430, pct: -3.5 },
      { key: 'tax', label: 'Tax + Fee', dir: 'cost', value: 4100, delta: 180, pct: 4.6 },
    ],
  },
  cash: {
    pnl: 46430,
    delta: 3300,
    terms: [
      { key: 'comm', label: 'Hoa hồng (về TK)', dir: 'income', value: 78100, delta: 4900, pct: 6.7 },
      { key: 'pay', label: 'Total Pay (đã trả)', dir: 'cost', value: 15600, delta: 1850, pct: 13.5 },
      { key: 'opcost', label: 'OpCost', dir: 'cost', value: 11970, delta: -430, pct: -3.5 },
      { key: 'tax', label: 'Tax + Fee', dir: 'cost', value: 4100, delta: 180, pct: 4.6 },
    ],
  },
};

// canonical cashOnHand 86,400 (line 785) · burn = max(0, −accrualPnl) (line 793) ·
// months = cashOnHand / burn (line 794) → runwayBucket (line 699)
const AHUB_CASH_ON_HAND = 86400;
const AHUB_BURN = Math.max(0, -AHUB_DATA.accrual.pnl);
const AHUB_RUNWAY_MONTHS = AHUB_BURN > 0 ? AHUB_CASH_ON_HAND / AHUB_BURN : 99;
function runwayBucket(m: number): RunwayBucket {
  if (m < 1) return '<1m';
  if (m < 3) return '1-3m';
  if (m < 6) return '3-6m';
  if (m < 12) return '6-12m';
  return '>12m';
}

export type AhubMockData = {
  title: string;
  periods: readonly AhubPeriod[];
  trust: Omit<HeaderTrustStripProps, 'variant'>;
  verdict: Omit<VerdictChipClusterProps, 'variant'>;
  delta: Omit<DeltaBreakdownBarsProps, 'variant'>;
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
    periods: AHUB_PERIODS,
    // canonical line 790 + 920: reconOpen = cur.recon==='green' ? 3 : 7 · dataAsOf / reconTo literals
    trust: {
      dataAsOf: '2026-09-19 06:40',
      reconTo: '2026-08-31',
      unreconciledByRecon: { green: 3, amber: 7, red: 7 },
    },
    // canonical line 792-825 + 926-932 · whyParts verbatim per mode (line 819-825)
    verdict: {
      healthBucket: 'ILLUSION',
      runway: runwayBucket(AHUB_RUNWAY_MONTHS),
      cashPnl: AHUB_DATA.cash.pnl,
      accrualPnl: AHUB_DATA.accrual.pnl,
      burn: AHUB_BURN,
      netPos: 23400,
      byMode: {
        accrual: {
          pnl: AHUB_DATA.accrual.pnl,
          delta: AHUB_DATA.accrual.delta,
          whyParts: [
            { kind: 'pR', text: 'Total Ads +40%' },
            { kind: 'wtxt', text: 'át' },
            { kind: 'pG', text: 'Hoa hồng +8%' },
            { kind: 'wtxt', text: '→' },
            { kind: 'pA', text: 'lãi ảo — thực thu dương, dồn tích âm' },
          ],
        },
        cash: {
          pnl: AHUB_DATA.cash.pnl,
          delta: AHUB_DATA.cash.delta,
          whyParts: [
            { kind: 'pG', text: 'Hoa hồng +6.7%' },
            { kind: 'wtxt', text: 'vượt' },
            { kind: 'pR', text: 'Total Pay +13.5%' },
            { kind: 'wtxt', text: '→' },
            { kind: 'pA', text: 'thực thu dương, dồn tích âm — lãi ảo' },
          ],
        },
      },
    },
    // canonical line 827-851 · sort |Δ| desc + Net row appended happens in DeltaBreakdownBars
    delta: { byMode: AHUB_DATA },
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
