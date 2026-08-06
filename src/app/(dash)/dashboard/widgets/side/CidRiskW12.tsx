'use client';

// W12 · CID Risk list. Only widget that uses useCurrencyMode swap: balance
// display flips between native (VND ₫120K) and USD ($5.20 frozen). Login
// email already masked by Phase B for MEMBER role — client renders as-is.

import { useCurrencyMode } from '@/lib/currency-mode';
import type { CidRiskRow } from '@/lib/dashboard/types';
import { fmtUsd, fmtNative } from '../../format';

const STATUS_DOT: Record<string, string> = {
  LIMITED:   'bg-dash-bad',
  SUSPENDED: 'bg-dash-bad',
  CANCELLED: 'bg-dash-bad',
  PAUSED:    'bg-dash-warn',
  LOW_BAL:   'bg-dash-warn',
  DEACTIVE:  'bg-dash-muted',
};
const STATUS_TEXT: Record<string, string> = {
  LIMITED:   'text-dash-bad',
  SUSPENDED: 'text-dash-bad',
  CANCELLED: 'text-dash-bad',
  PAUSED:    'text-dash-warn',
  LOW_BAL:   'text-dash-warn',
  DEACTIVE:  'text-dash-muted',
};

export default function CidRiskW12({ rows }: { rows: CidRiskRow[] }) {
  const { mode, hydrated } = useCurrencyMode();
  // hydrated=false → default to native (server-safe render, no mismatch)
  const showUsd = hydrated && mode === 'usd';

  return (
    <section
      aria-labelledby="w12-title"
      className="bg-dash-panel border border-dash-border rounded-xl flex flex-col min-h-[500px] xl:min-h-[500px] md:min-h-[420px] max-md:min-h-[340px]"
    >
      <header className="px-4 py-3 border-b border-dash-border flex justify-between items-center gap-2">
        <h2 id="w12-title" className="text-sm font-semibold text-dash-ink-strong">
          <span aria-hidden>🚨</span> CID cần chú ý
        </h2>
        <span className="text-[11px] text-dash-muted">{rows.length} CIDs</span>
      </header>
      <ul className="flex-1 overflow-y-auto max-h-[460px] list-none">
        {rows.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-dash-muted italic">Toàn bộ CID trong trạng thái ổn định</li>
        ) : (
          rows.map((row) => {
            const dot = STATUS_DOT[row.status] ?? 'bg-dash-muted';
            const txt = STATUS_TEXT[row.status] ?? 'text-dash-muted';
            const balance = showUsd && row.balanceUsd != null
              ? fmtUsd(row.balanceUsd)
              : fmtNative(row.balanceNative, row.currency);
            return (
              <li key={row.cid} className="px-3.5 py-2.5 border-b border-dash-border-soft last:border-b-0">
                <div className="font-mono text-xs font-semibold text-dash-ink-strong">{row.cid}</div>
                <div className="text-[10px] text-dash-muted mt-0.5 truncate">
                  {row.loginEmail} · {row.currency} · Bal {balance}
                </div>
                <div className="mt-1 flex justify-between items-center text-[11px]">
                  <span className={`inline-flex items-center gap-1 ${txt}`}>
                    <span className={`inline-block w-2 h-2 rounded-full ${dot}`} aria-hidden />
                    {row.status}
                  </span>
                  <span className="text-[10px] text-dash-muted truncate ml-2 max-w-[60%]">{row.reason}</span>
                </div>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
