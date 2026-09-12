// K-TRAFFIC-V2-γ · Pure TC helpers · D390 (TC1 45-day) · D391 (TC3 lifetime OR recurring≥6mo).
// Zero I/O · zero side-effect · test-first. Consumer: panel.client.tsx + columns.ts.

export interface TrendInput {
  trend: string;                            // 'Uptrend' | 'Neutral' | 'Downtrend' | 'Insufficient'
  growth: number;                           // -1..1
  months: number;                           // số tháng có data
}

export interface CommissionInput {
  type: string;                             // 'lifetime' | 'recurring' | 'onetime' | ''
  months: number | null;
}

export interface DerivedStatusInput {
  tc1: boolean;
  tc2: boolean;
  tc3: boolean;
  tc4: boolean;
}

export type DerivedStatus = 'READY' | 'WATCH' | 'SKIP';

export function computeTC1(adsAdvertiserCount: number, windowDays: number = 45): boolean {
  // D390: TC1 window is 45 days not 90.
  // Guard against caller pushing legacy 90-day default: only 45 accepted.
  if (!Number.isFinite(adsAdvertiserCount) || adsAdvertiserCount < 0) return false;
  if (windowDays !== 45) return false;
  return adsAdvertiserCount >= 2;
}

export function computeTC2(trend: TrendInput | null): boolean {
  // Uptrend when growth > 0 across ≥ 3 months.
  if (!trend) return false;
  if (trend.months < 3) return false;
  return trend.trend === 'Uptrend' && trend.growth > 0;
}

export function computeTC3(commission: CommissionInput | null | undefined): boolean {
  // D391: TC3 requires lifetime OR recurring 6+ months.
  if (!commission) return false;
  if (commission.type === 'lifetime') return true;
  if (commission.type === 'recurring' && (commission.months ?? 0) >= 6) return true;
  return false;
}

export function computeTC4(enterprise: boolean, subscription: boolean): boolean {
  // Enterprise plan OR physical subscription — TC4 pass.
  return !!(enterprise || subscription);
}

export function deriveStatus(input: DerivedStatusInput): DerivedStatus {
  const { tc1, tc2, tc3 } = input;
  if (tc1 && tc2 && tc3) return 'READY';
  if (tc1 || tc2) return 'WATCH';
  return 'SKIP';
}
