export default function StatCard({ label, value, sub, accent }: {
  label: string;
  value: string;
  sub?: string;
  accent?: 'green' | 'red' | 'plain';
}) {
  const color = accent === 'green' ? '#16a34a' : accent === 'red' ? '#dc2626' : undefined;
  return (
    <div className="card px-5 py-4">
      <div className="muted text-xs uppercase tracking-wide font-medium">{label}</div>
      <div className="text-2xl font-bold mt-1.5 font-mono" style={{ color }}>{value}</div>
      {sub && <div className="muted text-xs mt-1">{sub}</div>}
    </div>
  );
}
