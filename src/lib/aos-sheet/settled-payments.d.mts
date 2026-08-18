// K7c-β · V4 · Sidecar type cho settled-payments.mjs (luật 8d).

export type LppTransaction = {
  text?: string;
  amount?: number | null;
  date?: string | null;         // 'YYYY-MM-DD'
  type?: string | null;
  success?: boolean;
  refunded?: boolean;
  refundedAmount?: number;
};

export const SETTLED_PAYMENT_TYPES: readonly string[];

export function filterSettledPayments(transactions: unknown): LppTransaction[];

/** @deprecated ĐỪNG dùng cho vế trừ của Bonus (D143c) — dùng sumSettledPaymentsNet. */
export function sumSettledPaymentsAbs(transactions: LppTransaction[]): number;

export function payAmountOf(tx: LppTransaction): number;

export function sumSettledPaymentsNet(transactions: LppTransaction[]): number;
