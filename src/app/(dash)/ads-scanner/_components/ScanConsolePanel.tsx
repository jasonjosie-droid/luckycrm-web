// Scan console panel — progress bar + log stream. Rendered unconditionally so
// the panel is discoverable pre-scan (A3); shows an empty-state hint until a
// scan supplies real data.

'use client';

import { LogConsole, type LogEntry } from '@/lib/log-console';
import { muted, panel } from './styles';

export type ScanConsolePanelProps = {
  batchProgress: { done: number; total: number };
  logs: LogEntry[];
};

export function ScanConsolePanel({ batchProgress, logs }: ScanConsolePanelProps) {
  const isIdle = batchProgress.total === 0 && logs.length === 0;
  return (
    <div style={panel}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--sp-2b)', fontSize: 13 }}>
        <strong>Scan Console</strong>
        <span style={muted}>{batchProgress.done}/{batchProgress.total} target</span>
      </div>
      <div style={{ height: 8, background: 'var(--surface-sunken)', borderRadius: 4, overflow: 'hidden', marginBottom: 'var(--sp-3)' }}>
        <div style={{ height: '100%', width: `${batchProgress.total ? (batchProgress.done / batchProgress.total * 100) : 0}%`, background: 'var(--badge-good-bg)', transition: 'width 0.2s' }} />
      </div>
      {isIdle
        ? <div style={{ ...muted, textAlign: 'center', padding: 'var(--sp-6)' }}>Bấm SCAN để bắt đầu quét.</div>
        : <LogConsole logs={logs} />}
    </div>
  );
}
