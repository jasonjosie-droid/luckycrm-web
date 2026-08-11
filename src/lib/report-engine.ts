import { prisma } from './db';
import { num } from './format';
import { offerBlendedRoi, paybackRatio, epc } from './affiliate-kpi';

// Report engine — filter/group affiliate KPI over date ranges.
// (Separate from ./reports.ts which handles ScheduledReport delivery.)

export type ReportFilters = {
  workspaceId?: number | null;
  dateFrom?: string;
  dateTo?: string;
  gpmProfileIds?: number[];
  employeeIds?: number[];
  cids?: string[];
  primaryDomains?: string[];
  currencies?: string[];
  offerIds?: number[];
};

export type ReportGroupBy = 'day' | 'week' | 'month' | 'offer' | 'domain' | 'profile' | 'employee' | 'currency' | 'country' | 'manager';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400 * 1000).toISOString().slice(0, 10);
}

function bucketDate(d: string, granularity: 'day' | 'week' | 'month'): string {
  if (granularity === 'day') return d;
  if (granularity === 'month') return d.slice(0, 7);
  const dt = new Date(d);
  const day = dt.getUTCDay() || 7;
  const mon = new Date(dt);
  mon.setUTCDate(dt.getUTCDate() - (day - 1));
  return mon.toISOString().slice(0, 10);
}

async function fetchMetricRows(filters: ReportFilters) {
  const dateFrom = filters.dateFrom || daysAgo(30);
  const dateTo = filters.dateTo || today();

  const where: Record<string, unknown> = {
    date: { gte: dateFrom, lte: dateTo },
  };
  const campaignWhere: Record<string, unknown> = {};
  const accountWhere: Record<string, unknown> = {};

  if (filters.workspaceId != null) accountWhere.workspaceId = filters.workspaceId;
  if (filters.cids && filters.cids.length > 0) accountWhere.cid = { in: filters.cids };
  if (filters.gpmProfileIds && filters.gpmProfileIds.length > 0) accountWhere.primaryGpmProfileId = { in: filters.gpmProfileIds };
  if (filters.employeeIds && filters.employeeIds.length > 0) accountWhere.assignedEmployeeId = { in: filters.employeeIds };
  if (filters.primaryDomains && filters.primaryDomains.length > 0) campaignWhere.primaryDomain = { in: filters.primaryDomains };
  if (filters.currencies && filters.currencies.length > 0) campaignWhere.currency = { in: filters.currencies };
  if (Object.keys(accountWhere).length > 0) campaignWhere.account = accountWhere;
  if (Object.keys(campaignWhere).length > 0) where.campaign = campaignWhere;

  // 🟡 NỢ (2026-08-11 khối S) — `CampaignDailyMetric.cost/clicks/impressions`
  // là SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
  // Hệ quả CỤ THỂ ở đây: report-engine gộp/nhóm theo NGÀY để phơi ra XLSX/JSON;
  // consumer dùng ma trận ngày × ref/domain/employee sẽ thấy giá trị REPEAT
  // giống nhau khắp các ngày trong cùng CID (không nhân N vì consumer thường
  // không SUM cross-ngày — nhưng nhìn "spend flat" là báo sai). Chưa vá — chờ
  // consumer đầu tiên yêu cầu số theo ngày thật thì cắt sang nguồn khác.
  return prisma.campaignDailyMetric.findMany({
    where,
    select: {
      date: true,
      clicks: true,
      impressions: true,
      cost: true,
      currency: true,
      campaign: {
        select: {
          id: true,
          campaignName: true,
          primaryDomain: true,
          status: true,
          account: {
            select: {
              cid: true,
              currency: true,
              primaryGpmProfileId: true,
              assignedEmployeeId: true,
              convRateUsd: true,
              country: true,
              isManager: true,
            },
          },
          offerMap: { select: { affiliateOfferId: true } },
        },
      },
    },
  });
}

async function fetchCommissionRows(filters: ReportFilters) {
  const dateFrom = filters.dateFrom || daysAgo(30);
  const dateTo = filters.dateTo || today();

  const where: Record<string, unknown> = {
    entryDate: { gte: dateFrom, lte: dateTo },
  };
  if (filters.workspaceId != null) where.workspaceId = filters.workspaceId;
  if (filters.offerIds && filters.offerIds.length > 0) where.affiliateOfferId = { in: filters.offerIds };
  if (filters.currencies && filters.currencies.length > 0) where.currency = { in: filters.currencies };
  if (filters.cids && filters.cids.length > 0) where.matchedCid = { in: filters.cids };

  return prisma.commissionEntry.findMany({
    where,
    select: {
      entryDate: true,
      grossAmount: true,
      currency: true,
      matchedCid: true,
      affiliateOfferId: true,
      offer: { select: { offerName: true, landingDomain: true } },
    },
  });
}

export type ReportRow = {
  key: string;
  label: string;
  clicks: number;
  impressions: number;
  cost: number;
  commission: number;
  campaigns: number;
  epc: number | null;
  roi: number | null;
  currency?: string;
};

export type ReportSummary = {
  filters: ReportFilters;
  dateFrom: string;
  dateTo: string;
  granularity: 'day' | 'week' | 'month' | null;
  groupBy: ReportGroupBy;
  totals: {
    spend: number;
    commission: number;
    clicks: number;
    impressions: number;
    campaigns: number;
    accounts: number;
    roi: number | null;
    ctr: number | null;
    epc: number | null;
  };
  breakdown: ReportRow[];
};

export async function computeReport(filters: ReportFilters, groupBy: ReportGroupBy = 'day'): Promise<ReportSummary> {
  const dateFrom = filters.dateFrom || daysAgo(30);
  const dateTo = filters.dateTo || today();

  const [metricRows, commissionRows] = await Promise.all([
    fetchMetricRows({ ...filters, dateFrom, dateTo }),
    fetchCommissionRows({ ...filters, dateFrom, dateTo }),
  ]);

  const bucketMap = new Map<string, { row: ReportRow; campaignSet: Set<number>; accountSet: Set<string> }>();
  const isDateGrouping = groupBy === 'day' || groupBy === 'week' || groupBy === 'month';

  for (const m of metricRows) {
    let key: string;
    let label: string;
    const camp = m.campaign;
    if (isDateGrouping) {
      key = bucketDate(m.date, groupBy as 'day' | 'week' | 'month');
      label = key;
    } else if (groupBy === 'offer') {
      const oid = camp.offerMap?.affiliateOfferId;
      key = oid ? `offer:${oid}` : 'offer:none';
      label = oid ? `Offer #${oid}` : '(no offer)';
    } else if (groupBy === 'domain') {
      key = camp.primaryDomain || '(no domain)';
      label = key;
    } else if (groupBy === 'profile') {
      const pid = camp.account.primaryGpmProfileId;
      key = pid ? `profile:${pid}` : 'profile:none';
      label = pid ? `Profile #${pid}` : '(no profile)';
    } else if (groupBy === 'employee') {
      const eid = camp.account.assignedEmployeeId;
      key = eid ? `emp:${eid}` : 'emp:none';
      label = eid ? `Employee #${eid}` : '(unassigned)';
    } else if (groupBy === 'currency') {
      key = m.currency || camp.account.currency || 'unknown';
      label = key;
    } else if (groupBy === 'country') {
      key = camp.account.country || '(unknown)';
      label = key;
    } else if (groupBy === 'manager') {
      key = camp.account.isManager ? 'mcc' : 'standard';
      label = camp.account.isManager ? 'MCC (Manager)' : 'Standard';
    } else {
      key = 'all';
      label = 'All';
    }

    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = {
        row: {
          key,
          label,
          clicks: 0,
          impressions: 0,
          cost: 0,
          commission: 0,
          campaigns: 0,
          epc: null,
          roi: null,
          currency: m.currency || camp.account.currency || undefined,
        },
        campaignSet: new Set(),
        accountSet: new Set(),
      };
      bucketMap.set(key, bucket);
    }
    bucket.row.clicks += Math.round(num(m.clicks));
    bucket.row.impressions += Math.round(num(m.impressions));
    bucket.row.cost += num(m.cost);
    bucket.campaignSet.add(camp.id);
    bucket.accountSet.add(camp.account.cid);
  }

  for (const c of commissionRows) {
    let key: string;
    if (isDateGrouping) {
      key = bucketDate(c.entryDate, groupBy as 'day' | 'week' | 'month');
    } else if (groupBy === 'offer') {
      key = `offer:${c.affiliateOfferId}`;
    } else if (groupBy === 'domain') {
      key = c.offer.landingDomain || '(no domain)';
    } else if (groupBy === 'currency') {
      key = c.currency;
    } else if (groupBy === 'profile' || groupBy === 'employee' || groupBy === 'country' || groupBy === 'manager') {
      // Commission entries don't have country/manager/profile/employee context
      continue;
    } else {
      key = 'all';
    }
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.row.commission += num(c.grossAmount);
    } else {
      bucketMap.set(key, {
        row: {
          key,
          label: groupBy === 'offer' ? c.offer.offerName : key,
          clicks: 0,
          impressions: 0,
          cost: 0,
          commission: num(c.grossAmount),
          campaigns: 0,
          epc: null,
          roi: null,
          currency: c.currency,
        },
        campaignSet: new Set(),
        accountSet: new Set(),
      });
    }
  }

  const breakdown: ReportRow[] = [];
  for (const b of bucketMap.values()) {
    b.row.campaigns = b.campaignSet.size;
    b.row.epc = epc(b.row.commission, b.row.clicks);
    b.row.roi = paybackRatio(b.row.commission, b.row.cost);
    breakdown.push(b.row);
  }
  if (isDateGrouping) {
    breakdown.sort((a, b) => a.key.localeCompare(b.key));
  } else {
    breakdown.sort((a, b) => b.cost - a.cost);
  }

  const spend = breakdown.reduce((s, r) => s + r.cost, 0);
  const commission = breakdown.reduce((s, r) => s + r.commission, 0);
  const clicks = breakdown.reduce((s, r) => s + r.clicks, 0);
  const impressions = breakdown.reduce((s, r) => s + r.impressions, 0);
  const campaignSet = new Set<number>();
  const accountSet = new Set<string>();
  for (const b of bucketMap.values()) {
    for (const c of b.campaignSet) campaignSet.add(c);
    for (const a of b.accountSet) accountSet.add(a);
  }

  return {
    filters,
    dateFrom,
    dateTo,
    granularity: isDateGrouping ? (groupBy as 'day' | 'week' | 'month') : null,
    groupBy,
    totals: {
      spend,
      commission,
      clicks,
      impressions,
      campaigns: campaignSet.size,
      accounts: accountSet.size,
      roi: paybackRatio(commission, spend),
      ctr: impressions > 0 ? (clicks / impressions) * 100 : null,
      epc: epc(commission, clicks),
    },
    breakdown,
  };
}

export async function offerBlendedRoiReport(filters: ReportFilters) {
  const dateFrom = filters.dateFrom || daysAgo(30);
  const dateTo = filters.dateTo || today();

  const [metricRows, commissionRows] = await Promise.all([
    fetchMetricRows({ ...filters, dateFrom, dateTo }),
    fetchCommissionRows({ ...filters, dateFrom, dateTo }),
  ]);

  const perOffer = new Map<number, { spend: number; clicks: number; commission: number; label: string; landingDomain: string }>();
  for (const m of metricRows) {
    const oid = m.campaign.offerMap?.affiliateOfferId;
    if (oid == null) continue;
    let b = perOffer.get(oid);
    if (!b) { b = { spend: 0, clicks: 0, commission: 0, label: '', landingDomain: '' }; perOffer.set(oid, b); }
    b.spend += num(m.cost);
    b.clicks += Math.round(num(m.clicks));
  }
  for (const c of commissionRows) {
    let b = perOffer.get(c.affiliateOfferId);
    if (!b) {
      b = { spend: 0, clicks: 0, commission: 0, label: c.offer.offerName, landingDomain: c.offer.landingDomain };
      perOffer.set(c.affiliateOfferId, b);
    } else {
      if (!b.label) b.label = c.offer.offerName;
      if (!b.landingDomain) b.landingDomain = c.offer.landingDomain;
    }
    b.commission += num(c.grossAmount);
  }

  const orphanIds = [...perOffer.entries()].filter(([, v]) => !v.label).map(([k]) => k);
  if (orphanIds.length > 0) {
    const offers = await prisma.affiliateOffer.findMany({
      where: { id: { in: orphanIds } },
      select: { id: true, offerName: true, landingDomain: true },
    });
    for (const o of offers) {
      const b = perOffer.get(o.id);
      if (b) { b.label = o.offerName; b.landingDomain = o.landingDomain; }
    }
  }

  const rows = [...perOffer.entries()].map(([oid, b]) => ({
    offerId: oid,
    offerName: b.label,
    landingDomain: b.landingDomain,
    spend: b.spend,
    commission: b.commission,
    clicks: b.clicks,
    roi: paybackRatio(b.commission, b.spend),
    epc: epc(b.commission, b.clicks),
    profitable: b.commission > b.spend && b.spend > 0,
  }));
  rows.sort((a, b) => b.spend - a.spend);

  const blended = offerBlendedRoi(rows.map((r) => ({ spend: r.spend, commission: r.commission })));

  return {
    filters,
    dateFrom,
    dateTo,
    totals: {
      offers: rows.length,
      profitableOffers: rows.filter((r) => r.profitable).length,
      spend: rows.reduce((s, r) => s + r.spend, 0),
      commission: rows.reduce((s, r) => s + r.commission, 0),
      blendedRoi: blended,
    },
    offers: rows,
  };
}
