export type RefundTarget = 'VCC' | 'Invoice' | 'agency';
export const REFUND_TARGETS: readonly RefundTarget[];
export function isValidRefundTarget(v: unknown): v is RefundTarget;
export function formatRefundLabel(refundTo: string | null | undefined, locale?: 'vi' | 'en'): string;
