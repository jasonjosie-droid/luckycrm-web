// K-CAMPAIGN-ESTIMATOR · β · Revenue Planner — pure forecast math.
// NOTE D454 TÁCH BIỆT: no LKCRM data, no prisma, no I/O, no route-slug knowledge (D148 §6 luật 1).
// NOTE BẪY 8e: this is `.mjs` + `revenue.d.mts` sidecar — NO `revenue.ts` sibling in this folder.
// Verify vectors: PLAN §3.3. Monetary inputs are in the caller's chosen unit (label-only · D455 · no FX).

/** by-scale ladder of "winners kept" (config array · add a tier = 1 element · vế ③). */
const BY_SCALE_WINNERS = [3, 5, 10, 20, 30, 50];

/** Non-negative finite guard: NaN / Infinity / negative → 0 (clamp ≥0 · chia-0 an toàn). */
function nn(x) {
  const n = typeof x === 'number' ? x : Number(x);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** One scale row from a winners count + the shared inputs. */
function scaleRow(winners, ordersDay, profitOrder, winPct, testBudget) {
  const perDay = winners * ordersDay * profitOrder;
  const perMonth = perDay * 30;
  const perYear = perMonth * 12;
  const mustTest = winPct > 0 ? winners / (winPct / 100) : 0;
  const losers = Math.max(0, mustTest - winners);
  const testBurn = losers * testBudget;
  const netYear1 = perYear - testBurn;
  const payback = perDay > 0 ? testBurn / perDay : Infinity;
  return { winners, perDay, perMonth, perYear, mustTest, losers, testBurn, netYear1, payback };
}

/**
 * computeRevenue — forecast profit from keeping `winners` programmes, plus the cost of
 * testing enough programmes to find them, plus a by-scale table.
 * @param {{winners:number,profitOrder:number,ordersDay:number,winPct:number,testBudget:number}} inputs
 */
export function computeRevenue(inputs) {
  const winners = nn(inputs && inputs.winners);
  const profitOrder = nn(inputs && inputs.profitOrder);
  const ordersDay = nn(inputs && inputs.ordersDay);
  const winPct = nn(inputs && inputs.winPct);
  const testBudget = nn(inputs && inputs.testBudget);

  const main = scaleRow(winners, ordersDay, profitOrder, winPct, testBudget);

  const byScale = BY_SCALE_WINNERS.map((w) => {
    const r = scaleRow(w, ordersDay, profitOrder, winPct, testBudget);
    return {
      winners: r.winners,
      perMonth: r.perMonth,
      perYear: r.perYear,
      mustTest: r.mustTest,
      testBurn: r.testBurn,
      netYear1: r.netYear1,
    };
  });

  return {
    perDay: main.perDay,
    perMonth: main.perMonth,
    perYear: main.perYear,
    mustTest: main.mustTest,
    losers: main.losers,
    testBurn: main.testBurn,
    netYear1: main.netYear1,
    payback: main.payback,
    byScale,
  };
}

export { BY_SCALE_WINNERS };
