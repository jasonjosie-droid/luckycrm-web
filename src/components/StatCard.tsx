export default function StatCard({ label, value, sub, accent }: {
  label: string;
  value: string;
  sub?: string;
  accent?: 'green' | 'red' | 'plain';
}) {
  const color = accent === 'green' ? 'var(--data-pos)' : accent === 'red' ? 'var(--data-neg)' : undefined;
  return (
    <div className="card px-5 py-4">
      <div className="muted text-xs uppercase tracking-wide font-medium">{label}</div>
      <div className="text-2xl font-strong mt-1.5 font-mono" style={{ color }}>{value}</div>
      {sub && <div className="muted text-xs mt-1">{sub}</div>}
    </div>
  );
}
