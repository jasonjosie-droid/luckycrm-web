// Dashboard v1 Phase B · timeframe resolver.
// PLAN §6.B.2 + RULE-11 · fixed TZ Asia/Ho_Chi_Minh (UTC+7, no DST).
// Kept as pure JS (Intl + arithmetic) — no date-fns-tz dependency introduced.

export type Timeframe =
  | 'Today' | 'Y' | '7D' | '4W' | 'MTD' | 'QTD' | 'YTD'
  | 'Prev4W' | 'Prev12W' | 'Prev12M';

export const TIMEFRAME_PRESETS: readonly Timeframe[] = [
  'Today', 'Y', '7D', '4W', 'MTD', 'QTD', 'YTD', 'Prev4W', 'Prev12W', 'Prev12M',
] as const;

export function isTimeframe(v: unknown): v is Timeframe {
  return typeof v === 'string' && (TIMEFRAME_PRESETS as readonly string[]).includes(v);
}

export const VN_TZ = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 3600 * 1000;

// Return "wall-clock" fields of `d` as observed in Vietnam.
function vnFields(d: Date): { y: number; m: number; day: number } {
  const t = d.getTime() + VN_OFFSET_MS;
  const u = new Date(t);
  return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() };
}

// Compose a Date whose UTC instant equals VN wall-clock (y, m, day, h, min).
function vnDate(y: number, m: number, day: number, h = 0, min = 0): Date {
  return new Date(Date.UTC(y, m, day, h, min) - VN_OFFSET_MS);
}

function startOfDayVN(d: Date): Date {
  const { y, m, day } = vnFields(d);
  return vnDate(y, m, day, 0, 0);
}
function endOfDayVN(d: Date): Date {
  const { y, m, day } = vnFields(d);
  return new Date(vnDate(y, m, day, 0, 0).getTime() + 24 * 3600 * 1000 - 1);
}
function addDaysVN(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}
function startOfMonthVN(d: Date): Date {
  const { y, m } = vnFields(d);
  return vnDate(y, m, 1);
}
function startOfQuarterVN(d: Date): Date {
  const { y, m } = vnFields(d);
  const qStart = m - (m % 3);
  return vnDate(y, qStart, 1);
}
function startOfYearVN(d: Date): Date {
  const { y } = vnFields(d);
  return vnDate(y, 0, 1);
}
function addMonthsVN(d: Date, delta: number): Date {
  const { y, m, day } = vnFields(d);
  return vnDate(y, m + delta, day);
}

export type TimeframeRange = { from: string; to: string; label: Timeframe };

export function resolveTimeframe(preset: Timeframe, now: Date = new Date()): TimeframeRange {
  const nowVN = now;
  const startToday = startOfDayVN(nowVN);
  const endToday = endOfDayVN(nowVN);

  switch (preset) {
    case 'Today':
      return { from: startToday.toISOString(), to: nowVN.toISOString(), label: preset };
    case 'Y': {
      const y = addDaysVN(startToday, -1);
      return { from: y.toISOString(), to: endOfDayVN(y).toISOString(), label: preset };
    }
    case '7D':
      return { from: addDaysVN(startToday, -6).toISOString(), to: endToday.toISOString(), label: preset };
    case '4W':
      return { from: addDaysVN(startToday, -27).toISOString(), to: endToday.toISOString(), label: preset };
    case 'MTD':
      return { from: startOfMonthVN(nowVN).toISOString(), to: nowVN.toISOString(), label: preset };
    case 'QTD':
      return { from: startOfQuarterVN(nowVN).toISOString(), to: nowVN.toISOString(), label: preset };
    case 'YTD':
      return { from: startOfYearVN(nowVN).toISOString(), to: nowVN.toISOString(), label: preset };
    case 'Prev4W': {
      const to = addDaysVN(startToday, -28);
      const from = addDaysVN(startToday, -55);
      return { from: from.toISOString(), to: endOfDayVN(to).toISOString(), label: preset };
    }
    case 'Prev12W':
      return { from: addDaysVN(startToday, -83).toISOString(), to: endToday.toISOString(), label: preset };
    case 'Prev12M':
      return { from: addMonthsVN(startToday, -12).toISOString(), to: endToday.toISOString(), label: preset };
  }
}

// Same duration ending 1ms before `range.from` — used for delta30d comparisons.
export function previousRange(range: TimeframeRange): TimeframeRange {
  const from = new Date(range.from).getTime();
  const to = new Date(range.to).getTime();
  const span = to - from;
  const prevTo = from - 1;
  const prevFrom = prevTo - span;
  return { from: new Date(prevFrom).toISOString(), to: new Date(prevTo).toISOString(), label: range.label };
}

// "YYYY-MM-DD" in VN wall-clock — matches Prisma String date columns.
export function ymdVN(d: Date): string {
  const { y, m, day } = vnFields(d);
  const mm = String(m + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${y}-${mm}-${dd}`;
}
