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
    // ── S4 · canonical ATTR (dc.html 602-630) · d = impact-on-Net (Patch D) · deltaLabel = signedMoney(d) ──
    attributionRows: [
      {
        category: 'Hoa hồng',
        losers: [
          { name: 'Offer HEALTH-M04', deltaLabel: '−$3,120', severity: 'high', href: '/offers/health-m04?tab=commission' },
          { name: 'Offer FIN-K11', deltaLabel: '−$1,240', severity: 'med', href: '/offers/fin-k11?tab=commission' },
          { name: 'PayPal main (hold)', deltaLabel: '−$680', severity: 'low', href: '/treasury?gw=paypal' },
        ],
        winners: [
          { name: 'Offer TTBINH-01', deltaLabel: '+$5,480', severity: 'low', href: '/offers/ttbinh-01?tab=commission', rec: 'Mở rộng +20%' },
          { name: 'Offer EVER-L02', deltaLabel: '+$3,910', severity: 'low', href: '/offers/ever-l02?tab=commission' },
          { name: 'Offer ECOM-B07', deltaLabel: '+$1,210', severity: 'low', href: '/offers/ecom-b07?tab=commission' },
        ],
      },
      {
        category: 'Total Ads',
        losers: [
          { name: 'CID 12345', deltaLabel: '−$13,340', severity: 'crit', href: '/offers/health-m04?tab=ads&cid=12345', rec: 'Tạm dừng CID' },
          { name: 'CID 67890', deltaLabel: '−$7,820', severity: 'high', href: '/offers/ever-l02?tab=ads&cid=67890' },
          { name: 'CID 24680', deltaLabel: '−$3,110', severity: 'med', href: '/offers/ecom-b07?tab=ads&cid=24680' },
        ],
        winners: [
          { name: 'CID 13579', deltaLabel: '+$1,480', severity: 'low', href: '/offers/ttbinh-01?tab=ads&cid=13579' },
          { name: 'CID 11223', deltaLabel: '+$820', severity: 'low', href: '/offers/ttbinh-01?tab=ads&cid=11223' },
          { name: 'CID 55667', deltaLabel: '+$390', severity: 'low', href: '/offers/fin-k11?tab=ads&cid=55667' },
        ],
      },
      {
        category: 'Total Pay',
        losers: [
          { name: 'Rental nguồn A', deltaLabel: '−$1,650', severity: 'med', href: '/treasury?sup=rental-a' },
          { name: 'Freelancer design', deltaLabel: '−$540', severity: 'low', href: '/treasury?sup=fl-design' },
          { name: 'Tool sub SpyTool', deltaLabel: '−$310', severity: 'low', href: '/treasury?sup=spytool' },
        ],
        winners: [
          { name: 'Contractor Q. kết thúc', deltaLabel: '+$720', severity: 'low', href: '/treasury?sup=contractor-q' },
          { name: 'Tool sub TrackerX', deltaLabel: '+$180', severity: 'low', href: '/treasury?sup=trackerx' },
        ],
      },
      {
        category: 'Tax + Fee',
        losers: [
          { name: 'Phí Gateway PayPal', deltaLabel: '−$180', severity: 'low', href: '/treasury?tab=fee' },
        ],
        winners: [],
      },
      {
        category: 'OpCost',
        losers: [
          { name: 'Internet văn phòng', deltaLabel: '−$60', severity: 'low', href: '/treasury?tab=opcost' },
        ],
        winners: [
          { name: 'Phần mềm nội bộ', deltaLabel: '+$310', severity: 'low', href: '/treasury?tab=opcost' },
          { name: 'Điện nước', deltaLabel: '+$180', severity: 'low', href: '/treasury?tab=opcost' },
        ],
      },
    ],
    // ── S5 · canonical cashTiles (dc.html 858-863) · deltaGood = tileDelta(good) ──
    cashflowTiles: [
      { key: 'incoming', valueLabel: '$31,600', deltaLabel: '▲ +$6,100', deltaGood: true, subLabel: 'so kỳ trước' },
      { key: 'outstanding', valueLabel: '$8,200', deltaLabel: '▲ +$1,450', deltaGood: false, subLabel: 'so kỳ trước' },
      { key: 'netPosition', valueLabel: '+$23,400', deltaLabel: '▲ +$4,650', deltaGood: true, subLabel: 'so kỳ trước', positive: true },
    ],
    // ── S6 · canonical AXES (dc.html 632) + PIVOT (634-666) · numeric USD · SixColPivot formats via moneyS6 ──
    pivotAxes: ['offer', 'cid', 'gateway', 'month', 'cat'] as const,
    pivotDefaultAxis: 'offer',
    pivotRowsByAxis: {
      offer: [
        { id: 'o1', name: 'Offer TTBINH-01', spend: 21400, rev: 32800, net: 8340, delta: 5480, badge: 'SAFE', href: '/offers/ttbinh-01' },
        { id: 'o2', name: 'Offer EVER-L02', spend: 14200, rev: 21900, net: 5610, delta: 3910, badge: 'SAFE', href: '/offers/ever-l02' },
        { id: 'o3', name: 'Offer ECOM-B07', spend: 8600, rev: 11400, net: 1890, delta: 1210, badge: 'SAFE', href: '/offers/ecom-b07' },
        { id: 'o4', name: 'Offer FIN-K11', spend: 7300, rev: 6800, net: -1640, delta: -1240, badge: 'ILLUSION', href: '/offers/fin-k11' },
        { id: 'o5', name: 'Offer TRAVEL-P03', spend: 4900, rev: 3200, net: -2010, delta: -890, badge: 'DEAD', href: '/offers/travel-p03' },
        { id: 'o6', name: 'Offer HEALTH-M04', spend: 10680, rev: 8100, net: -4230, delta: -3120, badge: 'DEAD', href: '/offers/health-m04' },
      ],
      cid: [
        { id: 'c1', name: 'CID 12345', spend: 22900, rev: null, net: null, delta: 13340, badge: null, href: '/offers/health-m04?tab=ads&cid=12345' },
        { id: 'c2', name: 'CID 67890', spend: 15400, rev: null, net: null, delta: 7820, badge: null, href: '/offers/ever-l02?tab=ads&cid=67890' },
        { id: 'c3', name: 'CID 24680', spend: 9100, rev: null, net: null, delta: 3110, badge: null, href: '/offers/ecom-b07?tab=ads&cid=24680' },
        { id: 'c4', name: 'CID 13579', spend: 6900, rev: null, net: null, delta: -1480, badge: null, href: '/offers/ttbinh-01?tab=ads&cid=13579' },
        { id: 'c5', name: 'CID 11223', spend: 4300, rev: null, net: null, delta: -820, badge: null, href: '/offers/ttbinh-01?tab=ads&cid=11223' },
      ],
      gateway: [
        { id: 'g1', name: 'Bank BIDV *1234', spend: 9800, rev: 31200, net: 21400, delta: 2400, badge: 'SAFE', href: null },
        { id: 'g2', name: 'PayPal main', spend: 2100, rev: 12600, net: 10500, delta: -3900, badge: 'ILLUSION', href: null },
        { id: 'g3', name: 'Wise USD', spend: 6500, rev: 8800, net: 2300, delta: 1100, badge: 'SAFE', href: null },
      ],
      month: [
        { id: 'm8', name: 'Tháng 8/2026', spend: 92700, rev: 84200, net: -24570, delta: -20000, badge: 'ILLUSION', href: null },
        { id: 'm7', name: 'Tháng 7/2026', spend: 66210, rev: 77960, net: -4570, delta: -10470, badge: 'ILLUSION', href: null },
        { id: 'm6', name: 'Tháng 6/2026', spend: 41900, rev: 68300, net: 5900, delta: 1800, badge: 'SAFE', href: null },
        { id: 'm5', name: 'Tháng 5/2026', spend: 38200, rev: 61400, net: 4100, delta: 900, badge: 'SAFE', href: null },
      ],
      cat: [
        { id: 'k1', name: 'E-com', spend: 27700, rev: 36500, net: 5490, delta: 4230, badge: 'SAFE', href: null },
        { id: 'k2', name: 'Health', spend: 32080, rev: 40900, net: -1900, delta: -2100, badge: 'ILLUSION', href: null },
        { id: 'k3', name: 'Finance', spend: 7300, rev: 6800, net: -1640, delta: -1240, badge: 'ILLUSION', href: null },
      ],
    },
    cidNaFootnote: 'Commission không tách theo CID vì Aff Network trả gộp cho Offer (Q1). Đo hiệu quả CID qua cột Chi và Δ.',
    // ── S7 · canonical SIGNALS (dc.html 668-679) · estLabel = signedMoney(impact) · null impact ⇒ omitted ("—") ──
    signals: [
      { id: 'g1', severity: 'crit', text: 'CID 12345 spend spike ×2.1 vs baseline 3 ngày', estLabel: '−$4,200' },
      { id: 'g2', severity: 'crit', text: 'PayPal main hold 21 ngày — tiền về đang kẹt', estLabel: '−$6,800' },
      { id: 'g3', severity: 'high', text: 'Offer HEALTH-M04 ROI âm 3 tuần liên tiếp', estLabel: '−$3,120' },
      { id: 'g4', severity: 'high', text: 'Còn ứng (Google Ads) vượt 80% Total Pay' },
      { id: 'g5', severity: 'high', text: 'CID 67890 CPC +65% vs trung bình 14 ngày', estLabel: '−$1,150' },
      { id: 'g6', severity: 'med', text: 'Aff Network X trễ đối soát 9 ngày — accrual treo', estLabel: '−$12,400' },
      { id: 'g7', severity: 'med', text: 'Tool sub SpyTool báo tăng giá +18% từ kỳ tới', estLabel: '−$56' },
      { id: 'g8', severity: 'med', text: '2 CID chưa sync 48h — số Total Ads có thể thiếu' },
      { id: 'g9', severity: 'low', text: 'Offer EVER-L02 chạm 92% cap ngân sách ngày' },
      { id: 'g10', severity: 'low', text: 'Tỷ giá Wise lock chênh 0.8% vs thị trường hiện tại' },
    ],
    // ── S7 · canonical RESOLVED0 (dc.html 682-684) ──
    resolvedSeed: [
      { id: 'r1', severity: 'med', text: 'CID 99001 bật nhưng 0 chi tiêu 5 ngày', dateLabel: '12/08' },
      { id: 'r2', severity: 'low', text: 'Gateway Wise USD yêu cầu re-verify', dateLabel: '08/08' },
      { id: 'r3', severity: 'high', text: 'Offer GAME-X09 tracking lệch 14%', dateLabel: '03/08' },
    ],
  };
}
