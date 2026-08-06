const COLORS: Record<string, { bg: string; fg: string }> = {
  OK:               { bg: '#dcfce7', fg: '#16a34a' },
  ACTIVE:           { bg: '#dcfce7', fg: '#16a34a' },
  ENABLED:          { bg: '#dcfce7', fg: '#16a34a' },
  WARNING:          { bg: '#f4f4f5', fg: '#6b7280' },
  PAYMENT_DUE_SOON: { bg: '#fee2e2', fg: '#dc2626' },
  PAYMENT_ISSUE:    { bg: '#fee2e2', fg: '#dc2626' },
  SUSPENDED:        { bg: '#fee2e2', fg: '#dc2626' },
  CANCELLED:        { bg: '#fae8ff', fg: '#a21caf' },
  LIMITED:          { bg: '#fee2e2', fg: '#dc2626' },
  NO_DATA:          { bg: '#f4f4f5', fg: '#6b7280' },
  SYNC_ERROR:       { bg: '#fee2e2', fg: '#dc2626' },
  PAUSED:           { bg: '#f4f4f5', fg: '#6b7280' },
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
  const c = COLORS[key] || COLORS.NO_DATA;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold" style={{ background: c.bg, color: c.fg }}>
      {LABELS[key] || key}
    </span>
  );
}
