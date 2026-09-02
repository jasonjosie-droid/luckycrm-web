'use client';

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';

type Datum = {
  date: string;
  spend: number;
  commission: number;
  roi: number | null;
};

export default function AffiliateTrend({ data }: { data: Datum[] }) {
  return (
    <div style={{ width: '100%', height: 300 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-decorative)" />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => v.slice(5)} />
          <YAxis stroke="var(--muted)" fontSize={11} />
          <Tooltip contentStyle={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 6, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line type="monotone" dataKey="spend" stroke="var(--data-neg)" strokeWidth={2} dot={false} name="Spend" />
          <Line type="monotone" dataKey="commission" stroke="var(--data-pos)" strokeWidth={2} dot={false} name="Commission" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
