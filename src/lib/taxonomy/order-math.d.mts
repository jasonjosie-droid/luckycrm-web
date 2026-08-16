// K7a-v2 · HOTFIX-1 · sidecar type declarations cho order-math.mjs.

export type OrderRow = { readonly id: number; readonly order: number };

export type OrderComputation =
  | { mode: 'single'; id: number; order: number }
  | { mode: 'renumber'; updates: Array<{ id: number; order: number }> };

export function computeOrderForPosition(
  rows: ReadonlyArray<OrderRow>,
  movedId: number,
  targetPosition: number,
): OrderComputation;
