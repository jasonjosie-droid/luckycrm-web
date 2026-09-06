// K-ADS-SCANNER-UX-EXTRACT · CP-2 · scan console panel (moved from AdsScannerClient.tsx lines 426-438).
// Behavior-preserve: identical progress bar + LogConsole wrap.

'use client';

import { LogConsole, type LogEntry } from '@/lib/log-console';
import { muted, panel } from './styles';

export type ScanConsolePanelProps = {
  batchProgress: { done: number; total: number };
  logs: LogEntry[];
};

export function ScanConsolePanel({ batchProgress, logs }: ScanConsolePanelProps) {
  return (
    <div style={panel}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--sp-2b)', fontSize: 13 }}>
        <strong>Scan Console</strong>
        <span style={muted}>{batchProgress.done}/{batchProgress.total} target</span>
      </div>
      <div style={{ height: 8, background: 'var(--surface-sunken)', borderRadius: 4, overflow: 'hidden', marginBottom: 'var(--sp-3)' }}>
        <div style={{ height: '100%', width: `${batchProgress.total ? (batchProgress.done / batchProgress.total * 100) : 0}%`, background: 'var(--badge-good-bg)', transition: 'width 0.2s' }} />
      </div>
      <LogConsole logs={logs} />
    </div>
  );
}
