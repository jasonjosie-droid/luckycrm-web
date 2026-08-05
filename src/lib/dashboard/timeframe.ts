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

// HOTFIX (post-e02a1a9) · carry BOTH the ISO string form and the pre-built
// Date object. Consumers that need a Date MUST use fromDate/toDate directly,
// NEVER `new Date(range.from + 'T00:00:00+07:00')` — `from` is already a full
// ISO timestamp (`.toISOString()`), so string-concatenating a time suffix
// produces an Invalid Date. See ship report §7.
export type TimeframeRange = {
  from: string;
  to: string;
  label: Timeframe;
  fromDate: Date;
  toDate: Date;
};

function buildRange(from: Date, to: Date, label: Timeframe): TimeframeRange {
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    label,
    fromDate: from,
    toDate: to,
  };
}

export function resolveTimeframe(preset: Timeframe, now: Date = new Date()): TimeframeRange {
  const nowVN = now;
  const startToday = startOfDayVN(nowVN);
  const endToday = endOfDayVN(nowVN);

  switch (preset) {
    case 'Today':
      return buildRange(startToday, nowVN, preset);
    case 'Y': {
      const y = addDaysVN(startToday, -1);
      return buildRange(y, endOfDayVN(y), preset);
    }
    case '7D':
      return buildRange(addDaysVN(startToday, -6), endToday, preset);
    case '4W':
      return buildRange(addDaysVN(startToday, -27), endToday, preset);
    case 'MTD':
      return buildRange(startOfMonthVN(nowVN), nowVN, preset);
    case 'QTD':
      return buildRange(startOfQuarterVN(nowVN), nowVN, preset);
    case 'YTD':
      return buildRange(startOfYearVN(nowVN), nowVN, preset);
    case 'Prev4W': {
      const to = addDaysVN(startToday, -28);
      const from = addDaysVN(startToday, -55);
      return buildRange(from, endOfDayVN(to), preset);
    }
    case 'Prev12W':
      return buildRange(addDaysVN(startToday, -83), endToday, preset);
    case 'Prev12M':
      return buildRange(addMonthsVN(startToday, -12), endToday, preset);
  }
}

// Same duration ending 1ms before `range.from` — used for delta30d comparisons.
export function previousRange(range: TimeframeRange): TimeframeRange {
  const from = range.fromDate.getTime();
  const to = range.toDate.getTime();
  const span = to - from;
  const prevTo = new Date(from - 1);
  const prevFrom = new Date(from - 1 - span);
  return buildRange(prevFrom, prevTo, range.label);
}

// "YYYY-MM-DD" in VN wall-clock — matches Prisma String date columns.
export function ymdVN(d: Date): string {
  const { y, m, day } = vnFields(d);
  const mm = String(m + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${y}-${mm}-${dd}`;
}
