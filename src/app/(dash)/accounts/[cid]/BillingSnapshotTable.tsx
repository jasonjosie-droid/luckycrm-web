'use client';

// AU4 (2026-08-02) · Client-side snapshot table respecting currency mode.
// Server component page.tsx passes snapshots + nativeCurrency; this component
// swaps Balance / Total spend cells between native and USD-frozen per global mode.
// Threshold has no USD counterpart — always native.

import Badge from '@/components/Badge';
import { fmtMoney, fmtDateTime } from '@/lib/format';
import { useCurrencyMode } from '@/lib/currency-mode';

function toNum(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Same pattern as AccountsTableClient pickMoney — USD present → USD; USD null + native present → native muted; both null → null.
function pick(mode: 'native' | 'usd', native: unknown, usd: unknown, nativeCurrency: string | null) {
  const n = toNum(native);
  const u = toNum(usd);
  if (mode === 'usd' && u != null) return { value: u, currency: 'USD',            muted: false };
  if (mode === 'usd' && u == null && n != null) return { value: n, currency: nativeCurrency, muted: true };
  return { value: n, currency: nativeCurrency, muted: false };
}

export type SnapshotRow = {
  id: number;
  capturedAt: Date | string;
  balanceAmount: unknown;
  currentThresholdAmount: unknown;
  totalSpendAmount: unknown;
  paymentMethodType: string | null;
  paymentMethodLast4: string | null;
  paymentStatus: string | null;
  // AU4 — frozen USD columns:
  balanceAmountUsd?: unknown;
  totalSpendAmountUsd?: unknown;
  convRateUsd?: unknown;
  convRateAt?: Date | string | null;
};

export default function BillingSnapshotTable({
  snapshots,
  nativeCurrency,
  showingAll = false,
  cid,
}: {
  snapshots: SnapshotRow[];
  nativeCurrency: string | null;
  // HF-SNAPSHOT-DEDUPE (D140·D141) — nhãn nói rõ đây là LẦN THAY ĐỔI, không
  // phải lần sync (sync 169x/CID/phiên trước dedupe). `cid` để dựng URL
  // "?snapshots=all" — tránh gõ đường dẫn vào câu văn (§0.1e luật 3).
  showingAll?: boolean;
  cid?: string;
}) {
  const { mode } = useCurrencyMode();

  return (
    <div className="card overflow-hidden mt-6">
      <div className="px-5 py-4 font-semibold flex items-center justify-between" style={{ borderBottom: '1px solid var(--border-decorative)' }}>
        <span>
          {showingAll ? 'Billing snapshots · tất cả lần thay đổi' : 'Billing snapshots · 10 lần thay đổi gần nhất'}
        </span>
        <span className="text-xs flex items-center gap-3">
          {mode === 'usd' && <span className="muted">USD frozen tại snapshot capture time</span>}
          {!showingAll && cid && (
            <a href={`?snapshots=all`} className="underline hover:no-underline">Xem tất cả</a>
          )}
          {showingAll && cid && (
            <a href={`?`} className="underline hover:no-underline">Thu gọn</a>
          )}
        </span>
      </div>
      <table className="lp-table">
        <thead>
          <tr>
            <th>Captured</th>
            <th>Balance</th>
            <th>Threshold (native)</th>
            <th>Total spend</th>
            {mode === 'usd' && <th>FX rate</th>}
            <th>Card</th>
            <th>Payment</th>
          </tr>
        </thead>
        <tbody>
          {snapshots.map((b) => {
            const bal = pick(mode, b.balanceAmount, b.balanceAmountUsd, nativeCurrency);
            const spn = pick(mode, b.totalSpendAmount, b.totalSpendAmountUsd, nativeCurrency);
            const rate = toNum(b.convRateUsd);
            return (
              <tr key={b.id}>
                <td className="text-xs muted">{fmtDateTime(b.capturedAt as Date)}</td>
                <td className="font-mono" style={{ opacity: bal.muted ? 0.55 : 1 }} title={bal.muted ? 'USD unavailable — showing native fallback' : undefined}>
                  {fmtMoney(bal.value, bal.currency)}
                </td>
                <td className="font-mono">{fmtMoney(toNum(b.currentThresholdAmount), nativeCurrency)}</td>
                <td className="font-mono" style={{ opacity: spn.muted ? 0.55 : 1 }} title={spn.muted ? 'USD unavailable — showing native fallback' : undefined}>
                  {fmtMoney(spn.value, spn.currency)}
                </td>
                {mode === 'usd' && (
                  <td className="font-mono text-xs muted" title={b.convRateAt ? `Rate captured at ${new Date(b.convRateAt).toLocaleString('vi-VN')}` : 'No rate frozen'}>
                    {rate != null ? rate.toFixed(8) : '—'}
                  </td>
                )}
                <td className="text-xs">{b.paymentMethodType ? `${b.paymentMethodType} •••• ${b.paymentMethodLast4 || ''}` : '—'}</td>
                <td><Badge status={b.paymentStatus} /></td>
              </tr>
            );
          })}
          {snapshots.length === 0 && (
            <tr><td colSpan={mode === 'usd' ? 7 : 6} className="text-center muted py-6">Chưa có snapshot.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
