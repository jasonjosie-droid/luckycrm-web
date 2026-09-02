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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-decorative)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={11} />
          <Tooltip contentStyle={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {/* K5b V8 · chart Recharts stroke → semantic data tokens (Lối B MIXED tier 1 · OUR tokens for chart domain). */}
          <Line type="monotone" dataKey="clicks" stroke="var(--data-pos)" strokeWidth={2} dot={false} name="Clicks" />
          <Line type="monotone" dataKey="impressions" stroke="var(--data-neg)" strokeWidth={2} dot={false} name="Impressions" />
          {showCompare && (
            <>
              <Line type="monotone" dataKey="prevClicks" stroke="var(--data-pos)" strokeWidth={1.5} dot={false} strokeDasharray="4 4" name="Clicks (kỳ trước)" />
              <Line type="monotone" dataKey="prevImpressions" stroke="var(--data-neg)" strokeWidth={1.5} dot={false} strokeDasharray="4 4" name="Impressions (kỳ trước)" />
            </>
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
