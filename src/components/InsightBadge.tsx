const COLORS: Record<string, { bg: string; fg: string }> = {
  INFO:   { bg: '#f4f4f5', fg: '#6b7280' },
  WATCH:  { bg: '#fff7ed', fg: '#9a3412' },
  ACTION: { bg: '#fee2e2', fg: '#dc2626' },
  URGENT: { bg: '#fee2e2', fg: '#991b1b' },
};

export default function InsightBadge({ severity }: { severity: string }) {
  const c = COLORS[severity] || COLORS.INFO;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold" style={{ background: c.bg, color: c.fg }}>
      {severity}
    </span>
  );
}
