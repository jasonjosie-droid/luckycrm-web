export function normalizeCid(raw: string | number | null | undefined): string | null {
  if (raw == null) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length !== 10) return null;
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function computeAccountStatus(account: {
  status?: string | null;
  paymentStatus?: string | null;
  billingRemainingDays?: number | null;
  lastSyncAt?: Date | null;
}) {
  // CANON §4c · 2026-08-06: CANCELLED tách khỏi SUSPENDED (chủ động huỷ,
  // đang chờ hoàn tiền — không phải "bị Google khoá"). computedStatus giữ
  // nguyên nhãn để cid-risk/W12/reports xử lý riêng.
  if (account.status === 'CANCELLED' || account.status === 'CANCELED') return 'CANCELLED';
  if (account.status === 'SUSPENDED') return 'SUSPENDED';
  if (account.status === 'LIMITED') return 'LIMITED';
  if (account.paymentStatus === 'PAYMENT_ISSUE') return 'PAYMENT_ISSUE';
  if (account.billingRemainingDays != null && account.billingRemainingDays <= 5 && account.billingRemainingDays >= 0) return 'PAYMENT_DUE_SOON';
  if (account.lastSyncAt && Date.now() - account.lastSyncAt.getTime() > 60 * 60 * 1000) return 'NO_DATA';
  return 'OK';
}
