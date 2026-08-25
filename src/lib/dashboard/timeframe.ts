// Dashboard v1 · timeframe resolver v2 (Timeframe v2 · plans/20260807-timeframe-v2/PLAN.md).
// TZ Asia/Ho_Chi_Minh cố định (UTC+7, no DST). Pure JS (Intl + arithmetic).

// ─── Types ──────────────────────────────────────────────────────────────

/** 11 preset đóng — hàng nhanh 7 nút + Prev tháng + YTD + 4 quý. */
export type TimeframePreset =
  | 'Today' | 'Y' | '7D' | '30D'
  | 'MTD' | 'PrevMonth' | 'YTD'
  | 'Q1' | 'Q2' | 'Q3' | 'Q4';

/** Custom range gõ tay, chuẩn hoá qua `normalizeCustomRange`. */
export type TimeframeCustom = { kind: 'custom'; from: string; to: string };

/** Aliases giữ 1 release (bookmark cũ + `/api/dashboard/v1`).
 *  Log console.warn CHỈ ở dev. Phase C sẽ narrow bằng cách xoá khỏi union. */
export type TimeframePresetLegacy = '4W' | 'QTD' | 'Prev4W' | 'Prev12W' | 'Prev12M';

/** Chỉ preset string (v2 + legacy). Compat cho 13 consumer đang dùng
 *  `Record<Timeframe, X>` / `Timeframe = string` fallback `'4W'`. Phase C sẽ
 *  narrow bỏ legacy. */
export type Timeframe = TimeframePreset | TimeframePresetLegacy;

/** Input mở rộng: preset string + custom object. Dùng cho parser/resolver
 *  v2 (parseTimeframeParam, resolveTimeframe, granularityOf, cache key).
 *  Consumer switch/highlight nên dùng `range.preset` (string discriminator),
 *  KHÔNG so `TimeframeInput` object trực tiếp. */
export type TimeframeInput = Timeframe | TimeframeCustom;

/** NGÀY = chỉ tin cột chi tiêu · KỲ = mở khoá hoa hồng + P&L (CANON §B9). */
export type TimeframeGranularity = 'DAY' | 'PERIOD';

const PRESETS_V2: readonly TimeframePreset[] = [
  'Today', 'Y', '7D', '30D',
  'MTD', 'PrevMonth', 'YTD',
  'Q1', 'Q2', 'Q3', 'Q4',
] as const;

const PRESETS_LEGACY: readonly TimeframePresetLegacy[] = [
  '4W', 'QTD', 'Prev4W', 'Prev12W', 'Prev12M',
] as const;

/** Preset v2 dùng cho UI mới (Phase B `TimeframeControl`). */
export const TIMEFRAME_PRESETS_V2: readonly TimeframePreset[] = PRESETS_V2;

/** BACK-COMPAT · Phase A giữ export cũ = 10 preset legacy (khớp `LABEL:
 *  Record<Timeframe, string>` trong `TimeframePillW1.tsx` để UI hiện tại
 *  không vỡ TS). Phase B chuyển TimeframePillW1 sang `TIMEFRAME_PRESETS_V2`. */
export const TIMEFRAME_PRESETS: readonly Timeframe[] = [
  'Today', 'Y', '7D', '4W', 'MTD', 'QTD', 'YTD', 'Prev4W', 'Prev12W', 'Prev12M',
] as const;

export function isTimeframePreset(v: unknown): v is TimeframePreset {
  return typeof v === 'string' && (PRESETS_V2 as readonly string[]).includes(v);
}

export function isTimeframePresetLegacy(v: unknown): v is TimeframePresetLegacy {
  return typeof v === 'string' && (PRESETS_LEGACY as readonly string[]).includes(v);
}

/** Back-compat: dùng cho code cũ chỉ care "có phải preset hợp lệ không"
 *  (kể cả legacy). Consumer mới nên dùng `isTimeframePreset`. */
export function isTimeframe(v: unknown): v is TimeframePreset | TimeframePresetLegacy {
  return isTimeframePreset(v) || isTimeframePresetLegacy(v);
}

// ─── VN wall-clock helpers ─────────────────────────────────────────────

export const VN_TZ = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 3600 * 1000;

function vnFields(d: Date): { y: number; m: number; day: number } {
  const t = d.getTime() + VN_OFFSET_MS;
  const u = new Date(t);
  return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() };
}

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
function endOfMonthVN(d: Date): Date {
  const { y, m } = vnFields(d);
  // ngày 1 tháng sau − 1ms
  return new Date(vnDate(y, m + 1, 1).getTime() - 1);
}
function startOfYearVN(d: Date): Date {
  const { y } = vnFields(d);
  return vnDate(y, 0, 1);
}
function addMonthsVN(d: Date, delta: number): Date {
  const { y, m, day } = vnFields(d);
  return vnDate(y, m + delta, day);
}
function daysInMonthVN(y: number, m: number): number {
  return vnFields(new Date(vnDate(y, m + 1, 1).getTime() - 1)).day;
}

// ─── TimeframeRange ────────────────────────────────────────────────────

// HOTFIX (post-e02a1a9) · `label` là ISO string (Date.toISOString()); consumer
// cần Date PHẢI dùng `fromDate/toDate` — KHÔNG `new Date(range.from + 'T...')`
// vì `from` đã có suffix `Z` ⇒ chuỗi nối = Invalid Date. `preset` là
// discriminator string ('Today'..'Q4' | 'custom') để UI highlight tab.
export type TimeframeRange = {
  from: string;
  to: string;
  fromDate: Date;
  toDate: Date;
  preset: TimeframePreset | 'custom';
  label: string; // display text — preset name hoặc "YYYY-MM-DD → YYYY-MM-DD"
};

function buildRange(
  from: Date,
  to: Date,
  preset: TimeframePreset | 'custom',
  label: string,
): TimeframeRange {
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    fromDate: from,
    toDate: to,
    preset,
    label,
  };
}

// ─── Custom range normalization (5 bước D6) ────────────────────────────

// Regex ngày chặt: YYYY-MM-DD. Không cho phép giờ/phút.
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseYmd(raw: unknown): { y: number; m: number; day: number } | null {
  if (typeof raw !== 'string' || !YMD_RE.test(raw)) return null;
  const y = Number(raw.slice(0, 4));
  const m = Number(raw.slice(5, 7));
  const day = Number(raw.slice(8, 10));
  if (m < 1 || m > 12) return null;
  if (day < 1 || day > 31) return null;
  // Loại 30/02, 31/04, ... bằng cách đối chiếu ngày trong tháng thực.
  if (day > daysInMonthVN(y, m - 1)) return null;
  return { y, m: m - 1, day };
}

function ymdOf(d: Date): string {
  const { y, m, day } = vnFields(d);
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export type NormalizeCustomResult =
  | { ok: true; from: string; to: string }
  | { ok: false; reason: 'parse' | 'invalid_after_clamp' };

/**
 * 5 bước chuẩn hoá custom range (PLAN §3 D6):
 *   1. Parse YYYY-MM-DD, sai định dạng → { ok:false, reason:'parse' }
 *   2. from > to → hoán đổi
 *   3. to > hôm nay (VN) → kẹp to = hôm nay
 *   4. (to − from) > 366 ngày → kẹp from = to − 365
 *   5. Nếu sau bước 3, from > to → { ok:false, reason:'invalid_after_clamp' }
 *      (bảo vệ trường hợp cả from + to nằm ở tương lai)
 *
 * PURE — không side-effect; fallback '30D' là quyết định của caller.
 */
export function normalizeCustomRange(
  input: { from: unknown; to: unknown },
  now: Date = new Date(),
): NormalizeCustomResult {
  // Bước 1: parse
  let a = parseYmd(input.from);
  let b = parseYmd(input.to);
  if (!a || !b) return { ok: false, reason: 'parse' };

  // Bước 2: hoán đổi nếu a > b
  const aMs = vnDate(a.y, a.m, a.day).getTime();
  const bMs = vnDate(b.y, b.m, b.day).getTime();
  let fromT = Math.min(aMs, bMs);
  let toT = Math.max(aMs, bMs);

  // Bước 3: kẹp to về hôm nay VN nếu tương lai
  const todayT = startOfDayVN(now).getTime();
  if (toT > todayT) toT = todayT;

  // Bước 5 (sau bước 3): nếu from > to (cả 2 nằm tương lai) → invalid
  if (fromT > toT) return { ok: false, reason: 'invalid_after_clamp' };

  // Bước 4: kẹp span ≤ 366 ngày (giữ 366 ngày inclusive)
  const MAX_SPAN_MS = 365 * 86_400_000;
  if (toT - fromT > MAX_SPAN_MS) fromT = toT - MAX_SPAN_MS;

  return { ok: true, from: ymdOf(new Date(fromT)), to: ymdOf(new Date(toT)) };
}

// ─── Alias resolver (legacy → v2) ──────────────────────────────────────

function warnLegacy(alias: TimeframePresetLegacy): void {
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.warn(
      `[timeframe] legacy preset '${alias}' still parses in this release but will be removed. See plans/20260807-timeframe-v2/PLAN.md §3.`,
    );
  }
}

function currentQuarterPreset(now: Date): TimeframePreset {
  const { m } = vnFields(now);
  return (['Q1', 'Q2', 'Q3', 'Q4'] as const)[Math.floor(m / 3)];
}

/**
 * Map preset cũ → Timeframe v2, giữ NGUYÊN data (không đổi range).
 *   - '4W'      → '30D' (28→30 ngày, chấp nhận lệch 2 ngày cùng ngữ nghĩa)
 *   - 'QTD'     → Q_current (kẹp today theo G2 → khớp startOfQuarter → today)
 *   - 'Prev4W'  → custom range 55..28 ngày trước hôm nay
 *   - 'Prev12W' → custom range 12 tuần recent (giữ nguyên hành vi cũ)
 *   - 'Prev12M' → custom range 12 tháng recent (giữ nguyên hành vi cũ)
 */
function resolveLegacyAlias(alias: TimeframePresetLegacy, now: Date): TimeframeInput {
  warnLegacy(alias);
  const startToday = startOfDayVN(now);
  switch (alias) {
    case '4W':
      return '30D';
    case 'QTD':
      return currentQuarterPreset(now);
    case 'Prev4W': {
      const to = addDaysVN(startToday, -28);
      const from = addDaysVN(startToday, -55);
      return { kind: 'custom', from: ymdOf(from), to: ymdOf(to) };
    }
    case 'Prev12W': {
      const from = addDaysVN(startToday, -83);
      return { kind: 'custom', from: ymdOf(from), to: ymdOf(startToday) };
    }
    case 'Prev12M': {
      const from = addMonthsVN(startToday, -12);
      return { kind: 'custom', from: ymdOf(from), to: ymdOf(startToday) };
    }
  }
}

// ─── resolveTimeframe ──────────────────────────────────────────────────

/** Resolve preset/custom → range đầy đủ. Custom được chuẩn hoá lại
 *  defensive (caller có thể bypass parser). Custom invalid → fallback '30D'.
 *  Legacy preset string ('4W'|'QTD'|'Prev*') tự map v2 (giữ NGUYÊN data cũ). */
export function resolveTimeframe(tf: TimeframeInput, now: Date = new Date()): TimeframeRange {
  // Custom object
  if (typeof tf === 'object' && tf !== null && tf.kind === 'custom') {
    const norm = normalizeCustomRange({ from: tf.from, to: tf.to }, now);
    // §HF-2 · V5 · D241 · mặc định toàn hệ đổi sang 'MTD' (tháng này).
    if (!norm.ok) return resolveTimeframe('MTD', now);
    const f = parseYmd(norm.from)!;
    const t = parseYmd(norm.to)!;
    const from = vnDate(f.y, f.m, f.day, 0, 0);
    const to = new Date(vnDate(t.y, t.m, t.day, 0, 0).getTime() + 24 * 3600 * 1000 - 1);
    return buildRange(from, to, 'custom', `${norm.from} → ${norm.to}`);
  }

  // Legacy alias (13 consumer chưa migrate sang v2 vẫn hoạt động — Phase C).
  if (typeof tf === 'string' && isTimeframePresetLegacy(tf)) {
    return resolveTimeframe(resolveLegacyAlias(tf, now), now);
  }

  const preset = tf as TimeframePreset;
  const nowVN = now;
  const startToday = startOfDayVN(nowVN);
  const endToday = endOfDayVN(nowVN);

  switch (preset) {
    case 'Today':
      return buildRange(startToday, nowVN, preset, 'Hôm nay');
    case 'Y': {
      const y = addDaysVN(startToday, -1);
      return buildRange(y, endOfDayVN(y), preset, 'Hôm qua');
    }
    case '7D':
      return buildRange(addDaysVN(startToday, -6), endToday, preset, '7 ngày');
    case '30D':
      return buildRange(addDaysVN(startToday, -29), endToday, preset, '30 ngày');
    case 'MTD':
      return buildRange(startOfMonthVN(nowVN), nowVN, preset, 'Tháng này');
    case 'PrevMonth': {
      const prevMonthAnchor = addMonthsVN(startToday, -1);
      const from = startOfMonthVN(prevMonthAnchor);
      const to = endOfMonthVN(prevMonthAnchor);
      return buildRange(from, to, preset, 'Tháng trước');
    }
    case 'YTD':
      return buildRange(startOfYearVN(nowVN), nowVN, preset, 'YTD');
    case 'Q1':
    case 'Q2':
    case 'Q3':
    case 'Q4': {
      const { y: nowY } = vnFields(nowVN);
      const qIdx = Number(preset.slice(1)) - 1;
      const qStartMonth = qIdx * 3;
      const from = vnDate(nowY, qStartMonth, 1);
      // Q hiện tại kẹp to = min(endOfQuarter, hôm nay) — G2
      const endQ = new Date(vnDate(nowY, qStartMonth + 3, 1).getTime() - 1);
      const to = endQ.getTime() > nowVN.getTime() ? nowVN : endQ;
      return buildRange(from, to, preset, preset);
    }
  }
}

// ─── granularityOf (rule tường minh G1) ────────────────────────────────

const DAY_PRESETS: readonly TimeframePreset[] = ['Today', 'Y', '7D', '30D'];
const PERIOD_PRESETS: readonly TimeframePreset[] = ['MTD', 'PrevMonth', 'YTD', 'Q1', 'Q2', 'Q3', 'Q4'];

/**
 * Rule (PLAN §3 + G1):
 *   Bước 1  tf preset ∈ DAY_PRESETS                → DAY
 *   Bước 2  tf preset ∈ PERIOD_PRESETS             → PERIOD
 *   Bước 3  tf custom → PERIOD nếu THOẢ CẢ 2:
 *             (a) from = ngày 1 của tháng
 *             (b) to = ngày cuối tháng của (t.y,t.m)  HOẶC
 *                 to = hôm nay VN (giải MTD-equivalent + QTD-equivalent)
 *           Ngược lại → DAY
 * `range` ưu tiên `fromDate/toDate` — KHÔNG parse `from` string.
 */
export function granularityOf(tf: TimeframeInput, now: Date = new Date()): TimeframeGranularity {
  if (typeof tf === 'string') {
    if ((DAY_PRESETS as readonly string[]).includes(tf)) return 'DAY';
    if ((PERIOD_PRESETS as readonly string[]).includes(tf)) return 'PERIOD';
    // Legacy alias — resolve via alias table rồi recurse.
    if (isTimeframePresetLegacy(tf)) return granularityOf(resolveLegacyAlias(tf, now), now);
    return 'DAY'; // defensive — không nên tới đây
  }
  // Custom: dựng range để lấy fromDate/toDate đã chuẩn hoá
  const r = resolveTimeframe(tf, now);
  if (r.preset !== 'custom') {
    // Fallback path (invalid custom → '30D') — trả theo preset kết quả
    return granularityOf(r.preset, now);
  }
  const f = vnFields(r.fromDate);
  const t = vnFields(r.toDate);
  const today = vnFields(now);
  const isFirstOfMonth = f.day === 1;
  const lastDayOfT = daysInMonthVN(t.y, t.m);
  const isEndOfMonth = t.day === lastDayOfT;
  const isToday = t.y === today.y && t.m === today.m && t.day === today.day;
  return isFirstOfMonth && (isEndOfMonth || isToday) ? 'PERIOD' : 'DAY';
}

// ─── previousRange ─────────────────────────────────────────────────────

/** Cùng độ dài, kết thúc 1ms trước `range.from`. Custom range: label tự sinh
 *  từ from/to mới ⇒ cache key phân biệt được với range hiện tại (tránh
 *  cache poisoning). */
export function previousRange(range: TimeframeRange): TimeframeRange {
  const from = range.fromDate.getTime();
  const to = range.toDate.getTime();
  const span = to - from;
  const prevTo = new Date(from - 1);
  const prevFrom = new Date(from - 1 - span);
  const preset = range.preset;
  const label =
    preset === 'custom'
      ? `${ymdOf(prevFrom)} → ${ymdOf(prevTo)}`
      : `${range.label} (kỳ trước)`;
  return {
    from: prevFrom.toISOString(),
    to: prevTo.toISOString(),
    fromDate: prevFrom,
    toDate: prevTo,
    preset,
    label,
  };
}

// ─── parseTimeframeParam (URL) ─────────────────────────────────────────

export type ParseTimeframeSource = {
  get(key: string): string | null;
};

/**
 * Rule ưu tiên (G6): `?tf` thắng `?from/?to` khi mâu thuẫn.
 *   - `?tf` là preset v2 → dùng preset, bỏ from/to (warn dev nếu có).
 *   - `?tf` là legacy alias → map v2 (`resolveLegacyAlias`).
 *   - `?tf === 'custom'` HOẶC (`?tf` vắng AND có `?from/?to`)
 *       → chuẩn hoá custom range. Invalid → '30D' (warn dev).
 *   - Không có gì → '30D' (default an toàn).
 *   - `?tfy` (year) đọc cho Q1..Q4; nếu không hợp lệ, dùng năm hiện tại.
 *     Truyền qua `now = vnDate(tfy, 6, 15)` để `resolveTimeframe` compute
 *     đúng năm mà không cần đổi signature.
 */
export function parseTimeframeParam(
  sp: ParseTimeframeSource,
  now: Date = new Date(),
): { timeframe: TimeframeInput; nowForResolve: Date } {
  const rawTf = sp.get('tf');
  const rawFrom = sp.get('from');
  const rawTo = sp.get('to');
  const rawTfy = sp.get('tfy');

  // ?tfy chỉ có nghĩa cho Q1..Q4 preset
  let nowForResolve = now;
  if (rawTfy && /^\d{4}$/.test(rawTfy)) {
    const yr = Number(rawTfy);
    if (yr >= 2000 && yr <= 2100) {
      // Neo giữa Q3 để mọi Q1..Q4 của năm đó resolve đúng
      nowForResolve = vnDate(yr, 6, 15);
    }
  }

  // 1. ?tf là preset v2
  if (rawTf && isTimeframePreset(rawTf)) {
    if ((rawFrom || rawTo) && process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.warn(
        `[timeframe] ?tf='${rawTf}' trumps ?from/?to; drop from/to or set ?tf=custom.`,
      );
    }
    return { timeframe: rawTf, nowForResolve };
  }

  // 2. ?tf là legacy alias
  if (rawTf && isTimeframePresetLegacy(rawTf)) {
    return { timeframe: resolveLegacyAlias(rawTf, nowForResolve), nowForResolve };
  }

  // 3. ?tf === 'custom' HOẶC (?tf vắng AND có ?from/?to)
  const wantsCustom = rawTf === 'custom' || (!rawTf && (rawFrom || rawTo));
  if (wantsCustom) {
    const norm = normalizeCustomRange({ from: rawFrom, to: rawTo }, nowForResolve);
    if (norm.ok) {
      return {
        timeframe: { kind: 'custom', from: norm.from, to: norm.to },
        nowForResolve,
      };
    }
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.warn(`[timeframe] custom range invalid (${norm.reason}); falling back to 'MTD'.`);
    }
    // §HF-2 · V5 · D241 · mặc định toàn hệ đổi sang 'MTD' (tháng này).
    return { timeframe: 'MTD', nowForResolve };
  }

  // 4. Không có gì · §HF-2 V5 · D241 · mặc định = 'MTD' (tháng này).
  return { timeframe: 'MTD', nowForResolve };
}

// ─── Cache key ─────────────────────────────────────────────────────────

/** Key ổn định cho cache: preset → `tf<preset>` · custom → `tfC:<from>_<to>`
 *  (from/to đã chuẩn hoá qua normalizeCustomRange, bounded ≤ 366 * 366). */
export function timeframeCacheKey(tf: TimeframeInput): string {
  if (typeof tf === 'string') return `tf${tf}`;
  return `tfC:${tf.from}_${tf.to}`;
}

// ─── ymdVN (giữ nguyên) ────────────────────────────────────────────────

/** "YYYY-MM-DD" trong VN wall-clock — khớp Prisma String date columns. */
export function ymdVN(d: Date): string {
  return ymdOf(d);
}
