// K-CAMPAIGN-ESTIMATOR · block α (2026-09-22 · D454·D455) — Bid Calculator math.
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar cho TypeScript. Lý do
// canonical phải là JS: tests/*.test.mjs chạy Node ESM thô, KHÔNG bundle TS.
// Nếu bid.ts thì test phải MIRROR INLINE → drift [[feedback_second_copy_always_drifts]].
// Cả TS (BidCalculatorClient.tsx) lẫn test đều import từ đây.
// 🟥 BẪY 8e (ARCH §5): KHÔNG tạo bid.ts cùng thư mục — bundler phân giải khác tsc.
//
// 🟥 TÁCH BIỆT (D454): pure math thuần, KHÔNG đọc DB/prisma, KHÔNG cookies,
// KHÔNG /api, KHÔNG import @/lib/cockpit|treasury|affiliate-kpi|format. Đầu vào
// là 6 con số người dùng gõ tay (dự toán TRƯỚC khi chạy chiến dịch). bid.mjs
// KHÔNG biết slug route (D148 §6 luật 1) và KHÔNG biết đơn vị tiền tệ — nó chỉ
// nhận số. Trục USD/VNĐ (preset + scale ladder/sensitivity) do client sở hữu (D455).
//
// Công thức: PLAN.md §2.2 · verify vectors: PLAN.md §2.3 (khoá trong test).

/** Ép về số an toàn, âm → 0, NaN/không hữu hạn → 0 (clamp input ≥ 0). */
function nz(x) {
  const v = Number(x);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Verdict theo ROAS (PLAN §2.2 tiers). */
export function verdictOf(roas) {
  if (roas >= 3) return 'LÃI LỚN';
  if (roas >= 1.5) return 'LÃI';
  if (roas >= 1) return 'GẦN HÒA';
  return 'LỖ';
}

/** Mức thầu mặc định (USD). VNĐ scale ở client, truyền qua `axes`. */
export const LADDER_CPCS_USD = [0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 0.75, 1, 1.5, 2];
/** Cột CPC lưới nhạy cảm (USD). Hàng = conv% unit-agnostic. */
export const SENSI_CPCS_USD = [0.1, 0.25, 0.5, 1.0, 2.0];
/** Hàng tỉ lệ chuyển đổi (%) của lưới nhạy cảm — đơn vị-độc-lập. */
export const SENSI_CONVS = [2, 3, 5, 8, 12];

/**
 * Tính break-even bid PPC từ 6 số liệu chương trình.
 * @param {import('./bid.d.mts').BidInputs} inputs
 * @param {import('./bid.d.mts').BidAxes} [axes] mức ladder + trục lưới (đơn vị hiện tại)
 * @returns {import('./bid.d.mts').BidResult}
 */
export function computeBid(inputs, axes = {}) {
  const aov = nz(inputs?.aov);
  const commPct = nz(inputs?.commPct);
  const convPct = nz(inputs?.convPct);
  const cancelPct = nz(inputs?.cancelPct);
  const cpc = nz(inputs?.cpc);
  const budget = nz(inputs?.budget);

  const ladderCpcs = axes.ladderCpcs ?? LADDER_CPCS_USD;
  const sensiConvs = axes.sensiConvs ?? SENSI_CONVS;
  const sensiCpcs = axes.sensiCpcs ?? SENSI_CPCS_USD;

  // Hoa hồng ròng sau trừ hủy/hoàn (giá trị một đơn "sạch").
  const netComm = aov * (commPct / 100) * (1 - cancelPct / 100);

  // Click cần cho 1 đơn. convPct = 0 ⇒ vô hạn (không bao giờ chuyển đổi).
  const clicksPerOrder = convPct > 0 ? 100 / convPct : Infinity;
  const finiteCPO = Number.isFinite(clicksPerOrder) && clicksPerOrder > 0;

  const ceiling = finiteCPO ? netComm / clicksPerOrder : 0; // TRẦN TUYỆT ĐỐI
  const recommended = ceiling / 2; // ½ trần — an toàn nếu conv giảm nửa

  // Lời/lỗ tại cpc người dùng đang xét.
  const at = evalAtCpc(cpc, netComm, clicksPerOrder, finiteCPO, ceiling, recommended);

  // Bậc thang giá thầu (rẻ → đắt quanh ceiling).
  const ladder = ladderCpcs.map((lc) => {
    const r = evalAtCpc(nz(lc), netComm, clicksPerOrder, finiteCPO, ceiling, recommended);
    return { cpc: nz(lc), costPerOrder: r.costPerOrder, profitPerOrder: r.profitPerOrder, roas: r.roas, verdict: r.verdict };
  });

  // Với ngân sách/ngày.
  const clicksBought = cpc > 0 ? budget / cpc : 0;
  const ordersPerDay = finiteCPO ? clicksBought / clicksPerOrder : 0;
  const profitPerDay = ordersPerDay * (Number.isFinite(at.profitPerOrder) ? at.profitPerOrder : 0);
  const profitPerMonth = profitPerDay * 30;
  const suggestedBudget = finiteCPO ? 2 * clicksPerOrder * recommended : 0; // ≈ 2 đơn/ngày

  // Lưới nhạy cảm: ô = (ordersPer100) × netComm − 100 × cpc. ordersPer100 = conv%.
  const sensitivity = sensiConvs.map((cv) => sensiCpcs.map((sc) => nz(cv) * netComm - 100 * nz(sc)));

  return {
    netComm,
    clicksPerOrder,
    ceiling,
    recommended,
    at,
    ladder,
    budget: { clicksBought, ordersPerDay, profitPerDay, profitPerMonth, suggestedBudget },
    sensitivity,
  };
}

/** Lời/lỗ + verdict + note tại một mức cpc. */
function evalAtCpc(cpc, netComm, clicksPerOrder, finiteCPO, ceiling, recommended) {
  const costPerOrder = finiteCPO ? clicksPerOrder * cpc : Infinity;
  const profitPerOrder = finiteCPO ? netComm - costPerOrder : -Infinity;
  const roas = costPerOrder > 0 ? netComm / costPerOrder : Infinity;
  const verdict = verdictOf(roas);
  const note = cpc <= recommended ? 'trong khoảng khuyến nghị' : cpc <= ceiling ? 'còn lời' : 'vượt trần → lỗ';
  return { costPerOrder, profitPerOrder, roas, verdict, note };
}
