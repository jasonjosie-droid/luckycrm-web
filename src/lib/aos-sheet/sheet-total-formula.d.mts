// K7c-β-FIX-1 · Sidecar type cho sheet-total-formula.mjs (luật 8d).
// TS `import` từ `.mjs` sẽ đọc `.d.mts` ở đây để có type. Test `.mjs` import
// trực tiếp `.mjs`, không đọc `.d.mts`. Cùng một nguồn logic.

export type SumFn = 'SUM' | 'SUBTOTAL' | null;

export function detectSumFunction(formula: string | null | undefined): SumFn;

export function buildTotalFormula(
  fn: SumFn,
  col: string,
  dataStartRow: number,
  newLastRow: number,
): string | null;
