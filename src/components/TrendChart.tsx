'use client';

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';

type Datum = {
  date: string;
  clicks: number;
  impressions: number;
  cost: number;
  prevClicks?: number;
  prevImpressions?: number;
  prevCost?: number;
};

export default function TrendChart({ data, showCompare }: { data: Datum[]; showCompare?: boolean }) {
  return (
    <div style={{ width: '100%', height: 320 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={11} />
          <Tooltip contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line type="monotone" dataKey="clicks" stroke="#16a34a" strokeWidth={2} dot={false} name="Clicks" />
          <Line type="monotone" dataKey="impressions" stroke="#dc2626" strokeWidth={2} dot={false} name="Impressions" />
          {showCompare && (
            <>
              <Line type="monotone" dataKey="prevClicks" stroke="#16a34a" strokeWidth={1.5} dot={false} strokeDasharray="4 4" name="Clicks (kỳ trước)" />
              <Line type="monotone" dataKey="prevImpressions" stroke="#dc2626" strokeWidth={1.5} dot={false} strokeDasharray="4 4" name="Impressions (kỳ trước)" />
            </>
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
