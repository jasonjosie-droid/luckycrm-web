// Timeframe v2 · Phase D · compare (?cmp) end-to-end tests.
// Mirror logic của:
//   - deep-link-schema::coerceCompare
//   - fetch-data::buildCacheKey (segment cmp<0/1>, version c6)
//   - fetch-data::assemble (compareBlock echo cumulative + prev commission/ROI/pnl)
//   - previousRange (from timeframe.ts) đảm bảo compare.range đúng độ dài kỳ.
// Node runtime (không có bundler TS) → inline logic; sync khi source đổi.
//
// TZ Asia/Ho_Chi_Minh cố định (UTC+7, no DST). Anchor 2026-08-04 12:00 UTC =
// 2026-08-04 19:00 VN.
//
// ≥12 case theo PLAN Phase D:
//   [1-4]  coerceCompare: '1'/'0'/'abc'/null → true/false
//   [5-6]  cache key: cmp on ≠ off + có 'c6'
//   [7]    compare=false → payload không có `compare`
//   [8]    compare=true + MTD → range = tháng trước cùng độ dài
//   [9]    compare=true + custom 01/08→15/08 → prev = 17/07→31/07 (15 ngày)
//   [10]   delta30dPct / delta30dUsd GIỮ NGUYÊN ở cả 2 chế độ (R3)
//   [11]   source-level: TimeframeControl.tsx KHÔNG còn `disabled` trên input cmp
//   [12]   source-level: có `p.set('cmp'` active trở lại

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, e, msg) {
  if (JSON.stringify(a) === JSON.stringify(e)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`);
}
function truthy(c, m) { if (c) ok(m); else bad(m); }

// ─── Inline mirror ────────────────────────────────────────────────────
const VN = 7 * 3600 * 1000;
function vnFields(d) { const t = d.getTime() + VN; const u = new Date(t); return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() }; }
function vnDate(y, m, day) { return new Date(Date.UTC(y, m, day) - VN); }
function startOfDayVN(d) { const { y, m, day } = vnFields(d); return vnDate(y, m, day); }
function endOfDayVN(d) { const { y, m, day } = vnFields(d); return new Date(vnDate(y, m, day).getTime() + 24 * 3600 * 1000 - 1); }
function startOfMonthVN(d) { const { y, m } = vnFields(d); return vnDate(y, m, 1); }
function ymdOf(d) { const { y, m, day } = vnFields(d); return `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`; }

// coerceCompare — CHỈ '1' → true; mọi thứ khác → false (D1 strict)
function coerceCompare(raw) { return raw === '1'; }

// buildCacheKey (mirror fetch-data D3)
function timeframeCacheKey(tf) { return typeof tf === 'string' ? `tf${tf}` : `tfC:${tf.from}_${tf.to}`; }
function buildCacheKey(ctx) {
  return [
    'dash-v1',
    'c6',
    `u${ctx.userId}`,
    `r${ctx.role}`,
    `mv${ctx.moneyVisible ? 1 : 0}`,
    `w${ctx.activeWs ?? 0}`,
    `vm${ctx.viewMode}`,
    timeframeCacheKey(ctx.timeframe),
    `g${ctx.granularity}`,
    `cmp${ctx.compare ? 1 : 0}`,
    `tp${ctx.tpMode}`,
  ];
}

// previousRange (mirror timeframe.ts) — kỳ trước cùng span, kết thúc trước 1ms
function previousRange(range) {
  const from = range.fromDate.getTime();
  const to = range.toDate.getTime();
  const span = to - from;
  const prevTo = new Date(from - 1);
  const prevFrom = new Date(from - 1 - span);
  return { from: prevFrom.toISOString(), to: prevTo.toISOString(), fromDate: prevFrom, toDate: prevTo, preset: range.preset };
}

// resolveTimeframe (mirror)
function resolveTimeframe(tf, now) {
  if (typeof tf === 'object' && tf.kind === 'custom') {
    const [fy, fm, fd] = tf.from.split('-').map(Number);
    const [ty, tm, td] = tf.to.split('-').map(Number);
    const from = vnDate(fy, fm - 1, fd);
    const to = new Date(vnDate(ty, tm - 1, td).getTime() + 24 * 3600 * 1000 - 1);
    return { from: from.toISOString(), to: to.toISOString(), fromDate: from, toDate: to, preset: 'custom' };
  }
  if (tf === 'MTD') {
    const from = startOfMonthVN(now);
    return { from: from.toISOString(), to: now.toISOString(), fromDate: from, toDate: now, preset: tf };
  }
  const st = startOfDayVN(now);
  return { from: st.toISOString(), to: endOfDayVN(now).toISOString(), fromDate: st, toDate: endOfDayVN(now), preset: tf };
}

// Mô phỏng assemble compareBlock (D4) — cumulative echo, time-scoped từ prev.
function buildPayload(ctx, mockCommissionUsd, mockCommissionPrevUsd) {
  const range = resolveTimeframe(ctx.timeframe, ctx.now);
  const prev = previousRange(range);
  const money = {
    netCostWorkspaceUsd: 1000, totalPayUsd: 800, taxFeeUsd: 20, netCostUsd: 1020,
    unpaidUsd: 220, unpaidRatioPct: 21.6, unpaidEstimatedRows: 0,
    commissionEarnedUsd: mockCommissionUsd, commissionReceivedUsd: mockCommissionUsd,
    roiAccrual: 0.5, roiCash: 0.5, pnlAccrual: mockCommissionUsd - 800, pnlCash: mockCommissionUsd - 800,
  };
  // delta30dPct/Usd luôn compute từ prev — không phụ thuộc compare flag
  const delta30dUsd = (mockCommissionUsd - 800) - (mockCommissionPrevUsd - 800);
  const delta30dPct = mockCommissionPrevUsd > 0 ? ((mockCommissionUsd - mockCommissionPrevUsd) / mockCommissionPrevUsd) * 100 : 0;
  const payload = {
    timeframe: typeof ctx.timeframe === 'string' ? ctx.timeframe : timeframeCacheKey(ctx.timeframe),
    granularity: ctx.granularity,
    money,
    hero: {
      w5: { netProfitUsd: mockCommissionUsd - 800, marginPct: 20, delta30dUsd, breakdown: {} },
      w6: { commissionUsd: mockCommissionUsd, roi1Avg: 0.5, delta30dPct, byGateway: {} },
    },
  };
  if (ctx.compare) {
    // FIX-D · CompareMoneyBlock: 7 field cumulative NULL tường minh
    // (nguồn snapshot luỹ kế, không có bin theo kỳ). 6 field time-scoped compute.
    payload.compare = {
      range: prev,
      money: {
        netCostWorkspaceUsd: null,
        totalPayUsd: null,
        taxFeeUsd: null,
        netCostUsd: null,
        unpaidUsd: null,
        unpaidRatioPct: null,
        unpaidEstimatedRows: null,
        commissionEarnedUsd: mockCommissionPrevUsd,
        commissionReceivedUsd: mockCommissionPrevUsd,
        roiAccrual: 0.4, roiCash: 0.4,
        pnlAccrual: mockCommissionPrevUsd - 800, pnlCash: mockCommissionPrevUsd - 800,
      },
    };
  }
  return payload;
}

// Fixed anchor · 2026-08-04 12:00 UTC = 2026-08-04 19:00 VN
const anchor = new Date('2026-08-04T12:00:00Z');
const baseCtx = { userId: 1, role: 'LEADER', moneyVisible: true, activeWs: 5, viewMode: 'own', granularity: 'DAY', tpMode: 'AGGREGATE_DOMAIN', now: anchor };

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [1-4] coerceCompare · CHỈ "1" → true');
eq(coerceCompare('1'),   true,  '"1" → true');
eq(coerceCompare('0'),   false, '"0" → false');
eq(coerceCompare('abc'), false, '"abc" → false');
eq(coerceCompare(null),  false, 'null → false');
eq(coerceCompare('true'), false, '"true" (strict) → false');

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [5] cache key · cmp on ≠ cmp off (chuỗi khác nhau)');
{
  const on  = buildCacheKey({ ...baseCtx, timeframe: 'MTD', compare: true  }).join('|');
  const off = buildCacheKey({ ...baseCtx, timeframe: 'MTD', compare: false }).join('|');
  truthy(on !== off, `khác nhau: ON="${on}" · OFF="${off}"`);
  truthy(on.includes('cmp1'),  'ON có segment cmp1');
  truthy(off.includes('cmp0'), 'OFF có segment cmp0');
}

// [6] cache key có 'c6' (bumped từ c5)
console.log('\n▶ [6] cache key · version bump c5 → c6');
{
  const key = buildCacheKey({ ...baseCtx, timeframe: 'MTD', compare: false }).join('|');
  truthy(key.includes('|c6|'), `key có "c6": ${key}`);
  truthy(!key.includes('|c5|'), 'key KHÔNG còn "c5" (đã bump)');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [7] compare=false → payload KHÔNG có key `compare`');
{
  const p = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: false }, 900, 700);
  truthy(!('compare' in p), 'payload không chứa key `compare`');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [8] compare=true + MTD → compare.range đúng độ dài kỳ');
{
  const p = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: true }, 900, 700);
  truthy(p.compare, 'payload có `compare`');
  // MTD của anchor 04/08: range = [01/08 00:00, 04/08 19:00 UTC]
  // prev = cùng span, kết thúc trước 01/08 00:00 VN
  const range = { fromDate: new Date(p.compare.range.from), toDate: new Date(p.compare.range.to) };
  const curFrom = startOfMonthVN(anchor); // 2026-08-01 VN
  eq(range.toDate.getTime(), curFrom.getTime() - 1, 'compare.range.to = cur.from − 1ms');
  const span = new Date(p.compare.range.to).getTime() - new Date(p.compare.range.from).getTime();
  const curSpan = anchor.getTime() - curFrom.getTime();
  eq(span, curSpan, 'compare.range span = MTD span');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [9] compare=true + custom 01/08→15/08 → prev = 17/07→31/07');
{
  const tf = { kind: 'custom', from: '2026-08-01', to: '2026-08-15' };
  const p = buildPayload({ ...baseCtx, timeframe: tf, compare: true }, 900, 700);
  truthy(p.compare, 'payload có `compare`');
  const prevFrom = ymdOf(new Date(p.compare.range.from));
  const prevTo = ymdOf(new Date(p.compare.range.to));
  // Custom 01/08 00:00 → 15/08 23:59:59 = 15 ngày inclusive (~ 15 * 86_400_000 - 1 ms)
  // prev = kết thúc 01/08 00:00 - 1ms = 31/07 23:59:59, span cùng ⇒ from = 31/07 - 15d + 1d ≈ 17/07 00:00
  eq(prevTo, '2026-07-31', 'compare.range.to = 31/07 (1ms trước 01/08 00:00 VN)');
  eq(prevFrom, '2026-07-17', 'compare.range.from = 17/07 (span 15 ngày)');
  const spanDays = Math.round((new Date(p.compare.range.to).getTime() - new Date(p.compare.range.from).getTime()) / 86_400_000);
  truthy(spanDays === 14 || spanDays === 15, `span ≈ 15 ngày (round ${spanDays})`);
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [10] R3 chống hồi quy · delta30dPct/Usd GIỮ NGUYÊN 2 chế độ');
{
  const off = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: false }, 1000, 800);
  const on  = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: true  }, 1000, 800);
  eq(on.hero.w5.delta30dUsd, off.hero.w5.delta30dUsd, 'delta30dUsd giữ nguyên');
  eq(on.hero.w6.delta30dPct, off.hero.w6.delta30dPct, 'delta30dPct giữ nguyên');
  // Sanity: có compare thêm không đổi các số cũ
  eq(on.hero.w5.netProfitUsd, off.hero.w5.netProfitUsd, 'w5.netProfitUsd giữ nguyên');
  eq(on.hero.w6.commissionUsd, off.hero.w6.commissionUsd, 'w6.commissionUsd giữ nguyên');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [11-12] source-level guard · TimeframeControl.tsx');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/TimeframeControl.tsx'),
    'utf8',
  );
  // [11] input cmp KHÔNG còn `disabled` / `aria-disabled` (đã gỡ FIX-B)
  const cmpInput = src.match(/<input\s[\s\S]*?checked=\{cmpOn\}[\s\S]*?\/>/);
  truthy(cmpInput, 'tìm được <input checked={cmpOn} ... />');
  if (cmpInput) {
    truthy(!/\sdisabled\b/.test(cmpInput[0]), 'input cmp KHÔNG còn disabled');
    truthy(!/aria-disabled="true"/.test(cmpInput[0]), 'input cmp KHÔNG còn aria-disabled');
  }
  // [12] có p.set('cmp' active trở lại (không phải trong comment)
  const activeLines = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const activeCmpWrite = activeLines.some((l) => /p\.set\(['"]cmp['"]/.test(l));
  truthy(activeCmpWrite, "có dòng active ghi p.set('cmp' ...)");

  // Guard: KHÔNG còn title="Sắp có" (đã gỡ nhãn "(sắp có)")
  truthy(!/title="Sắp có[^"]*"/.test(src), 'KHÔNG còn title="Sắp có..."');
  truthy(!/\(sắp có\)/.test(src), 'KHÔNG còn nhãn phụ "(sắp có)"');
}

// ═══════════════════════════════════════════════════════════════════════
// FIX-D (2026-08-07) — thêm case cho 2 vá:
//   [13] compare.money cumulative fields = null tường minh (không echo Δ=0 giả)
//   [14] compare.money time-scoped fields VẪN là số (không bị null nhầm)
//   [15] regression: money hiện tại KHÔNG bị đụng — 7 field cumulative vẫn số
//   [16-17] source-level: TimeframePillShared truyền showCompare={false}
//   [18] source-level: TimeframeControl có nhánh không-render khi showCompare===false
console.log('\n▶ [13] FIX-D · compare.money · 7 field CUMULATIVE = null (không echo)');
{
  const p = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: true }, 900, 700);
  eq(p.compare.money.netCostWorkspaceUsd,          null, 'netCostWorkspaceUsd = null');
  eq(p.compare.money.totalPayUsd,          null, 'totalPayUsd = null');
  eq(p.compare.money.taxFeeUsd,            null, 'taxFeeUsd = null');
  eq(p.compare.money.netCostUsd,           null, 'netCostUsd = null');
  eq(p.compare.money.unpaidUsd,            null, 'unpaidUsd = null');
  eq(p.compare.money.unpaidRatioPct,       null, 'unpaidRatioPct = null');
  eq(p.compare.money.unpaidEstimatedRows,  null, 'unpaidEstimatedRows = null');
}

console.log('\n▶ [14] FIX-D · compare.money · 6 field TIME-SCOPED vẫn số');
{
  const p = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: true }, 900, 700);
  truthy(typeof p.compare.money.commissionEarnedUsd === 'number',
    `commissionEarnedUsd = ${p.compare.money.commissionEarnedUsd} (số, không null nhầm)`);
  truthy(typeof p.compare.money.commissionReceivedUsd === 'number', 'commissionReceivedUsd = số');
  truthy(typeof p.compare.money.roiAccrual === 'number', 'roiAccrual = số');
  truthy(typeof p.compare.money.roiCash === 'number', 'roiCash = số');
  truthy(typeof p.compare.money.pnlAccrual === 'number', 'pnlAccrual = số');
  truthy(typeof p.compare.money.pnlCash === 'number', 'pnlCash = số');
}

console.log('\n▶ [15] FIX-D regression · money (kỳ hiện tại) KHÔNG bị đụng');
{
  const p = buildPayload({ ...baseCtx, timeframe: 'MTD', compare: true }, 900, 700);
  truthy(typeof p.money.netCostWorkspaceUsd === 'number',    `money.netCostWorkspaceUsd = ${p.money.netCostWorkspaceUsd} (số)`);
  truthy(typeof p.money.totalPayUsd === 'number',    'money.totalPayUsd = số');
  truthy(typeof p.money.taxFeeUsd === 'number',      'money.taxFeeUsd = số');
  truthy(typeof p.money.netCostUsd === 'number',     'money.netCostUsd = số');
  truthy(typeof p.money.unpaidUsd === 'number',      'money.unpaidUsd = số');
  truthy(typeof p.money.unpaidRatioPct === 'number', 'money.unpaidRatioPct = số');
  truthy(typeof p.money.unpaidEstimatedRows === 'number', 'money.unpaidEstimatedRows = số');
}

console.log('\n▶ [16-18] source-level · showCompare gate');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const shared = fs.readFileSync(
    path.join(process.cwd(), 'src/app/(dash)/analytics-hub/_components/TimeframePillShared.tsx'),
    'utf8',
  );
  const control = fs.readFileSync(
    path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/TimeframeControl.tsx'),
    'utf8',
  );

  // [16] TimeframePillShared truyền showCompare={false}
  truthy(/showCompare=\{false\}/.test(shared),
    'TimeframePillShared truyền showCompare={false}');

  // [17] TimeframeControl chấp nhận prop showCompare
  truthy(/showCompare\?:\s*boolean/.test(control),
    'TimeframeControl khai prop showCompare?: boolean');

  // [18] Có nhánh conditional render `{showCompare ? (` hoặc tương đương
  truthy(/showCompare\s*\?\s*\(/.test(control),
    'TimeframeControl có nhánh {showCompare ? (...) : null}');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
