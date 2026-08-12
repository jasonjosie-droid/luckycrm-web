'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import StatCard from '@/components/StatCard';
import AffiliateTrend from '@/components/AffiliateTrend';
import { fmtMoney, fmtNumber, fmtPct } from '@/lib/format';
import { Icon } from '@/components/shell/icons';

type ReportRow = {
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

type Summary = {
  dateFrom: string;
  dateTo: string;
  granularity: 'day' | 'week' | 'month' | null;
  groupBy: string;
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

type OfferReport = {
  totals: {
    offers: number;
    profitableOffers: number;
    spend: number;
    commission: number;
    blendedRoi: number | null;
  };
  offers: Array<{
    offerId: number;
    offerName: string;
    landingDomain: string;
    spend: number;
    commission: number;
    clicks: number;
    roi: number | null;
    epc: number | null;
    profitable: boolean;
  }>;
};

export default function AffiliateDashboard({
  summary,
  offers,
  defaultFilters,
}: {
  summary: Summary;
  offers: OfferReport;
  defaultFilters: { dateFrom: string; dateTo: string; groupBy: string; hideZero?: boolean };
}) {
  const router = useRouter();
  const [dateFrom, setDateFrom] = useState(defaultFilters.dateFrom);
  const [dateTo, setDateTo] = useState(defaultFilters.dateTo);
  const [groupBy, setGroupBy] = useState(defaultFilters.groupBy);
  const [hideZero, setHideZero] = useState(!!defaultFilters.hideZero);

  function applyFilters() {
    const params = new URLSearchParams();
    params.set('from', dateFrom);
    params.set('to', dateTo);
    params.set('group', groupBy);
    if (hideZero) params.set('hideZero', '1');
    router.push(`?${params.toString()}`);
  }

  const trendData = summary.breakdown.map((r) => ({
    date: r.key,
    spend: r.cost,
    commission: r.commission,
    roi: r.roi,
  }));

  const isDate = summary.granularity !== null;
  const totals = summary.totals;
  const roiPct = totals.roi != null ? (totals.roi - 1) * 100 : null;
  const spendCurrency = summary.breakdown[0]?.currency || 'USD';

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <div className="card p-3 flex flex-wrap items-center gap-3">
        <label className="text-xs muted">From</label>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="lp-input" />
        <label className="text-xs muted">To</label>
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="lp-input" />
        <label className="text-xs muted">Group by</label>
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="lp-input">
          <optgroup label="Time">
            <option value="day">Day</option>
            <option value="week">Week</option>
            <option value="month">Month</option>
          </optgroup>
          <optgroup label="Dimension">
            <option value="offer">Offer</option>
            <option value="domain">Domain</option>
            <option value="profile">GPM Profile</option>
            <option value="employee">Employee</option>
            <option value="currency">Currency</option>
            <option value="country">Country</option>
            <option value="manager">MCC / Standard</option>
          </optgroup>
        </select>
        <label className="flex items-center gap-1 text-xs muted" title="Ẩn account có spendTotal + campaignsCost + totalSpendAmount đều = 0 hoặc null (áp dụng cho AI panel picker + KPI accounts count)">
          <input type="checkbox" checked={hideZero} onChange={(e) => setHideZero(e.target.checked)} />
          Ẩn zero-spend
        </label>
        <button className="lp-btn lp-btn-primary" onClick={applyFilters}>Apply</button>
      </div>

      {/* KPI tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Spend"
          value={fmtMoney(totals.spend, spendCurrency)}
          sub={`${totals.campaigns} campaigns · ${totals.accounts} accounts`}
        />
        <StatCard
          label="Total Commission"
          value={fmtMoney(totals.commission, spendCurrency)}
          sub={`${offers.totals.offers} offers`}
          accent={totals.commission > 0 ? 'green' : 'plain'}
        />
        <StatCard
          label="Payback ROI"
          value={totals.roi != null ? `${totals.roi.toFixed(2)}x` : '—'}
          sub={roiPct != null ? `${roiPct >= 0 ? '+' : ''}${roiPct.toFixed(1)}% margin` : undefined}
          accent={totals.roi != null && totals.roi > 1 ? 'green' : totals.roi != null && totals.roi < 1 ? 'red' : 'plain'}
        />
        <StatCard
          label="Blended ROI (Offer)"
          value={offers.totals.blendedRoi != null ? `${offers.totals.blendedRoi.toFixed(2)}x` : '—'}
          sub={`${offers.totals.profitableOffers}/${offers.totals.offers} profitable`}
          accent={offers.totals.blendedRoi != null && offers.totals.blendedRoi > 1 ? 'green' : 'plain'}
        />
      </div>

      {/* Secondary KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Clicks" value={fmtNumber(totals.clicks)} sub="total" />
        <StatCard label="Impressions" value={fmtNumber(totals.impressions)} sub="total" />
        <StatCard label="CTR" value={totals.ctr != null ? fmtPct(totals.ctr) : '—'} sub="click-through" />
        <StatCard label="EPC" value={totals.epc != null ? `$${totals.epc.toFixed(3)}` : '—'} sub="earn per click" />
      </div>

      {/* Trend chart (only for date grouping) */}
      {isDate && trendData.length > 0 && (
        <div className="card p-4">
          <div className="font-semibold mb-3">Spend vs Commission — {summary.groupBy}</div>
          <AffiliateTrend data={trendData} />
        </div>
      )}

      {/* Blended ROI by offer */}
      <div className="card overflow-hidden">
        <div className="px-5 py-3 font-semibold" style={{ borderBottom: '1px solid var(--border)' }}>
          Blended ROI by Offer ({offers.offers.length})
        </div>
        {offers.offers.length === 0 ? (
          <div className="p-6 text-center muted text-sm">
            Chưa có offer nào có data. Import commission trước hoặc chờ auto-match từ campaign.
          </div>
        ) : (
          <table className="lp-table">
            <thead>
              <tr>
                <th>Offer</th>
                <th>Domain</th>
                <th className="text-right">Spend</th>
                <th className="text-right">Commission</th>
                <th className="text-right">Clicks</th>
                <th className="text-right">EPC</th>
                <th className="text-right">ROI</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {offers.offers.map((o) => (
                <tr key={o.offerId}>
                  <td className="font-medium">{o.offerName}</td>
                  <td className="muted text-xs">{o.landingDomain || '—'}</td>
                  <td className="font-mono text-right">{o.spend.toLocaleString()}</td>
                  <td className="font-mono text-right">{o.commission.toLocaleString()}</td>
                  <td className="font-mono text-right">{fmtNumber(o.clicks)}</td>
                  <td className="font-mono text-right">{o.epc != null ? `$${o.epc.toFixed(3)}` : '—'}</td>
                  <td className="font-mono text-right" style={{ color: o.roi != null && o.roi > 1 ? 'var(--badge-good-bg)' : o.roi != null && o.roi < 1 ? 'var(--badge-bad-bg)' : undefined }}>
                    {o.roi != null ? `${o.roi.toFixed(2)}x` : '—'}
                  </td>
                  <td className="text-center text-xs">{o.profitable ? <Icon name="check" size={12} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Breakdown table */}
      {!isDate && summary.breakdown.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-5 py-3 font-semibold" style={{ borderBottom: '1px solid var(--border)' }}>
            Breakdown by {summary.groupBy}
          </div>
          <table className="lp-table">
            <thead>
              <tr>
                <th>{summary.groupBy}</th>
                <th className="text-right">Spend</th>
                <th className="text-right">Commission</th>
                <th className="text-right">Clicks</th>
                <th className="text-right">ROI</th>
              </tr>
            </thead>
            <tbody>
              {summary.breakdown.slice(0, 100).map((r) => (
                <tr key={r.key}>
                  <td>{r.label}</td>
                  <td className="font-mono text-right">{r.cost.toLocaleString()}</td>
                  <td className="font-mono text-right">{r.commission.toLocaleString()}</td>
                  <td className="font-mono text-right">{fmtNumber(r.clicks)}</td>
                  <td className="font-mono text-right">{r.roi != null ? `${r.roi.toFixed(2)}x` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
