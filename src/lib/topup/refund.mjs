// K-MONEY-GRAIN kỳ 4 · δ · K-TOPUP-REFUND helper (D407 · D354)
// Slug set for refundToAccountId until PaymentAccount model exists.

export const REFUND_TARGETS = ['VCC', 'Invoice', 'agency'];

export function isValidRefundTarget(v) {
  return typeof v === 'string' && REFUND_TARGETS.includes(v);
}

const LABEL_VI = { VCC: 'VCC', Invoice: 'Hóa đơn', agency: 'Đại lý' };
const LABEL_EN = { VCC: 'VCC', Invoice: 'Invoice', agency: 'Agency' };

export function formatRefundLabel(refundTo, locale = 'vi') {
  const dict = locale === 'en' ? LABEL_EN : LABEL_VI;
  return dict[refundTo] ?? refundTo ?? '—';
}
