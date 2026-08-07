// Timeframe v2 · Phase B B0.3 · payload contract test.
// Kiểm tra:
//   [1] custom range đi qua parseTimeframeParam → resolveTimeframe trả
//       range chuẩn hoá đúng from/to (không mất, không bị fallback 30D).
//   [2] payload.timeframe vẫn là CHUỖI (không phải object) — PLAN §6 R3
//       hợp đồng công khai chỉ THÊM, cấm đổi kiểu field cũ.
//   [3] granularity của custom lệch biên tháng = DAY.
//   [4] payload.timeframeCustom = { from, to } chỉ có mặt khi custom.
//
// Mirror logic tuần tự hoá của fetch-data.ts::assemble (B0.2):
//   preset → "MTD"/"30D"/... (giữ nguyên hình dạng cũ)
//   custom → timeframeCacheKey → "tfC:from_to"

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, e, msg) {
  if (JSON.stringify(a) === JSON.stringify(e)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`);
}
function truthy(c, m) { if (c) ok(m); else bad(m); }

// ─── Inline mirror (đồng bộ src) ──────────────────────────────────────
const VN = 7 * 3600 * 1000;
function vnFields(d) { const t = d.getTime() + VN; const u = new Date(t); return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() }; }
function vnDate(y, m, day, h=0, mn=0) { return new Date(Date.UTC(y, m, day, h, mn) - VN); }
function startOfDayVN(d) { const { y, m, day } = vnFields(d); return vnDate(y, m, day); }
function daysInMonthVN(y, m) { return vnFields(new Date(vnDate(y, m + 1, 1).getTime() - 1)).day; }
function ymdOf(d) { const { y, m, day } = vnFields(d); return `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`; }

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
function parseYmd(raw) {
  if (typeof raw !== 'string' || !YMD_RE.test(raw)) return null;
  const y = Number(raw.slice(0,4));
  const m = Number(raw.slice(5,7));
  const day = Number(raw.slice(8,10));
  if (m < 1 || m > 12 || day < 1 || day > 31) return null;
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
  const MAX = 365 * 86_400_000;
  if (toT - fromT > MAX) fromT = toT - MAX;
  return { ok: true, from: ymdOf(new Date(fromT)), to: ymdOf(new Date(toT)) };
}

function parseTimeframeParam(sp, now) {
  const rawTf = sp.get('tf');
  const rawFrom = sp.get('from');
  const rawTo   = sp.get('to');
  const V2 = ['Today','Y','7D','30D','MTD','PrevMonth','YTD','Q1','Q2','Q3','Q4'];
  if (rawTf && V2.includes(rawTf)) return { timeframe: rawTf };
  const wantsCustom = rawTf === 'custom' || (!rawTf && (rawFrom || rawTo));
  if (wantsCustom) {
    const norm = normalizeCustomRange({ from: rawFrom, to: rawTo }, now);
    if (norm.ok) return { timeframe: { kind: 'custom', from: norm.from, to: norm.to } };
    return { timeframe: '30D' };
  }
  return { timeframe: '30D' };
}

function resolveTimeframe(tf, now) {
  if (typeof tf === 'object' && tf.kind === 'custom') {
    const norm = normalizeCustomRange({ from: tf.from, to: tf.to }, now);
    if (!norm.ok) return resolveTimeframe('30D', now);
    const f = parseYmd(norm.from);
    const t = parseYmd(norm.to);
    const from = vnDate(f.y, f.m, f.day);
    const to = new Date(vnDate(t.y, t.m, t.day).getTime() + 24 * 3600 * 1000 - 1);
    return { from: from.toISOString(), to: to.toISOString(), preset: 'custom' };
  }
  const st = startOfDayVN(now);
  if (tf === '30D') {
    const from = new Date(st.getTime() - 29 * 86_400_000);
    const to = new Date(st.getTime() + 24 * 3600 * 1000 - 1);
    return { from: from.toISOString(), to: to.toISOString(), preset: tf };
  }
  if (tf === 'MTD') {
    const { y, m } = vnFields(now);
    return { from: vnDate(y, m, 1).toISOString(), to: now.toISOString(), preset: tf };
  }
  return { from: now.toISOString(), to: now.toISOString(), preset: tf };
}

function timeframeCacheKey(tf) {
  return typeof tf === 'string' ? `tf${tf}` : `tfC:${tf.from}_${tf.to}`;
}

const DAY = ['Today','Y','7D','30D'];
const PER = ['MTD','PrevMonth','YTD','Q1','Q2','Q3','Q4'];
function granularityOf(tf, now) {
  if (typeof tf === 'string') {
    if (DAY.includes(tf)) return 'DAY';
    if (PER.includes(tf)) return 'PERIOD';
    return 'DAY';
  }
  const r = resolveTimeframe(tf, now);
  if (r.preset !== 'custom') return granularityOf(r.preset, now);
  const f = parseYmd(tf.from);
  const t = parseYmd(tf.to);
  const today = vnFields(now);
  const last = daysInMonthVN(t.y, t.m);
  const isEnd = t.day === last;
  const isToday = t.y === today.y && t.m === today.m && t.day === today.day;
  return (f.day === 1 && (isEnd || isToday)) ? 'PERIOD' : 'DAY';
}

// Mô phỏng assemble() B0.2:
function buildPayloadShape(tf, now) {
  const tfSerialized = typeof tf === 'string' ? tf : timeframeCacheKey(tf);
  const timeframeCustom = typeof tf === 'object' && tf.kind === 'custom'
    ? { from: tf.from, to: tf.to } : undefined;
  const range = resolveTimeframe(tf, now);
  const gran = granularityOf(tf, now);
  return { timeframe: tfSerialized, timeframeCustom, timeframeRange: range, granularity: gran };
}

const sp = (obj) => ({ get: (k) => (k in obj ? String(obj[k]) : null) });

// ─── Anchor 2026-08-04 12:00 UTC = 2026-08-04 19:00 VN ─────────────────
const anchor = new Date('2026-08-04T12:00:00Z');

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [1] custom range đi tới tầng dữ liệu (URL → parse → resolve)');
{
  // URL: ?from=2026-07-15&to=2026-07-20
  const parsed = parseTimeframeParam(sp({ from: '2026-07-15', to: '2026-07-20' }), anchor);
  truthy(typeof parsed.timeframe === 'object' && parsed.timeframe.kind === 'custom',
    'parseTimeframeParam giữ custom object');
  eq(parsed.timeframe.from, '2026-07-15', 'custom from giữ nguyên');
  eq(parsed.timeframe.to,   '2026-07-20', 'custom to giữ nguyên');
  // resolveTimeframe(custom) → range đúng from/to đã chuẩn hoá
  const range = resolveTimeframe(parsed.timeframe, anchor);
  eq(ymdOf(new Date(range.from)), '2026-07-15', 'range.from = 2026-07-15');
  eq(ymdOf(new Date(range.to)),   '2026-07-20', 'range.to = 2026-07-20');
  truthy(range.preset === 'custom', 'range.preset = "custom"');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [2] payload.timeframe LÀ CHUỖI (R3 chỉ THÊM, không đổi kiểu)');
{
  // Preset → giữ hình dạng cũ
  const preset = buildPayloadShape('MTD', anchor);
  truthy(typeof preset.timeframe === 'string', 'preset: timeframe là string');
  eq(preset.timeframe, 'MTD', 'preset "MTD" giữ nguyên hình dạng');
  eq(preset.timeframeCustom, undefined, 'preset: timeframeCustom vắng');

  // Custom → serialized tfC:from_to (chuỗi mới)
  const custom = buildPayloadShape({ kind: 'custom', from: '2026-08-01', to: '2026-08-15' }, anchor);
  truthy(typeof custom.timeframe === 'string', 'custom: timeframe VẪN là string');
  eq(custom.timeframe, 'tfC:2026-08-01_2026-08-15', 'custom serialized "tfC:from_to"');
  eq(custom.timeframeCustom, { from: '2026-08-01', to: '2026-08-15' },
     'custom: timeframeCustom = {from,to}');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [3] custom lệch biên tháng → granularity = DAY');
{
  const p = buildPayloadShape({ kind: 'custom', from: '2026-08-01', to: '2026-08-15' }, anchor);
  eq(p.granularity, 'DAY', '01/08 → 15/08 (không phải cuối tháng, không phải today) → DAY');

  const p2 = buildPayloadShape({ kind: 'custom', from: '2026-07-01', to: '2026-07-31' }, anchor);
  eq(p2.granularity, 'PERIOD', '01/07 → 31/07 (biên tháng đủ) → PERIOD');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [4] payload TRƯỚC/SAU cho 1 preset và 1 custom (dán vào báo cáo)');
{
  const before_preset = { timeframe: 'MTD', timeframeRange: '{...ISO...}' };
  const after_preset  = buildPayloadShape('MTD', anchor);
  console.log('    BEFORE preset MTD:', JSON.stringify(before_preset));
  console.log('    AFTER  preset MTD:', JSON.stringify({
    timeframe: after_preset.timeframe,
    timeframeCustom: after_preset.timeframeCustom,
    granularity: after_preset.granularity,
  }));

  const before_custom = { note: 'preset union không có custom → URL ?from&to trước Phase B bị fallback' };
  const after_custom  = buildPayloadShape({ kind: 'custom', from: '2026-08-01', to: '2026-08-15' }, anchor);
  console.log('    BEFORE custom     :', JSON.stringify(before_custom));
  console.log('    AFTER  custom     :', JSON.stringify({
    timeframe: after_custom.timeframe,
    timeframeCustom: after_custom.timeframeCustom,
    granularity: after_custom.granularity,
  }));

  // Assert cả 2 field cũ + mới cùng có mặt khi custom
  truthy('timeframe' in after_custom, 'timeframe field vẫn tồn tại (cũ)');
  truthy('timeframeCustom' in after_custom, 'timeframeCustom field mới thêm');
  truthy('granularity' in after_custom, 'granularity field (Phase A)');
}

// ═══════════════════════════════════════════════════════════════════════
// FIX-B (2026-08-07 · Phase B-b) — ô "☑ So với kỳ trước" vô hiệu hoá
// đến khi Phase C nối delta. Test source-level bảo đảm:
//   (a) input cmp có `disabled` — user không click được.
//   (b) không còn `p.set('cmp'` — không sinh bookmark mồ côi `?cmp=1`.
//   (c) regression: các preset/custom vẫn ghi URL đúng — không vạ lây.
console.log('\n▶ [5] FIX-B · source-level guard TimeframeControl.tsx');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/TimeframeControl.tsx'),
    'utf8',
  );

  // (a) input cmp có disabled — bắt block <input ...checked={cmpOn}.../>
  //     bằng regex dotAll bao trọn tự-đóng `/>` (không có `>` giữa).
  const cmpInputMatch = src.match(/<input\s[\s\S]*?checked=\{cmpOn\}[\s\S]*?\/>/);
  truthy(cmpInputMatch, 'tìm được <input checked={cmpOn} ... />');
  if (cmpInputMatch) {
    truthy(/\sdisabled\b/.test(cmpInputMatch[0]),
      'input cmp có thuộc tính disabled');
    truthy(/aria-disabled="true"/.test(cmpInputMatch[0]),
      'input cmp có aria-disabled="true"');
  }
  // (a2) label có title="Sắp có" + nhãn phụ "(sắp có)"
  truthy(/title="Sắp có[^"]*Phase C"/.test(src),
    'label có title="Sắp có — sẽ bật ở Phase C"');
  truthy(/\(sắp có\)/.test(src),
    'nhãn phụ "(sắp có)" hiện cạnh chữ');

  // (b) KHÔNG còn ghi ?cmp vào URL — 2 dòng `p.set('cmp'...)` phải rời khỏi
  //     code path đang chạy. Cho phép nằm trong comment (Phase C khôi phục
  //     dựa vào đó) — kiểm bằng "không có dòng active nào chứa p.set('cmp'".
  const activeLines = src.split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line));
  const activeCmpWrite = activeLines.some((l) => /p\.set\(['"]cmp['"]/.test(l));
  truthy(!activeCmpWrite, "KHÔNG có dòng active nào ghi p.set('cmp' ...)");

  // (c) regression: preset/custom/quarter vẫn ghi URL đúng.
  truthy(/p\.set\(['"]tf['"], preset\)/.test(src),
    'selectPreset vẫn ghi p.set("tf", preset)');
  truthy(/p\.set\(['"]from['"], from\)/.test(src),
    'applyCustom vẫn ghi p.set("from", from)');
  truthy(/p\.set\(['"]to['"], to\)/.test(src),
    'applyCustom vẫn ghi p.set("to", to)');
  truthy(/p\.set\(['"]tfy['"], String\(year\)\)/.test(src),
    'selectQuarter vẫn ghi p.set("tfy", year)');

  // (d) `cmpOn` vẫn ĐỌC từ URL (để URL cũ giữ trạng thái tick, Phase C bật
  //     lại không mất data).
  truthy(/const cmpOn = search\.get\(['"]cmp['"]\) === ['"]1['"]/.test(src),
    'cmpOn vẫn đọc từ URL search.get("cmp")');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
