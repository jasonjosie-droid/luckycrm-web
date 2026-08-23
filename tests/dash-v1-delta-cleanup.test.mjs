// Dashboard v1 · Phase E · dọn Δ tests.
// Kiểm 3 sự thật đã đo (S1/S2/S3) + phương án A + ngoại lệ R3 ở E3.
//
// 🟥 CANH CANON §5 (luật ghép hệ) — không chỉ canh nhãn:
//   • hero.w5.prevNetProfitUsd LUÔN null (FIX-E · netProfitPrev trộn 3 hệ, chỉ
//     hợp lệ trong hiệu số; phơi tuyệt đối vi phạm §5).
//   • Δ đại số triệt tiêu: totalPay/opCost triệt tiêu giữa cur vs prev ⇒ đổi
//     totalPay/opCost mà không đổi commission → delta30dUsd PHẢI giữ nguyên.
//   • hero.w6.prevCommissionUsd hợp lệ (cùng hệ all-status, cùng phạm vi kỳ).
//
// Mirror logic assemble Phase E (sau FIX-E):
//   sub.w2/w3.delta30dPct: 0 → null (E3)
//   hero.w5.prevNetProfitUsd = null (FIX-E · LUÔN null, giữ field cho R3)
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
    opCost,                  // opCostUsd kỳ hiện tại
    opCostPrev,              // FIX-E-d · opCostPrevUsd (mặc định = opCost để test cũ không vỡ)
    activeCid,
    netCostWorkspaceUsd,     // HF-1 (D208) · v2 per-workspace grain · rename từ totalAdsUsd
    compare,                 // ctx.compare
  } = ctx;
  const opCostPrevResolved = opCostPrev !== undefined ? opCostPrev : opCost;

  // fetch-data.ts:942-945 SAU FIX-E-d · dùng opCostPrev thay opCost
  const netProfitPrev = commissionPrevUsd - gatewayFeePrev - totalPay - opCostPrevResolved;
  // :944
  const netProfitDeltaUsd = netProfit - netProfitPrev;
  // :933
  const commissionDeltaPct = commissionPrevUsd > 0
    ? ((commissionUsd - commissionPrevUsd) / commissionPrevUsd) * 100
    : 0;

  // Phase E · prev fields
  //   W6 CÙNG HỆ (commissionUsd/commissionPrevUsd all-status, cùng phạm vi kỳ)
  //     → điền khi compare && mv.
  //   W5 FIX-E (2026-08-07) · netProfitPrev trộn 3 hệ (commissionPrev/gwFeePrev
  //     theo kỳ + totalPayUsd LUỸ KẾ + opCostUsd kỳ hiện tại). Phơi tuyệt đối
  //     vi phạm CANON §5 ⇒ LUÔN null.
  const w6_prevCommissionUsd = compare && mv ? commissionPrevUsd : null;
  const w5_prevNetProfitUsd = null;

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
      w2: { netCostWorkspaceUsd, delta30dPct: null, activeCid },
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
  netCostWorkspaceUsd: 5000,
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
  // Mirror logic SubTileW2/W3 (FIX-R2 §5 rewrite dash-* → utility Tier 2)
  function deltaClass(d) {
    if (d == null) return 'text-secondary';
    return d >= 0 ? 'text-data-pos' : 'text-data-neg';
  }
  function deltaText(d) {
    return d == null ? '—' : `${d >= 0 ? '+' : ''}${d.toFixed(2)}%`;
  }
  eq(deltaClass(null), 'text-secondary', 'null → text-secondary');
  eq(deltaText(null), '—', 'null → "—"');
  eq(deltaClass(5), 'text-data-pos', '+5 → data-pos');
  eq(deltaClass(-3), 'text-data-neg', '−3 → data-neg');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [6] compare=false ⇒ hero.w5.prevNetProfitUsd null/vắng');
{
  const p = buildPayload({ ...baseCtx, compare: false });
  eq(p.hero.w5.prevNetProfitUsd, null, 'w5.prevNetProfitUsd = null');
  eq(p.hero.w6.prevCommissionUsd, null, 'w6.prevCommissionUsd = null');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [7] FIX-E · W5 prevNetProfitUsd LUÔN null (kể cả compare=true && mv=true)');
{
  const p = buildPayload({ ...baseCtx, compare: true });
  eq(p.hero.w5.prevNetProfitUsd, null,
    'prevNetProfitUsd = null cả khi compare=true (netProfitPrev vẫn trộn totalPay LUỸ KẾ, cấm phơi)');
  // Δ hero vẫn compute đúng (baseCtx opCostPrev vắng → default = opCost 20)
  const netProfitPrev = 700 - 10 - 800 - 20; // opCostPrev = opCost = 20 → −130
  const expectedDelta = 200 - netProfitPrev; // = 330
  eq(p.hero.w5.delta30dUsd, expectedDelta,
    'delta30dUsd compute đúng khi opCostPrev = opCostCur (baseCtx default)');
}

console.log('\n▶ [7b] FIX-E-d · CANON §5 · totalPay triệt tiêu; opCost KHÔNG (đã vào Δ)');
{
  // 🟥 CHÚ Ý: [7b] canh đại số trên MIRROR buildPayload — KHÔNG canh source
  //   thực fetch-data.ts. Pin nguồn code thật ở [7c] (netProfitPrev) và [7d]
  //   (compute-metrics netProfitUsd).
  //
  // Sau FIX-E-d, công thức mirror khớp source:
  //   netProfitPrev = commissionPrev − gwFeePrev − totalPay(cumul) − opCostPrev
  //   Δ = (commUsd − commPrev) − (gwFeeCur − gwFeePrev) − (opCostCur − opCostPrev)
  //     = Δcomm − ΔgwFee − ΔopCost
  //
  // Ca A (totalPay TRIỆT TIÊU) — 2 kịch bản khác totalPay nhưng cùng comm/
  // gwFee/opCostCur/opCostPrev ⇒ Δ BẰNG NHAU (chứng minh totalPay ra khỏi Δ).
  const gwFeeCur = 15;
  const A1 = buildPayload({
    ...baseCtx, compare: true,
    commissionUsd: 1000, commissionPrevUsd: 700, gatewayFeePrev: 10,
    totalPay: 800, opCost: 20, opCostPrev: 20,
    netProfit: 1000 - 800 - gwFeeCur - 20, // = 165
  });
  const A2 = buildPayload({
    ...baseCtx, compare: true,
    commissionUsd: 1000, commissionPrevUsd: 700, gatewayFeePrev: 10,
    totalPay: 12345, opCost: 20, opCostPrev: 20,        // ← khác totalPay, giữ opCost
    netProfit: 1000 - 12345 - gwFeeCur - 20, // = -11380
  });
  eq(A1.hero.w5.delta30dUsd, A2.hero.w5.delta30dUsd,
    `Ca A · totalPay triệt tiêu (800 vs 12345, cùng opCost) → Δ giữ nguyên = ${A1.hero.w5.delta30dUsd}`);
  // Sanity: Δ = (1000−15) − (700−10) − (20−20) = 985 − 690 − 0 = 295
  eq(A1.hero.w5.delta30dUsd, 295, 'Ca A · Δ = Δcomm − ΔgwFee − ΔopCost = 985 − 690 − 0 = 295');

  // Ca B (opCost KHÔNG triệt tiêu — chứng minh ΔopCost đã vào Δ) — 2 kịch bản
  // CÙNG comm/gwFee/totalPay nhưng KHÁC opCost/opCostPrev ⇒ Δ PHẢI KHÁC NHAU.
  const B1 = buildPayload({
    ...baseCtx, compare: true,
    commissionUsd: 1000, commissionPrevUsd: 700, gatewayFeePrev: 10,
    totalPay: 800, opCost: 20, opCostPrev: 20,           // ΔopCost = 0
    netProfit: 1000 - 800 - gwFeeCur - 20, // = 165
  });
  const B2 = buildPayload({
    ...baseCtx, compare: true,
    commissionUsd: 1000, commissionPrevUsd: 700, gatewayFeePrev: 10,
    totalPay: 800, opCost: 50, opCostPrev: 20,           // ΔopCost = 30
    netProfit: 1000 - 800 - gwFeeCur - 50, // = 135
  });
  // B1: netProfitPrev = 700−10−800−20 = −130; Δ = 165 − (−130) = 295
  // B2: netProfitPrev = 700−10−800−20 = −130; Δ = 135 − (−130) = 265
  truthy(B1.hero.w5.delta30dUsd !== B2.hero.w5.delta30dUsd,
    `Ca B · opCost KHÔNG triệt tiêu (opCostCur 20→50, opCostPrev cùng 20) → Δ khác nhau: ${B1.hero.w5.delta30dUsd} vs ${B2.hero.w5.delta30dUsd}`);
  eq(B2.hero.w5.delta30dUsd, B1.hero.w5.delta30dUsd - 30,
    'Ca B · Δ(B2) = Δ(B1) − ΔopCost = 295 − 30 = 265 (ΔopCost đã vào Δ đúng dấu)');
}

// ═══════════════════════════════════════════════════════════════════════
// FIX-E-d (2026-08-08) · pin nguồn code THẬT sau khi nối ΔopCost vào Δ.
// Đảo assertion so với FIX-E-b: netProfitPrev PHẢI dùng `opCostPrevUsd`
// (không phải `opCostUsd`). Reviewer FIX-E-b defer nhầm cả opCost lẫn
// totalPay — sửa lại: opCost đã có dữ liệu (Expense.date), totalPay còn
// defer vì cần bảng lịch sử tiền (cockpit).
console.log('\n▶ [7c] FIX-E-d · pin nguồn netProfitPrev — totalPay triệt tiêu, opCostPrev đã vào Δ');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/dashboard/fetch-data.ts'),
    'utf8',
  );
  // Bắt nguyên khối `const netProfitPrev = ... ;` cross-line (đến `;` đầu tiên).
  const block = src.match(/const\s+netProfitPrev\s*=\s*([\s\S]*?);/);
  const gate = 'netProfitPrev đổi số hạng. '
    + '• `budget.totalPayUsd` PHẢI giữ ở cả 2 vế — nó là snapshot LUỸ KẾ, '
    + 'không có totalPayPrev. Bỏ/đổi lẻ ⇒ vỡ triệt tiêu ⇒ Δ vô nghĩa. Chỉ '
    + 'gỡ được khi có bảng lịch sử tiền (project-cockpit). '
    + '• `opCostPrevUsd` PHẢI giữ — quay về opCostUsd sẽ làm Δ bỏ qua biến '
    + 'động chi phí vận hành (lỗi đã sửa ở FIX-E-d). '
    + 'Xem PLAN §8.4b.';
  if (!block) {
    bad(`không tìm thấy khối netProfitPrev trong fetch-data.ts — ${gate}`);
  } else {
    const expr = block[1];
    // (1) có `commissionPrevUsd` làm số hạng đầu (bắt đầu expr)
    const startsWithCommissionPrev = /^\s*commissionPrevUsd\b/.test(expr);
    truthy(startsWithCommissionPrev,
      `netProfitPrev bắt đầu bằng commissionPrevUsd — ${startsWithCommissionPrev ? 'OK' : gate}`);
    // (2) có `- budget.totalPayUsd` — VẪN triệt tiêu vì không có totalPayPrev
    const hasTotalPay = /-\s*budget\.totalPayUsd\b/.test(expr);
    truthy(hasTotalPay,
      `netProfitPrev có "- budget.totalPayUsd" (LUỸ KẾ · triệt tiêu) — ${hasTotalPay ? 'OK' : gate}`);
    // (3) FIX-E-d ĐẢO: PHẢI có `- opCostPrevUsd`, KHÔNG được có `- opCostUsd`
    //     đứng độc lập (word-boundary). `opCostPrevUsd` chứa substring
    //     "opCostUsd" ⇒ regex chống nhầm dùng negative-lookahead \s|$.
    const hasOpCostPrev = /-\s*opCostPrevUsd\b/.test(expr);
    const hasOpCostCurStandalone = /-\s*opCostUsd\b(?!\w)/.test(expr) && !/opCostPrevUsd/.test(expr);
    truthy(hasOpCostPrev,
      `netProfitPrev có "- opCostPrevUsd" (FIX-E-d · ΔopCost vào Δ) — ${hasOpCostPrev ? 'OK' : gate}`);
    truthy(!hasOpCostCurStandalone,
      `netProfitPrev KHÔNG dùng "- opCostUsd" độc lập (đảo FIX-E-b · pin sai đã sửa) — ${!hasOpCostCurStandalone ? 'OK' : gate}`);
  }
}

console.log('\n▶ [7d] FIX-E-b · pin nguồn compute-metrics.ts::netProfitUsd (vế kia của phép trừ)');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/dashboard/compute-metrics.ts'),
    'utf8',
  );
  // Bắt khối `const netProfitUsd = ... ;`
  const block = src.match(/const\s+netProfitUsd\s*=\s*([\s\S]*?);/);
  const gate = 'netProfitUsd đổi số hạng. Vế kia của phép trừ delta30dUsd. '
    + 'Đổi phải ĐỒNG THỜI với netProfitPrev (fetch-data.ts:942-945) — '
    + 'xem [7c] và PLAN §8.4b trước khi đổi.';
  if (!block) {
    bad(`không tìm thấy khối netProfitUsd trong compute-metrics.ts — ${gate}`);
  } else {
    const expr = block[1];
    // Đủ 4 số hạng theo đúng thứ tự công thức triệt tiêu:
    //   commissionUsd - totalPayUsd - gatewayFeeUsd - opCostUsd
    const shape = /^\s*commissionUsd\s*-\s*totalPayUsd\s*-\s*gatewayFeeUsd\s*-\s*opCostUsd\s*$/.test(expr);
    truthy(shape,
      `netProfitUsd = commissionUsd - totalPayUsd - gatewayFeeUsd - opCostUsd — ${shape ? 'OK' : gate}`);
  }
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
console.log('\n▶ [9] MEMBER (mv=false) ⇒ prev fields = null (W6 vì mv, W5 vì FIX-E)');
{
  const p = buildPayload({ ...baseCtx, compare: true, mv: false });
  eq(p.hero.w5.prevNetProfitUsd, null, 'MEMBER: prevNetProfitUsd = null (LUÔN null từ FIX-E)');
  eq(p.hero.w6.prevCommissionUsd, null, 'MEMBER: prevCommissionUsd = null (L-2b mv guard)');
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
console.log('\n▶ [12] source-level · FIX-E · W5 KHÔNG có prevAbs, W6 CÓ');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const w5 = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/HeroBigW5.tsx'), 'utf8');
  const w6 = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/widgets/HeroBigW6.tsx'), 'utf8');
  // W5: KHÔNG có `prevAbs` bất kỳ dạng nào (prop khai, destructure, JSX use)
  const w5ActiveLines = w5.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const w5HasPrevAbs = w5ActiveLines.some((l) => /prevAbs/.test(l));
  truthy(!w5HasPrevAbs, 'HeroBigW5 KHÔNG chứa `prevAbs` ở dòng active (FIX-E)');
  // W6: CÒN prop prevAbs (đang hợp lệ)
  truthy(/prevAbs\?:\s*number\s*\|\s*null/.test(w6), 'HeroBigW6 KHAI prop prevAbs?: number | null');
  truthy(/showPrev\s*=\s*prevAbs\s*!=\s*null/.test(w6) || /prevAbs\s*!=\s*null/.test(w6),
    'HeroBigW6 CÓ nhánh render prevAbs');
  // Cả 2: không còn tên cũ Phase D
  truthy(!/comparePrev/.test(w5), 'HeroBigW5 KHÔNG còn comparePrev');
  truthy(!/comparePrev/.test(w6), 'HeroBigW6 KHÔNG còn comparePrev');
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n▶ [13] source-level · FIX-E · Client W5 KHÔNG truyền prevAbs, W6 CÓ');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/(dash)/dashboard/DashboardV1Client.tsx'), 'utf8');
  // Bắt block <HeroBigW5 ... /> (self-close hoặc mở đóng)
  const w5Block = src.match(/<HeroBigW5\s[\s\S]*?\/>/);
  truthy(w5Block, 'tìm được block <HeroBigW5 .../>');
  if (w5Block) {
    truthy(!/prevAbs/.test(w5Block[0]),
      'FIX-E · Client KHÔNG truyền prevAbs cho HeroBigW5');
  }
  // W6 vẫn truyền prev từ hero.w6.prevCommissionUsd
  truthy(/prevAbs=\{data\.hero\.w6\.prevCommissionUsd\}/.test(src),
    'W6 nhận prevAbs từ data.hero.w6.prevCommissionUsd (giữ nguyên, cùng hệ)');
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
  // HF-1 (D208 · 23/08) · rename totalAdsUsd → netCostWorkspaceUsd (v2 per-workspace grain).
  truthy(/netCostWorkspaceUsd:\s*null/.test(types), 'CompareMoneyBlock có netCostWorkspaceUsd: null');
  truthy(/unpaidEstimatedRows:\s*null/.test(types), 'CompareMoneyBlock có unpaidEstimatedRows: null');

  const fetchData = fs.readFileSync(path.join(process.cwd(), 'src/lib/dashboard/fetch-data.ts'), 'utf8');
  truthy(/netCostWorkspaceUsd:\s*null,\s*\n\s*totalPayUsd:\s*null/.test(fetchData),
    'fetch-data compareBlock.money vẫn null hoá netCostWorkspaceUsd/totalPayUsd');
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
  // Guard: có nhánh `== null ? text-secondary` (FIX-R2 §5 rewrite)
  truthy(/text-secondary/.test(w2) && /delta30dPct == null/.test(w2),
    'SubTileW2 null → text-secondary');
  truthy(/text-secondary/.test(w3) && /delta30dPct == null/.test(w3),
    'SubTileW3 null → text-secondary');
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
  truthy(/w2:\s*\{\s*netCostWorkspaceUsd,\s*delta30dPct:\s*null/s.test(src),
    'sub.w2 có delta30dPct: null (rename D208 · HF-1)');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
