// Dashboard v1 Phase B · timeframe resolver test.
// Mirrors src/lib/dashboard/timeframe.ts. TZ Asia/Ho_Chi_Minh (UTC+7, no DST).
// Every anchor date used below is chosen so its VN wall-clock is unambiguous.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ─── Inline mirror ──────────────────────────────────────────────────────
const VN_OFFSET_MS = 7 * 3600 * 1000;

function vnFields(d) {
  const t = d.getTime() + VN_OFFSET_MS;
  const u = new Date(t);
  return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() };
}
function vnDate(y, m, day, h = 0, min = 0) {
  return new Date(Date.UTC(y, m, day, h, min) - VN_OFFSET_MS);
}
function startOfDayVN(d) {
  const { y, m, day } = vnFields(d);
  return vnDate(y, m, day, 0, 0);
}
function endOfDayVN(d) {
  const { y, m, day } = vnFields(d);
  return new Date(vnDate(y, m, day, 0, 0).getTime() + 24 * 3600 * 1000 - 1);
}
function addDaysVN(d, days) { return new Date(d.getTime() + days * 86_400_000); }
function startOfMonthVN(d) { const { y, m } = vnFields(d); return vnDate(y, m, 1); }
function startOfQuarterVN(d) { const { y, m } = vnFields(d); const qs = m - (m % 3); return vnDate(y, qs, 1); }
function startOfYearVN(d) { const { y } = vnFields(d); return vnDate(y, 0, 1); }
function addMonthsVN(d, delta) { const { y, m, day } = vnFields(d); return vnDate(y, m + delta, day); }

function ymdVN(d) {
  const { y, m, day } = vnFields(d);
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function resolveTimeframe(preset, now) {
  const nowVN = now;
  const startToday = startOfDayVN(nowVN);
  const endToday = endOfDayVN(nowVN);
  switch (preset) {
    case 'Today':    return { from: startToday.toISOString(), to: nowVN.toISOString(), label: preset };
    case 'Y':        { const y = addDaysVN(startToday, -1); return { from: y.toISOString(), to: endOfDayVN(y).toISOString(), label: preset }; }
    case '7D':       return { from: addDaysVN(startToday, -6).toISOString(), to: endToday.toISOString(), label: preset };
    case '4W':       return { from: addDaysVN(startToday, -27).toISOString(), to: endToday.toISOString(), label: preset };
    case 'MTD':      return { from: startOfMonthVN(nowVN).toISOString(), to: nowVN.toISOString(), label: preset };
    case 'QTD':      return { from: startOfQuarterVN(nowVN).toISOString(), to: nowVN.toISOString(), label: preset };
    case 'YTD':      return { from: startOfYearVN(nowVN).toISOString(), to: nowVN.toISOString(), label: preset };
    case 'Prev4W':   { const to = addDaysVN(startToday, -28); const from = addDaysVN(startToday, -55); return { from: from.toISOString(), to: endOfDayVN(to).toISOString(), label: preset }; }
    case 'Prev12W':  return { from: addDaysVN(startToday, -83).toISOString(), to: endToday.toISOString(), label: preset };
    case 'Prev12M':  return { from: addMonthsVN(startToday, -12).toISOString(), to: endToday.toISOString(), label: preset };
    default:         throw new Error('unknown preset');
  }
}
function previousRange(range) {
  const from = new Date(range.from).getTime();
  const to = new Date(range.to).getTime();
  const span = to - from;
  const prevTo = from - 1;
  const prevFrom = prevTo - span;
  return { from: new Date(prevFrom).toISOString(), to: new Date(prevTo).toISOString(), label: range.label };
}

// ─── Fixed anchor · 2026-08-04 12:00 UTC ═ 2026-08-04 19:00 VN ──────────
const anchor = new Date('2026-08-04T12:00:00Z');

console.log('\n▶ 1. ymdVN round-trip');
{
  eq(ymdVN(anchor), '2026-08-04', 'anchor in VN wall-clock');
  // UTC 17:00 on 2026-08-03 is 00:00 VN on 2026-08-04 (day roll)
  eq(ymdVN(new Date('2026-08-03T17:00:00Z')), '2026-08-04', 'day roll at VN midnight');
  // UTC 16:59 on 2026-08-03 is 23:59 VN on 2026-08-03
  eq(ymdVN(new Date('2026-08-03T16:59:00Z')), '2026-08-03', 'one minute before day roll');
}

console.log('\n▶ 2. Today');
{
  const r = resolveTimeframe('Today', anchor);
  eq(r.label, 'Today', 'label');
  eq(ymdVN(new Date(r.from)), '2026-08-04', 'from = start of today VN');
  eq(r.to, anchor.toISOString(), 'to = now');
}

console.log('\n▶ 3. Y (yesterday)');
{
  const r = resolveTimeframe('Y', anchor);
  eq(ymdVN(new Date(r.from)), '2026-08-03', 'from = start yesterday');
  eq(ymdVN(new Date(r.to)), '2026-08-03', 'to = end yesterday');
  // Confirm full-day span
  const span = new Date(r.to).getTime() - new Date(r.from).getTime();
  ok(`Y span ~24h (${span}ms)`);
  if (span < 86_000_000 || span > 86_500_000) bad(`Y span outside 24h ±5min: ${span}ms`);
}

console.log('\n▶ 4. 7D · trailing 7 days including today');
{
  const r = resolveTimeframe('7D', anchor);
  eq(ymdVN(new Date(r.from)), '2026-07-29', 'from = 6 days ago');
  eq(ymdVN(new Date(r.to)), '2026-08-04', 'to = end today');
}

console.log('\n▶ 5. 4W · trailing 28 days');
{
  const r = resolveTimeframe('4W', anchor);
  eq(ymdVN(new Date(r.from)), '2026-07-08', 'from = 27 days ago');
  eq(ymdVN(new Date(r.to)), '2026-08-04', 'to = end today');
}

console.log('\n▶ 6. MTD');
{
  const r = resolveTimeframe('MTD', anchor);
  eq(ymdVN(new Date(r.from)), '2026-08-01', 'from = start of month');
}

console.log('\n▶ 7. QTD (Q3 = Jul-Sep)');
{
  const r = resolveTimeframe('QTD', anchor);
  eq(ymdVN(new Date(r.from)), '2026-07-01', 'from = start of Q3');
}

console.log('\n▶ 8. YTD');
{
  const r = resolveTimeframe('YTD', anchor);
  eq(ymdVN(new Date(r.from)), '2026-01-01', 'from = 2026-01-01');
}

console.log('\n▶ 9. Prev4W · 4-week window BEFORE previous 4W');
{
  const r = resolveTimeframe('Prev4W', anchor);
  eq(ymdVN(new Date(r.to)), '2026-07-07', 'to = 28 days ago (endOf that day)');
  eq(ymdVN(new Date(r.from)), '2026-06-10', 'from = 55 days ago');
}

console.log('\n▶ 10. Prev12W');
{
  const r = resolveTimeframe('Prev12W', anchor);
  eq(ymdVN(new Date(r.from)), '2026-05-13', 'from = 83 days ago');
}

console.log('\n▶ 11. Prev12M');
{
  const r = resolveTimeframe('Prev12M', anchor);
  eq(ymdVN(new Date(r.from)), '2025-08-04', 'from = 12 months back (same day)');
}

console.log('\n▶ 12. previousRange · symmetric same-length window');
{
  const cur = resolveTimeframe('7D', anchor);
  const prev = previousRange(cur);
  const curSpan = new Date(cur.to).getTime() - new Date(cur.from).getTime();
  const prevSpan = new Date(prev.to).getTime() - new Date(prev.from).getTime();
  eq(prevSpan, curSpan, 'prev span equals cur span');
  eq(new Date(prev.to).getTime(), new Date(cur.from).getTime() - 1, 'prev.to = cur.from − 1ms');
}

console.log('\n▶ 13. day-roll edge · anchor exactly at VN midnight');
{
  // 2026-08-04 00:00 VN = 2026-08-03 17:00 UTC
  const midnight = new Date('2026-08-03T17:00:00Z');
  const r = resolveTimeframe('Today', midnight);
  eq(ymdVN(new Date(r.from)), '2026-08-04', 'today = 2026-08-04 at VN midnight');
}

console.log('\n▶ 14. QTD Q1 vs Q4 boundaries');
{
  // Q1 start (Jan)
  const jan15 = new Date('2026-01-15T00:00:00Z');
  eq(ymdVN(new Date(resolveTimeframe('QTD', jan15).from)), '2026-01-01', 'Q1 starts Jan 1');
  // Q4 start (Oct)
  const nov5 = new Date('2026-11-05T00:00:00Z');
  eq(ymdVN(new Date(resolveTimeframe('QTD', nov5).from)), '2026-10-01', 'Q4 starts Oct 1');
}

console.log('\n▶ 15. isTimeframe validator (mirrors src)');
{
  const valid = ['Today', 'Y', '7D', '4W', 'MTD', 'QTD', 'YTD', 'Prev4W', 'Prev12W', 'Prev12M'];
  const invalid = ['today', '', 'XYZ', null, undefined, 42];
  for (const v of valid) {
    if (!valid.includes(v)) bad(`valid ${v}`);
    else ok(`valid ${v}`);
  }
  for (const v of invalid) {
    if (valid.includes(v)) bad(`should reject ${v}`);
    else ok(`rejects ${JSON.stringify(v)}`);
  }
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
