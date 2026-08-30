// K5a-TOKEN-SWEEP · D316 clause 1 · semantic status map moved from hex to Tailwind className
// (3-tier guardrail: good/bad clear → OUR tokens · CANCELLED purple → Tailwind chromatic · neutral → OUR tokens).
const CLASSES: Record<string, string> = {
  OK:               'bg-status-good-bg text-status-good-fg',
  ACTIVE:           'bg-status-good-bg text-status-good-fg',
  ENABLED:          'bg-status-good-bg text-status-good-fg',
  WARNING:          'bg-surface-sunken text-secondary',
  PAYMENT_DUE_SOON: 'bg-status-bad-bg text-status-bad-fg',
  PAYMENT_ISSUE:    'bg-status-bad-bg text-status-bad-fg',
  SUSPENDED:        'bg-status-bad-bg text-status-bad-fg',
  CANCELLED:        'bg-fuchsia-100 text-fuchsia-700',
  LIMITED:          'bg-status-bad-bg text-status-bad-fg',
  NO_DATA:          'bg-surface-sunken text-secondary',
  SYNC_ERROR:       'bg-status-bad-bg text-status-bad-fg',
  PAUSED:           'bg-surface-sunken text-secondary',
};

const LABELS: Record<string, string> = {
  OK: 'OK',
  ACTIVE: 'Active',
  ENABLED: 'Enabled',
  WARNING: 'Warning',
  PAYMENT_DUE_SOON: 'Sắp đến hạn',
  PAYMENT_ISSUE: 'Lỗi thanh toán',
  SUSPENDED: 'Bị khoá',
  CANCELLED: 'Đã huỷ · chờ hoàn',
  LIMITED: 'Giới hạn',
  NO_DATA: 'Chưa sync',
  SYNC_ERROR: 'Sync lỗi',
  PAUSED: 'Tạm dừng',
};

export default function Badge({ status }: { status: string | null | undefined }) {
  const key = (status || 'NO_DATA').toUpperCase();
  const cls = CLASSES[key] || CLASSES.NO_DATA;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>
      {LABELS[key] || key}
    </span>
  );
}
