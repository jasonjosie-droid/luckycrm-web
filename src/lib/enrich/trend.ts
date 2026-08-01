// Trend computer — 3-month rolling monthly visits → Uptrend/Neutral/Downtrend/Insufficient.
// Port từ LuckyAds lib/traffic.js computeTrend. Thresholds: up >0, down <-5%.

export type TrendLabel = 'Uptrend' | 'Neutral' | 'Downtrend' | 'Insufficient';
export type TrendResult = { trend: TrendLabel; growth: number; months: number };

const UP_THRESHOLD = 0;
const DOWN_THRESHOLD = -0.05;

export function computeTrend(monthlyTrend: Record<string, number> | null | undefined): TrendResult {
  if (!monthlyTrend || typeof monthlyTrend !== 'object') return { trend: 'Insufficient', growth: 0, months: 0 };
  const entries = Object.entries(monthlyTrend)
    .map(([m, v]) => [String(m), Number(v)] as [string, number])
    .filter(([, v]) => Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  const months = entries.length;
  if (months < 3) return { trend: 'Insufficient', growth: 0, months };
  const last3 = entries.slice(-3);
  const oldest = last3[0][1];
  const newest = last3[last3.length - 1][1];
  if (!oldest) return { trend: 'Insufficient', growth: 0, months };
  const growth = (newest - oldest) / oldest;
  const trend: TrendLabel = growth > UP_THRESHOLD ? 'Uptrend' : growth <= DOWN_THRESHOLD ? 'Downtrend' : 'Neutral';
  return { trend, growth, months };
}
