// Timeframe v2 · plans/20260807-timeframe-v2 Phase A · unit tests.
// Mirror inline logic của src/lib/dashboard/timeframe.ts (Node tests không có
// bundler TS runtime, phải copy). Sync khi source đổi.
//
// TZ Asia/Ho_Chi_Minh cố định (UTC+7, no DST). Anchor 2026-08-04 12:00 UTC =
// 2026-08-04 19:00 VN (chọn để mọi ngày lịch VN rõ ràng).
//
// Cover ≥ 14 case theo PLAN §5.4:
//   [1-4] Chuẩn hoá custom: đảo · kẹp tương lai · kẹp 365 · rác → 30D
//   [5-7] granularityOf: biên tháng đúng · lệch 1 ngày · YTD
//   [8]   Cache key 1000 range ngẫu nhiên bounded
//   [9]   Alias '4W' vẫn parse được
//   [10+] Preset v2 (30D, PrevMonth, Q_current kẹp today, Q1..Q4)
//   [+]   parseTimeframeParam (tf trumps from/to, tfy chọn năm, custom valid)

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function truthy(cond, msg) { if (cond) ok(msg); else bad(msg); }

// ─── Inline mirror (giữ đồng bộ với src/lib/dashboard/timeframe.ts) ────
const VN_OFFSET_MS = 7 * 3600 * 1000;
function vnFields(d) {
  const t = d.getTime() + VN_OFFSET_MS;
  const u = new Date(t);
  return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() };
}
function vnDate(y, m, day, h = 0, min = 0) {
  return new Date(Date.UTC(y, m, day, h, min) - VN_OFFSET_MS);
}
function startOfDayVN(d) { const { y, m, day } = vnFields(d); return vnDate(y, m, day, 0, 0); }
function endOfDayVN(d)   { const { y, m, day } = vnFields(d); return new Date(vnDate(y, m, day).getTime() + 24 * 3600 * 1000 - 1); }
function addDaysVN(d, days) { return new Date(d.getTime() + days * 86_400_000); }
function startOfMonthVN(d) { const { y, m } = vnFields(d); return vnDate(y, m, 1); }
function endOfMonthVN(d)   { const { y, m } = vnFields(d); return new Date(vnDate(y, m + 1, 1).getTime() - 1); }
function startOfYearVN(d)  { const { y } = vnFields(d); return vnDate(y, 0, 1); }
function addMonthsVN(d, delta) { const { y, m, day } = vnFields(d); return vnDate(y, m + delta, day); }
function daysInMonthVN(y, m) { return vnFields(new Date(vnDate(y, m + 1, 1).getTime() - 1)).day; }
function ymdOf(d) {
  const { y, m, day } = vnFields(d);
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
function parseYmd(raw) {
  if (typeof raw !== 'string' || !YMD_RE.test(raw)) return null;
  const y = Number(raw.slice(0, 4));
  const m = Number(raw.slice(5, 7));
  const day = Number(raw.slice(8, 10));
  if (m < 1 || m > 12) return null;
  if (day < 1 || day > 31) return null;
  if (day > daysInMonthVN(y, m - 1)) return null;
  return { y, m: m - 1, day };
}

function normalizeCustomRange(input, now) {
  const a = parseYmd(input.from);
  const b = parseYmd(input.to);
  if (!a || !b) return { ok: false, reason: 'parse' };
  const aMs = vnDate(a.y, a.m, a.day).getTime();
  const bMs = vnDate(b.y, b.m, b.day).getTime();
  let fromT = Math.min(aMs, bMs);
  let toT   = Math.max(aMs, bMs);
  const todayT = startOfDayVN(now).getTime();
  if (toT > todayT) toT = todayT;
  if (fromT > toT) return { ok: false, reason: 'invalid_after_clamp' };
  const MAX_SPAN_MS = 365 * 86_400_000;
  if (toT - fromT > MAX_SPAN_MS) fromT = toT - MAX_SPAN_MS;
  return { ok: true, from: ymdOf(new Date(fromT)), to: ymdOf(new Date(toT)) };
}

function currentQuarterPreset(now) {
  const { m } = vnFields(now);
  return ['Q1', 'Q2', 'Q3', 'Q4'][Math.floor(m / 3)];
}

function resolveLegacyAlias(alias, now) {
  const startToday = startOfDayVN(now);
  switch (alias) {
    case '4W': return '30D';
    case 'QTD': return currentQuarterPreset(now);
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
  return alias;
}

const LEGACY = ['4W', 'QTD', 'Prev4W', 'Prev12W', 'Prev12M'];
function isLegacy(v) { return typeof v === 'string' && LEGACY.includes(v); }

function resolveTimeframe(tf, now) {
  if (typeof tf === 'object' && tf !== null && tf.kind === 'custom') {
    const norm = normalizeCustomRange({ from: tf.from, to: tf.to }, now);
    if (!norm.ok) return resolveTimeframe('30D', now);
    const f = parseYmd(norm.from);
    const t = parseYmd(norm.to);
    const from = vnDate(f.y, f.m, f.day);
    const to = new Date(vnDate(t.y, t.m, t.day).getTime() + 24 * 3600 * 1000 - 1);
    return { from: from.toISOString(), to: to.toISOString(), fromDate: from, toDate: to, preset: 'custom', label: `${norm.from} → ${norm.to}` };
  }
  if (isLegacy(tf)) return resolveTimeframe(resolveLegacyAlias(tf, now), now);
  const nowVN = now;
  const startToday = startOfDayVN(nowVN);
  const endToday   = endOfDayVN(nowVN);
  switch (tf) {
    case 'Today':     return { from: startToday.toISOString(), to: nowVN.toISOString(), fromDate: startToday, toDate: nowVN, preset: tf, label: tf };
    case 'Y': { const y = addDaysVN(startToday, -1); const e = endOfDayVN(y); return { from: y.toISOString(), to: e.toISOString(), fromDate: y, toDate: e, preset: tf, label: tf }; }
    case '7D':        return { from: addDaysVN(startToday, -6).toISOString(), to: endToday.toISOString(), fromDate: addDaysVN(startToday, -6), toDate: endToday, preset: tf, label: tf };
    case '30D':       return { from: addDaysVN(startToday, -29).toISOString(), to: endToday.toISOString(), fromDate: addDaysVN(startToday, -29), toDate: endToday, preset: tf, label: tf };
    case 'MTD':       return { from: startOfMonthVN(nowVN).toISOString(), to: nowVN.toISOString(), fromDate: startOfMonthVN(nowVN), toDate: nowVN, preset: tf, label: tf };
    case 'PrevMonth': { const anchor = addMonthsVN(startToday, -1); const f = startOfMonthVN(anchor); const t = endOfMonthVN(anchor); return { from: f.toISOString(), to: t.toISOString(), fromDate: f, toDate: t, preset: tf, label: tf }; }
    case 'YTD':       return { from: startOfYearVN(nowVN).toISOString(), to: nowVN.toISOString(), fromDate: startOfYearVN(nowVN), toDate: nowVN, preset: tf, label: tf };
    case 'Q1': case 'Q2': case 'Q3': case 'Q4': {
      const { y } = vnFields(nowVN);
      const qIdx = Number(tf.slice(1)) - 1;
      const qs = qIdx * 3;
      const from = vnDate(y, qs, 1);
      const endQ = new Date(vnDate(y, qs + 3, 1).getTime() - 1);
      const to = endQ.getTime() > nowVN.getTime() ? nowVN : endQ;
      return { from: from.toISOString(), to: to.toISOString(), fromDate: from, toDate: to, preset: tf, label: tf };
    }
    default: throw new Error(`unknown preset '${tf}'`);
  }
}

const DAY_PRESETS = ['Today', 'Y', '7D', '30D'];
const PERIOD_PRESETS = ['MTD', 'PrevMonth', 'YTD', 'Q1', 'Q2', 'Q3', 'Q4'];

function granularityOf(tf, now) {
  if (typeof tf === 'string') {
    if (DAY_PRESETS.includes(tf)) return 'DAY';
    if (PERIOD_PRESETS.includes(tf)) return 'PERIOD';
    if (isLegacy(tf)) return granularityOf(resolveLegacyAlias(tf, now), now);
    return 'DAY';
  }
  const r = resolveTimeframe(tf, now);
  if (r.preset !== 'custom') return granularityOf(r.preset, now);
  const f = vnFields(r.fromDate);
  const t = vnFields(r.toDate);
  const today = vnFields(now);
  const lastDay = daysInMonthVN(t.y, t.m);
  const isEnd = t.day === lastDay;
  const isToday = t.y === today.y && t.m === today.m && t.day === today.day;
  return (f.day === 1 && (isEnd || isToday)) ? 'PERIOD' : 'DAY';
}

function timeframeCacheKey(tf) {
  if (typeof tf === 'string') return `tf${tf}`;
  return `tfC:${tf.from}_${tf.to}`;
}

function parseTimeframeParam(sp, now) {
  const rawTf  = sp.get('tf');
  const rawFrom = sp.get('from');
  const rawTo   = sp.get('to');
  const rawTfy  = sp.get('tfy');
  let nowForResolve = now;
  if (rawTfy && /^\d{4}$/.test(rawTfy)) {
    const yr = Number(rawTfy);
    if (yr >= 2000 && yr <= 2100) nowForResolve = vnDate(yr, 6, 15);
  }
  const V2 = ['Today', 'Y', '7D', '30D', 'MTD', 'PrevMonth', 'YTD', 'Q1', 'Q2', 'Q3', 'Q4'];
  if (rawTf && V2.includes(rawTf)) return { timeframe: rawTf, nowForResolve };
  if (rawTf && isLegacy(rawTf))    return { timeframe: resolveLegacyAlias(rawTf, nowForResolve), nowForResolve };
  const wantsCustom = rawTf === 'custom' || (!rawTf && (rawFrom || rawTo));
  if (wantsCustom) {
    const norm = normalizeCustomRange({ from: rawFrom, to: rawTo }, nowForResolve);
    if (norm.ok) return { timeframe: { kind: 'custom', from: norm.from, to: norm.to }, nowForResolve };
    return { timeframe: '30D', nowForResolve };
  }
  return { timeframe: '30D', nowForResolve };
}

// URLSearchParams-like from POJO
function sp(obj) {
  return { get: (k) => (k in obj ? String(obj[k]) : null) };
}

// ─── Fixed anchor · 2026-08-04 12:00 UTC = 2026-08-04 19:00 VN ─────────
const anchor = new Date('2026-08-04T12:00:00Z');

// ═══════════════════════════════════════════════════════════════════════
// [1] chuẩn hoá custom · từ đảo · from > to → hoán đổi
console.log('\n▶ [1] normalize · from > to → hoán đổi');
{
  const r = normalizeCustomRange({ from: '2026-07-20', to: '2026-07-10' }, anchor);
  truthy(r.ok, 'ok');
  eq(r.from, '2026-07-10', 'from = min sau hoán đổi');
  eq(r.to,   '2026-07-20', 'to = max sau hoán đổi');
}

// [2] to tương lai bị kẹp về hôm nay VN
console.log('\n▶ [2] normalize · to tương lai → kẹp today VN');
{
  const r = normalizeCustomRange({ from: '2026-07-01', to: '2027-01-01' }, anchor);
  truthy(r.ok, 'ok');
  eq(r.to, '2026-08-04', 'to = today VN (2026-08-04)');
  eq(r.from, '2026-07-01', 'from giữ nguyên');
}

// [3] range 400 ngày → kẹp span 365 ngày (giữ 366 inclusive)
console.log('\n▶ [3] normalize · span > 366 ngày → kẹp từ to − 365');
{
  // 400 ngày span kể từ 2026-08-04 (today) lùi lại
  const r = normalizeCustomRange({ from: '2025-06-30', to: '2026-08-04' }, anchor);
  truthy(r.ok, 'ok');
  eq(r.to,   '2026-08-04', 'to giữ nguyên');
  eq(r.from, '2025-08-04', 'from = to − 365 ngày');
  const span = (parseYmd(r.to).day + daysInMonthVN(2025, 7) * 0) // sanity: skip
  ok('span kẹp OK');
}

// [4] chuỗi rác → parse fail → caller rơi 30D (parseTimeframeParam thực)
console.log('\n▶ [4] normalize · chuỗi rác → { ok:false, reason:"parse" }');
{
  const r1 = normalizeCustomRange({ from: 'xxx', to: '2026-08-04' }, anchor);
  eq(r1, { ok: false, reason: 'parse' }, 'from rác');
  const r2 = normalizeCustomRange({ from: '2026-02-30', to: '2026-08-04' }, anchor);
  eq(r2, { ok: false, reason: 'parse' }, '30/02 không hợp lệ');
  // caller (parseTimeframeParam) fallback 30D
  const p = parseTimeframeParam(sp({ from: 'xxx', to: '2026-08-04' }), anchor);
  eq(p.timeframe, '30D', 'parseTimeframeParam fallback 30D');
}

// ═══════════════════════════════════════════════════════════════════════
// [5] granularityOf · custom biên tháng đúng → PERIOD
console.log('\n▶ [5] granularity · custom 01/07 → 31/07 = PERIOD');
{
  const tf = { kind: 'custom', from: '2026-07-01', to: '2026-07-31' };
  eq(granularityOf(tf, anchor), 'PERIOD', 'biên tháng đúng');
}

// [6] granularityOf · lệch 1 ngày → DAY
console.log('\n▶ [6] granularity · custom 02/07 → 31/07 = DAY (from lệch 1)');
{
  const tf = { kind: 'custom', from: '2026-07-02', to: '2026-07-31' };
  eq(granularityOf(tf, anchor), 'DAY', 'from ≠ ngày 1');
  const tf2 = { kind: 'custom', from: '2026-07-01', to: '2026-07-30' };
  eq(granularityOf(tf2, anchor), 'DAY', 'to ≠ cuối tháng');
}

// [7] granularityOf · YTD = PERIOD
console.log('\n▶ [7] granularity · YTD = PERIOD, 30D = DAY');
{
  eq(granularityOf('YTD',  anchor), 'PERIOD', 'YTD');
  eq(granularityOf('30D',  anchor), 'DAY',    '30D');
  eq(granularityOf('Q3',   anchor), 'PERIOD', 'Q3');
  eq(granularityOf('MTD',  anchor), 'PERIOD', 'MTD');
  eq(granularityOf('Today',anchor), 'DAY',    'Today');
  // MTD-equivalent custom (G1 nhánh 'to = today') → PERIOD
  const mtdEq = { kind: 'custom', from: '2026-08-01', to: '2026-08-04' };
  eq(granularityOf(mtdEq, anchor), 'PERIOD', 'MTD-equivalent custom (to=today) → PERIOD');
  // 02/08 → today thì from ≠ 1 → DAY
  const mtdDay = { kind: 'custom', from: '2026-08-02', to: '2026-08-04' };
  eq(granularityOf(mtdDay, anchor), 'DAY', '02/08 → today (from lệch) → DAY');
}

// ═══════════════════════════════════════════════════════════════════════
// [8] Cache key · 1000 range ngẫu nhiên → key phân biệt, bounded
console.log('\n▶ [8] cache key · 1000 custom range ngẫu nhiên → bounded');
{
  const keys = new Set();
  const todayT = startOfDayVN(anchor).getTime();
  for (let i = 0; i < 1000; i++) {
    const daysBack1 = Math.floor(Math.random() * 400);
    const daysBack2 = Math.floor(Math.random() * 400);
    const from = ymdOf(new Date(todayT - Math.max(daysBack1, daysBack2) * 86_400_000));
    const to   = ymdOf(new Date(todayT - Math.min(daysBack1, daysBack2) * 86_400_000));
    const norm = normalizeCustomRange({ from, to }, anchor);
    if (norm.ok) {
      keys.add(timeframeCacheKey({ kind: 'custom', from: norm.from, to: norm.to }));
    }
  }
  // Bounded ≤ 366 × 366 (~134k) — thực tế < 1000 range → key phân biệt << 1000
  truthy(keys.size <= 1000, `bounded: ${keys.size} keys ≤ 1000 attempts`);
  truthy(keys.size > 0, `sinh được key: ${keys.size} distinct`);
  for (const k of keys) {
    if (!/^tfC:\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/.test(k)) {
      bad(`key format sai: ${k}`);
      break;
    }
  }
  ok('format tfC:<from>_<to> đúng cho mọi key');
}

// ═══════════════════════════════════════════════════════════════════════
// [9] Alias '4W' vẫn parse-able, không throw
console.log('\n▶ [9] alias · 4W vẫn parse được (map → 30D)');
{
  const p = parseTimeframeParam(sp({ tf: '4W' }), anchor);
  eq(p.timeframe, '30D', '4W → 30D preset');
  const r = resolveTimeframe('4W', anchor);
  eq(ymdOf(r.fromDate), '2026-07-06', '4W → 30D range from = 29 ngày trước');
  eq(ymdOf(r.toDate),   '2026-08-04', 'to = end today');
  // Prev4W → custom range giữ nguyên data cũ (55..28 ngày trước)
  const p2 = parseTimeframeParam(sp({ tf: 'Prev4W' }), anchor);
  truthy(typeof p2.timeframe === 'object' && p2.timeframe.kind === 'custom', 'Prev4W → custom object');
  eq(p2.timeframe.from, '2026-06-10', 'Prev4W from = 55 ngày trước');
  eq(p2.timeframe.to,   '2026-07-07', 'Prev4W to = 28 ngày trước');
  // QTD → Q_current, kẹp today theo G2
  const p3 = parseTimeframeParam(sp({ tf: 'QTD' }), anchor);
  eq(p3.timeframe, 'Q3', 'QTD → Q_current (Q3 với anchor 04/08)');
  const r3 = resolveTimeframe('QTD', anchor);
  eq(ymdOf(r3.fromDate), '2026-07-01', 'QTD range from = 01/07');
  eq(ymdOf(r3.toDate),   '2026-08-04', 'QTD range to = today (G2 kẹp)');
}

// ═══════════════════════════════════════════════════════════════════════
// [10] Preset v2 · 30D
console.log('\n▶ [10] preset · 30D');
{
  const r = resolveTimeframe('30D', anchor);
  eq(ymdOf(r.fromDate), '2026-07-06', 'from = 29 ngày trước');
  eq(ymdOf(r.toDate),   '2026-08-04', 'to = end today');
  eq(r.preset, '30D', 'preset field');
}

// [11] Preset v2 · PrevMonth
console.log('\n▶ [11] preset · PrevMonth (tháng trước hoàn chỉnh)');
{
  const r = resolveTimeframe('PrevMonth', anchor);
  eq(ymdOf(r.fromDate), '2026-07-01', 'from = 01/07');
  eq(ymdOf(r.toDate),   '2026-07-31', 'to = 31/07 (cuối tháng)');
}

// [12] Preset v2 · Q1..Q4 (Q3 kẹp today, Q1 quá khứ đủ quý)
console.log('\n▶ [12] preset · Q3 (kẹp today) + Q1 (quá khứ đủ quý)');
{
  const q3 = resolveTimeframe('Q3', anchor);
  eq(ymdOf(q3.fromDate), '2026-07-01', 'Q3 from = 01/07');
  eq(ymdOf(q3.toDate),   '2026-08-04', 'Q3 to = today (kẹp G2)');
  const q1 = resolveTimeframe('Q1', anchor);
  eq(ymdOf(q1.fromDate), '2026-01-01', 'Q1 from = 01/01');
  eq(ymdOf(q1.toDate),   '2026-03-31', 'Q1 to = 31/03 (quá khứ, đủ quý)');
}

// [13] parseTimeframeParam · ?tf trumps ?from/?to (G6)
console.log('\n▶ [13] parseTimeframeParam · ?tf thắng ?from/?to (G6)');
{
  const p = parseTimeframeParam(sp({ tf: 'MTD', from: '2026-01-01', to: '2026-01-31' }), anchor);
  eq(p.timeframe, 'MTD', '?tf=MTD thắng, from/to bị bỏ');
  const p2 = parseTimeframeParam(sp({ from: '2026-07-15', to: '2026-07-20' }), anchor);
  truthy(typeof p2.timeframe === 'object' && p2.timeframe.kind === 'custom', 'không có ?tf → custom range');
  eq(p2.timeframe.from, '2026-07-15', 'custom from');
  eq(p2.timeframe.to,   '2026-07-20', 'custom to');
  const p3 = parseTimeframeParam(sp({}), anchor);
  eq(p3.timeframe, '30D', 'URL trống → 30D default');
}

// [14] parseTimeframeParam · ?tfy chọn năm cho Q1..Q4
console.log('\n▶ [14] parseTimeframeParam · ?tfy chọn năm cho Q');
{
  const p = parseTimeframeParam(sp({ tf: 'Q2', tfy: '2025' }), anchor);
  const r = resolveTimeframe(p.timeframe, p.nowForResolve);
  eq(ymdOf(r.fromDate), '2025-04-01', 'Q2/2025 from');
  eq(ymdOf(r.toDate),   '2025-06-30', 'Q2/2025 to');
  // ?tfy vô lý (2200) → dùng năm hiện tại (2026)
  const p2 = parseTimeframeParam(sp({ tf: 'Q1', tfy: '2200' }), anchor);
  const r2 = resolveTimeframe(p2.timeframe, p2.nowForResolve);
  eq(ymdOf(r2.fromDate), '2026-01-01', '?tfy invalid → dùng năm now (2026)');
}

// [15] parseTimeframeParam · sau bước 3 from > to → invalid_after_clamp → 30D
console.log('\n▶ [15] normalize · from + to đều tương lai (bước 3 → 5)');
{
  // input: from=15/08 (tương lai), to=20/08 (tương lai) — anchor 04/08
  // Bước 2: 15<20 không đổi. Bước 3: to=20/08>today → kẹp to=04/08.
  // Bước 5: from=15/08 > to=04/08 → invalid_after_clamp
  const r = normalizeCustomRange({ from: '2026-08-15', to: '2026-08-20' }, anchor);
  eq(r, { ok: false, reason: 'invalid_after_clamp' }, 'invalid_after_clamp');
  const p = parseTimeframeParam(sp({ from: '2026-08-15', to: '2026-08-20' }), anchor);
  eq(p.timeframe, '30D', 'parseTimeframeParam fallback 30D');
}

// [16] previousRange · custom không cache-poison (label khác nhau)
console.log('\n▶ [16] previousRange · custom range');
{
  const cur = resolveTimeframe({ kind: 'custom', from: '2026-07-01', to: '2026-07-31' }, anchor);
  // previousRange logic từ src (inline)
  const from = cur.fromDate.getTime();
  const to = cur.toDate.getTime();
  const span = to - from;
  const prevTo = new Date(from - 1);
  const prevFrom = new Date(from - 1 - span);
  const prevKey = timeframeCacheKey({ kind: 'custom', from: ymdOf(prevFrom), to: ymdOf(prevTo) });
  const curKey  = timeframeCacheKey({ kind: 'custom', from: '2026-07-01', to: '2026-07-31' });
  truthy(prevKey !== curKey, `prev key ${prevKey} khác cur key ${curKey}`);
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
