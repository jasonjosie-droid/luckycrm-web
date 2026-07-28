'use client';

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, Bar, Legend, AreaChart, Area } from 'recharts';

type DailyMetric = { date: string; clicks: number; impressions: number; cost: number };
type BillingSnap = { capturedAt: string; balanceAmount: number | null; currentThresholdAmount: number | null; totalSpendAmount: number | null };
type Campaign = { campaignName: string; cost: number | null; clicks: number | null };

export function SpendTrendChart({ data }: { data: DailyMetric[] }) {
  if (data.length === 0) return <div className="text-xs muted py-8 text-center">Chưa có metric daily — chờ extension sync vài lần.</div>;
  return (
    <div style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16a34a" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#16a34a" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Area type="monotone" dataKey="cost" stroke="#16a34a" fill="url(#costGrad)" strokeWidth={2} name="Cost" />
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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="clicks" stroke="#111111" strokeWidth={2} dot={false} name="Clicks" />
          <Line type="monotone" dataKey="impressions" stroke="#dc2626" strokeWidth={1.5} dot={false} name="Impressions" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BillingHistoryChart({ data }: { data: BillingSnap[] }) {
  if (data.length === 0) return <div className="text-xs muted py-8 text-center">Chưa có billing snapshot — chờ extension capture data billing.</div>;
  const series = data.map((s) => ({
    at: s.capturedAt.slice(0, 16).replace('T', ' '),
    balance: s.balanceAmount || 0,
    threshold: s.currentThresholdAmount || 0,
    spend: s.totalSpendAmount || 0,
  }));
  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer>
        <LineChart data={series} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="at" stroke="var(--muted)" fontSize={10} tickFormatter={(v) => v.slice(5, 10)} />
          <YAxis stroke="var(--muted)" fontSize={10} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="balance" stroke="#16a34a" strokeWidth={2} dot={false} name="Balance" />
          <Line type="monotone" dataKey="threshold" stroke="#111111" strokeWidth={2} dot={false} strokeDasharray="4 4" name="Threshold" />
          <Line type="monotone" dataKey="spend" stroke="#dc2626" strokeWidth={1.5} dot={false} name="Total spend" />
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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis type="number" stroke="var(--muted)" fontSize={10} />
          <YAxis type="category" dataKey="name" stroke="var(--muted)" fontSize={10} width={120} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Bar dataKey="cost" fill="#16a34a" name="Cost" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
