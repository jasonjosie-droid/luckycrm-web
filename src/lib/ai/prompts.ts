export type InsightKind = 'HEALTH' | 'BUDGET' | 'ANOMALY' | 'SUMMARY';

export type AccountContext = {
  cid: string;
  accountName: string | null;
  currency: string | null;
  status: string | null;
  paymentStatus: string | null;
  balanceAmount: number | null;
  currentThresholdAmount: number | null;
  hiddenLimitAmount: number | null;
  totalSpendAmount: number | null;
  billingDate: string | null;
  billingRemainingDays: number | null;
  paymentMethodType: string | null;
  paymentMethodLast4: string | null;
  // v1.0.108+ Expert fields:
  businessName?: string | null;
  country?: string | null;
  timezone?: string | null;
  isManager?: boolean | null;
  alertsTotal?: number | null;
  spendTotal?: number | null;
  paymentsTotal?: number | null;
  feesTotal?: number | null;
  campaigns: Array<{
    campaignName: string;
    status: string | null;
    clicks: number | null;
    impressions: number | null;
    ctr: number | null;
    avgCpc: number | null;
    cost: number | null;
    budgetAmount: number | null;
  }>;
  recentMetrics: Array<{
    date: string;
    clicks: number;
    impressions: number;
    cost: number;
  }>;
  openAlerts: Array<{ type: string; severity: string; title: string }>;
};

const SCHEMA = {
  type: 'object',
  required: ['title', 'summary', 'details', 'severity'],
  properties: {
    title: { type: 'string', maxLength: 80 },
    summary: { type: 'string', maxLength: 200 },
    details: { type: 'string', maxLength: 1500 },
    recommendation: { type: 'string', maxLength: 600 },
    severity: { type: 'string', enum: ['INFO', 'WATCH', 'ACTION', 'URGENT'] },
  },
  additionalProperties: false,
} as const;

export const INSIGHT_SCHEMA = SCHEMA;

export function systemPrompt(kind: InsightKind): string {
  const base =
    'Bạn là chuyên gia tư vấn Google Ads cho team agency Việt Nam. Trả lời ngắn gọn, ' +
    'cụ thể, dùng tiếng Việt. Không lặp lại data, chỉ rút nhận định hữu ích. ' +
    'Severity: INFO (thông thường), WATCH (cần theo dõi), ACTION (cần hành động trong 1-3 ngày), URGENT (làm ngay).';
  if (kind === 'HEALTH') return base + ' Tập trung: account health, status, billing risk.';
  if (kind === 'BUDGET') return base + ' Tập trung: budget allocation, suggest tăng/giảm/giữ + lý do.';
  if (kind === 'ANOMALY') return base + ' Tập trung: bất thường trong spend / CTR / CPC vs lịch sử.';
  return base + ' Tập trung: tóm tắt toàn diện tài khoản trong 1 đoạn.';
}

export function userPrompt(kind: InsightKind, ctx: AccountContext): string {
  const lines: string[] = [];
  const typeTag = ctx.isManager ? ' [MCC · Manager]' : '';
  lines.push(`# Tài khoản ${ctx.cid} — ${ctx.accountName || 'không tên'}${typeTag}`);
  if (ctx.businessName) lines.push(`Business: ${ctx.businessName}`);
  const localeParts = [ctx.country, ctx.currency, ctx.timezone].filter(Boolean).join(' · ');
  if (localeParts) lines.push(`Locale: ${localeParts}`);
  lines.push(`Status: ${ctx.status || 'N/A'} · Payment: ${ctx.paymentStatus || 'N/A'}`);
  lines.push(`Balance: ${fmt(ctx.balanceAmount)} ${ctx.currency || ''}`);
  lines.push(`Threshold hiện tại: ${fmt(ctx.currentThresholdAmount)} · Hidden limit: ${fmt(ctx.hiddenLimitAmount)}`);
  lines.push(`Total spend: ${fmt(ctx.totalSpendAmount)} · Billing date: ${ctx.billingDate || 'N/A'} (còn ${ctx.billingRemainingDays ?? '?'} ngày)`);
  lines.push(`Card: ${ctx.paymentMethodType || 'N/A'} •••• ${ctx.paymentMethodLast4 || '----'}`);
  if (ctx.spendTotal != null || ctx.paymentsTotal != null || ctx.feesTotal != null) {
    lines.push(`Period accounting: spend ${fmt(ctx.spendTotal)} · payments ${fmt(ctx.paymentsTotal)} · fees ${fmt(ctx.feesTotal)}`);
  }
  if ((ctx.alertsTotal || 0) > 0) lines.push(`⚠ Google Ads diagnostic alerts: ${ctx.alertsTotal}`);

  if (ctx.openAlerts.length > 0) {
    lines.push('\n## Open alerts');
    for (const a of ctx.openAlerts) lines.push(`- [${a.severity}] ${a.type}: ${a.title}`);
  }

  if (ctx.campaigns.length > 0) {
    lines.push('\n## Campaigns (top theo cost)');
    const topCampaigns = [...ctx.campaigns]
      .sort((a, b) => (b.cost || 0) - (a.cost || 0))
      .slice(0, 10);
    for (const c of topCampaigns) {
      lines.push(
        `- ${c.campaignName} [${c.status || '?'}] · budget ${fmt(c.budgetAmount)} · ` +
          `clicks ${c.clicks || 0} · impr ${c.impressions || 0} · CTR ${c.ctr?.toFixed(2) || '0'}% · ` +
          `CPC ${fmt(c.avgCpc)} · cost ${fmt(c.cost)}`,
      );
    }
  }

  if (ctx.recentMetrics.length > 0) {
    lines.push('\n## Metric 14 ngày gần nhất (clicks/impr/cost)');
    for (const m of ctx.recentMetrics.slice(-14)) {
      lines.push(`${m.date}: ${m.clicks} / ${m.impressions} / ${fmt(m.cost)}`);
    }
  }

  lines.push('\nHãy phân tích và trả về theo schema yêu cầu.');
  if (kind === 'BUDGET') lines.push('Đề xuất % tăng/giảm budget per campaign khi thấy rõ pattern.');
  if (kind === 'ANOMALY') lines.push('Nếu không có anomaly rõ, set severity=INFO và summary nói "không có bất thường".');

  return lines.join('\n');
}

function fmt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);
}
