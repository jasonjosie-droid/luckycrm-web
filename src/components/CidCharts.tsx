'use client';

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, Bar, Legend, AreaChart, Area } from 'recharts';
import { Icon } from '@/components/shell/icons';
import { useCurrencyMode } from '@/lib/currency-mode';

type DailyMetric = { date: string; clicks: number; impressions: number; cost: number };
// Numeric fields accept unknown → Prisma Decimal | number | string all coerced via n() helper.
type BillingSnap = {
  capturedAt: string;
  balanceAmount: unknown;
  currentThresholdAmount: unknown;
  totalSpendAmount: unknown;
  // AU4 (2026-08-02) — USD-frozen at snapshot capture time (null if Wise fail or pre-AU4 snapshot).
  balanceAmountUsd?: unknown;
  totalSpendAmountUsd?: unknown;
  convRateUsd?: unknown;
};
type Campaign = { campaignName: string; cost: number | null; clicks: number | null };

function n(v: unknown): number {
  if (v == null) return 0;
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

export function SpendTrendChart({ data }: { data: DailyMetric[] }) {
  if (data.length === 0) return <div className="text-xs muted py-8 text-center">Chưa có metric daily — chờ extension sync vài lần.</div>;
  return (
    <div style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--data-pos)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--data-pos)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-decorative)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 6, fontSize: 12 }} />
          <Area type="monotone" dataKey="cost" stroke="var(--data-pos)" fill="url(#costGrad)" strokeWidth={2} name="Cost" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ClicksImpressionsChart({ data }: { data: DailyMetric[] }) {
  if (data.length === 0) return null;
  return (
    <div style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-decorative)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="clicks" stroke="var(--text-primary)" strokeWidth={2} dot={false} name="Clicks" />
          <Line type="monotone" dataKey="impressions" stroke="var(--data-neg)" strokeWidth={1.5} dot={false} name="Impressions" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BillingHistoryChart({ data }: { data: BillingSnap[] }) {
  // AU4 (2026-08-02) — chart series respects currency mode. USD mode plots frozen
  // USD values captured at snapshot time. Snapshots without USD (pre-AU4 backfill
  // miss, or Wise fail) render as 0 in USD mode — dip in the line signals data gap.
  const { mode } = useCurrencyMode();
  if (data.length === 0) return <div className="text-xs muted py-8 text-center">Chưa có billing snapshot — chờ extension capture data billing.</div>;

  const usd = mode === 'usd';
  const series = data.map((s) => ({
    at: s.capturedAt.slice(0, 16).replace('T', ' '),
    balance:   usd ? n(s.balanceAmountUsd)    : n(s.balanceAmount),
    threshold: n(s.currentThresholdAmount), // no USD counterpart — always native
    spend:     usd ? n(s.totalSpendAmountUsd) : n(s.totalSpendAmount),
    // Expose native value in tooltip for USD mode (audit trail)
    _rate:     s.convRateUsd,
  }));

  // Count USD coverage — helps user understand if chart is trustworthy in USD mode
  const usdCovered = data.filter((s) => s.balanceAmountUsd != null).length;
  const usdMissing = data.length - usdCovered;
  return (
    <div style={{ width: '100%', height: 240 }}>
      {usd && usdMissing > 0 && (
        <div className="text-xs text-red-600 mb-1">
          <Icon name="warning" size={13} className="inline-block align-[-2px] mr-1" /> {usdMissing}/{data.length} snapshots không có USD (pre-AU4 hoặc Wise fail) — sẽ hiện 0.
        </div>
      )}
      <ResponsiveContainer>
        <LineChart data={series} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-decorative)" />
          <XAxis dataKey="at" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5, 10)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="balance"   stroke="var(--data-pos)" strokeWidth={2}   dot={false} name={usd ? 'Balance (USD)'      : 'Balance'} />
          <Line type="monotone" dataKey="threshold" stroke="var(--text-primary)" strokeWidth={2}   dot={false} strokeDasharray="4 4" name="Threshold (native)" />
          <Line type="monotone" dataKey="spend"     stroke="var(--data-neg)" strokeWidth={1.5} dot={false} name={usd ? 'Total spend (USD)'  : 'Total spend'} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CampaignCostBarChart({ campaigns }: { campaigns: Campaign[] }) {
  const data = [...campaigns]
    .filter((c) => (c.cost || 0) > 0)
    .sort((a, b) => (b.cost || 0) - (a.cost || 0))
    .slice(0, 10)
    .map((c) => ({ name: c.campaignName.length > 24 ? c.campaignName.slice(0, 22) + '…' : c.campaignName, cost: c.cost || 0, clicks: c.clicks || 0 }));
  if (data.length === 0) return <div className="text-xs muted py-8 text-center">Chưa có campaign nào có cost &gt; 0.</div>;
  return (
    <div style={{ width: '100%', height: 280 }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 10, right: 16, bottom: 0, left: 100 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-decorative)" />
          <XAxis type="number" stroke="var(--muted)" fontSize={10} />
          <YAxis type="category" dataKey="name" stroke="var(--muted)" fontSize={10} width={120} />
          <Tooltip contentStyle={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 6, fontSize: 12 }} />
          <Bar dataKey="cost" fill="var(--data-pos)" name="Cost" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
