// Dashboard v1 · Phase E · dọn Δ tests.
// Kiểm 3 sự thật đã đo (S1/S2/S3) + phương án A + ngoại lệ R3 ở E3.
// Mirror logic assemble Phase E:
//   sub.w2/w3.delta30dPct: 0 → null (E3)
//   hero.w5.prevNetProfitUsd = netProfitPrev khi ctx.compare && mv (cùng hệ legacy)
//   hero.w6.prevCommissionUsd = commissionPrevUsd khi ctx.compare && mv
//
// TZ Asia/Ho_Chi_Minh, anchor 2026-08-04 12:00 UTC.

let pass = 0, fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, e, msg) {
  if (JSON.stringify(a) === JSON.stringify(e)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`);
}
function truthy(c, m) { if (c) ok(m); else bad(m); }

// ─── Mirror assemble Phase E (chỉ phần Δ) ─────────────────────────────
function buildPayload(ctx) {
  const {
    mv,
    commissionUsd,           // all-status kỳ hiện tại
    commissionPrevUsd,       // all-status kỳ prev
    netProfit,               // roi.netProfitUsd
    gatewayFeePrev,
    totalPay,                // budget.totalPayUsd cumulative
    opCost,                  // opCostUsd kỳ hiện tại (bug legacy giữ)
    activeCid,
    totalAdsUsd,
    compare,                 // ctx.compare
  } = ctx;

  // fetch-data.ts:942
  const netProfitPrev = commissionPrevUsd - gatewayFeePrev - totalPay - opCost;
  // :944
  const netProfitDeltaUsd = netProfit - netProfitPrev;
  // :933
  const commissionDeltaPct = commissionPrevUsd > 0
    ? ((commissionUsd - commissionPrevUsd) / commissionPrevUsd) * 100
    : 0;

  // Phase E · prev fields cùng hệ với delta30d*, chỉ điền khi compare && mv
  const w6_prevCommissionUsd = compare && mv ? commissionPrevUsd : null;
  const w5_prevNetProfitUsd = compare && mv ? netProfitPrev : null;

  return {
    hero: {
      w6: {
        commissionUsd: mv ? commissionUsd : null,
        delta30dPct: mv ? commissionDeltaPct : null,
        prevCommissionUsd: w6_prevCommissionUsd,
      },
      w5: {
        netProfitUsd: mv ? netProfit : null,
        delta30dUsd: mv ? netProfitDeltaUsd : null,
        prevNetProfitUsd: w5_prevNetProfitUsd,
      },
    },
    sub: {
      // Phase E S3 · null tường minh, KHÔNG hard-code 0
      w2: { totalAdsUsd, delta30dPct: null, activeCid },
      w3: { totalPayUsd: totalPay, delta30dPct: null, source: 'MIXED' },
    },
  };
}

const baseCtx = {
  mv: true,
  commissionUsd: 1000,
  commissionPrevUsd: 700,
  netProfit: 200,
  gatewayFeePrev: 10,
  totalPay: 800,
  opCost: 20,
  activeCid: 5,
  totalAdsUsd: 5000,
  compare: false,
};

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [1] source-level · 0 chuỗi "vs 30d" và "Δ30d" trong src/app');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const cwd = process.cwd();
  const files = [];
  function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(tsx?|jsx?)$/.test(e.name)) files.push(full);
    }
  }
  walk(path.join(cwd, 'src/app'));
  let hits = 0;
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    if (/vs 30d|Δ30d/.test(src)) {
      hits++;
      console.log(`    hit: ${path.relative(cwd, f)}`);
    }
  }
  eq(hits, 0, 'grep "vs 30d|Δ30d" trong src/app RỖNG');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [2] source-level · types.ts VẪN có tên field delta30dPct/delta30dUsd');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/lib/dashboard/types.ts'), 'utf8');
  truthy(/delta30dPct/.test(src), 'types.ts còn chứa "delta30dPct"');
  truthy(/delta30dUsd/.test(src), 'types.ts còn chứa "delta30dUsd"');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [3] E3 · w2.delta30dPct = null (không còn hard-code 0)');
{
  const p = buildPayload(baseCtx);
  eq(p.sub.w2.delta30dPct, null, 'w2.delta30dPct = null');
}

console.log('\n▶ [4] E3 · w3.delta30dPct = null');
{
  const p = buildPayload(baseCtx);
  eq(p.sub.w3.delta30dPct, null, 'w3.delta30dPct = null');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [5] UI mirror · null ⇒ render "—", không dùng class good/bad');
{
  // Mirror logic SubTileW2/W3
  function deltaClass(d) {
    if (d == null) return 'text-dash-muted';
    return d >= 0 ? 'text-dash-good' : 'text-dash-bad';
  }
  function deltaText(d) {
    return d == null ? '—' : `${d >= 0 ? '+' : ''}${d.toFixed(2)}%`;
  }
  eq(deltaClass(null), 'text-dash-muted', 'null → text-dash-muted');
  eq(deltaText(null), '—', 'null → "—"');
  eq(deltaClass(5), 'text-dash-good', '+5 → good');
  eq(deltaClass(-3), 'text-dash-bad', '−3 → bad');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [6] compare=false ⇒ hero.w5.prevNetProfitUsd null/vắng');
{
  const p = buildPayload({ ...baseCtx, compare: false });
  eq(p.hero.w5.prevNetProfitUsd, null, 'w5.prevNetProfitUsd = null');
  eq(p.hero.w6.prevCommissionUsd, null, 'w6.prevCommissionUsd = null');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [7] compare=true ⇒ prevNetProfitUsd = netProfitPrev CÙNG HỆ');
{
  const p = buildPayload({ ...baseCtx, compare: true });
  // netProfitPrev = commissionPrevUsd - gatewayFeePrev - totalPay - opCost
  const expected = 700 - 10 - 800 - 20; // = -130
  eq(p.hero.w5.prevNetProfitUsd, expected,
    `prevNetProfitUsd = ${expected} (commissionPrevUsd − gatewayFeePrev − totalPay − opCost)`);
  // Verify Δ khớp: netProfit - prevNetProfitUsd = delta30dUsd
  eq(p.hero.w5.netProfitUsd - p.hero.w5.prevNetProfitUsd, p.hero.w5.delta30dUsd,
    'netProfit − prevNetProfitUsd = delta30dUsd (Δ hero khớp công thức)');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [8] compare=true ⇒ prevCommissionUsd = commissionPrevUsd (all-status)');
{
  const p = buildPayload({ ...baseCtx, compare: true });
  eq(p.hero.w6.prevCommissionUsd, 700, 'prevCommissionUsd = commissionPrevUsd all-status (700)');
  // Guard chống ghép hệ: KHÔNG bằng commissionEarnedPrevUsd (non-DECLINED)
  // Mock commissionEarnedPrev = 650 (giả sử có 50 DECLINED)
  const commissionEarnedPrev = 650;
  truthy(p.hero.w6.prevCommissionUsd !== commissionEarnedPrev,
    `prevCommissionUsd (${p.hero.w6.prevCommissionUsd}) ≠ commissionEarnedPrev (${commissionEarnedPrev}) — chống ghép hệ`);
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [9] MEMBER (mv=false) ⇒ prev fields = null cả khi compare=true');
{
  const p = buildPayload({ ...baseCtx, compare: true, mv: false });
  eq(p.hero.w5.prevNetProfitUsd, null, 'MEMBER: prevNetProfitUsd = null');
  eq(p.hero.w6.prevCommissionUsd, null, 'MEMBER: prevCommissionUsd = null');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [10] source-level · HeroBigW5 chỉ MỘT dòng Δ');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/HeroBigW5.tsx'), 'utf8');
  // Đếm chuỗi "vs kỳ trước" ngoài comment
  const activeLines = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const count = activeLines.filter((l) => /vs kỳ trước/.test(l)).length;
  eq(count, 1, 'HeroBigW5 có đúng 1 chỗ hiển thị "vs kỳ trước" (dòng Δ duy nhất)');
}

console.log('\n▶ [11] source-level · HeroBigW6 chỉ MỘT dòng Δ');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/HeroBigW6.tsx'), 'utf8');
  const activeLines = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const count = activeLines.filter((l) => /vs kỳ trước/.test(l)).length;
  eq(count, 1, 'HeroBigW6 có đúng 1 chỗ hiển thị "vs kỳ trước"');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [12] source-level · Hero W5/W6 nhận prop `prevAbs` (không còn `comparePrev`)');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const w5 = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/HeroBigW5.tsx'), 'utf8');
  const w6 = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/HeroBigW6.tsx'), 'utf8');
  truthy(/prevAbs\?:\s*number\s*\|\s*null/.test(w5), 'HeroBigW5 khai prop prevAbs?: number | null');
  truthy(/prevAbs\?:\s*number\s*\|\s*null/.test(w6), 'HeroBigW6 khai prop prevAbs?: number | null');
  truthy(!/comparePrev/.test(w5), 'HeroBigW5 KHÔNG còn tên prop cũ comparePrev');
  truthy(!/comparePrev/.test(w6), 'HeroBigW6 KHÔNG còn comparePrev');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [13] source-level · DashboardV1Client truyền hero.w5/w6.prev*Usd');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/DashboardV1Client.tsx'), 'utf8');
  truthy(/prevAbs=\{data\.hero\.w5\.prevNetProfitUsd\}/.test(src),
    'W5 nhận prevAbs từ data.hero.w5.prevNetProfitUsd');
  truthy(/prevAbs=\{data\.hero\.w6\.prevCommissionUsd\}/.test(src),
    'W6 nhận prevAbs từ data.hero.w6.prevCommissionUsd');
  // Guard chống hồi quy: KHÔNG truyền compare.money.* cho hero (khác hệ)
  truthy(!/prevAbs=\{data\.compare\?\.money\.(pnlAccrual|commissionEarnedUsd)/.test(src),
    'KHÔNG truyền compare.money.pnlAccrual/commissionEarnedUsd (Phase D lệch hệ)');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [14] regression · compare.money vẫn 7 null + 6 số (FIX-D không phá)');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const types = fs.readFileSync(path.join(process.cwd(), 'src/lib/dashboard/types.ts'), 'utf8');
  // CompareMoneyBlock vẫn có 7 field null + Omit
  truthy(/CompareMoneyBlock/.test(types), 'types.ts vẫn có type CompareMoneyBlock');
  truthy(/totalAdsUsd:\s*null/.test(types), 'CompareMoneyBlock có totalAdsUsd: null');
  truthy(/unpaidEstimatedRows:\s*null/.test(types), 'CompareMoneyBlock có unpaidEstimatedRows: null');

  const fetchData = fs.readFileSync(path.join(process.cwd(), 'src/lib/dashboard/fetch-data.ts'), 'utf8');
  truthy(/totalAdsUsd:\s*null,\s*\n\s*totalPayUsd:\s*null/.test(fetchData),
    'fetch-data compareBlock.money vẫn null hoá totalAdsUsd/totalPayUsd');
  truthy(/commissionEarnedUsd:\s*mv\s*\?\s*commissionEarnedPrevUsd/.test(fetchData),
    'fetch-data compareBlock.money vẫn compute commissionEarnedPrevUsd');
}

console.log('\n▶ [15] source-level · SubTileW2/W3 prop nới number | null');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const w2 = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/SubTileW2.tsx'), 'utf8');
  const w3 = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/SubTileW3.tsx'), 'utf8');
  truthy(/delta30dPct:\s*number\s*\|\s*null/.test(w2), 'SubTileW2 prop delta30dPct: number | null');
  truthy(/delta30dPct:\s*number\s*\|\s*null/.test(w3), 'SubTileW3 prop delta30dPct: number | null');
  // Guard: có nhánh `== null ? text-dash-muted`
  truthy(/text-dash-muted/.test(w2) && /delta30dPct == null/.test(w2),
    'SubTileW2 null → text-dash-muted');
  truthy(/text-dash-muted/.test(w3) && /delta30dPct == null/.test(w3),
    'SubTileW3 null → text-dash-muted');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [16] source-level · fetch-data.ts w2/w3 delta30dPct: null (không còn 0)');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/lib/dashboard/fetch-data.ts'), 'utf8');
  // Tìm block sub { w2/w3 } và assert delta30dPct: null (không phải 0)
  const activeLines = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const activeHardcode0 = activeLines.some((l) => /delta30dPct:\s*0\b/.test(l));
  truthy(!activeHardcode0, 'KHÔNG còn dòng active `delta30dPct: 0`');
  truthy(/w3:\s*\{\s*totalPayUsd:.*?delta30dPct:\s*null/s.test(src),
    'sub.w3 có delta30dPct: null');
  truthy(/w2:\s*\{\s*totalAdsUsd,\s*delta30dPct:\s*null/s.test(src),
    'sub.w2 có delta30dPct: null');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
