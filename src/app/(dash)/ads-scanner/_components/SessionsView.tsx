// K-ADS-SCANNER-UX-EXTRACT · CP-2 · Scan history sessions view (moved from AdsScannerClient.tsx lines 665-690).
// Behavior-preserve: identical 8-col table + duration formatting.

'use client';

import { emptyRow, tableHead, tableStyle, td, th } from './styles';
import { CopyBtn } from '@/components/copy/CopyBtn';
import { FormatBadge, SessionStatusBadge } from './primitives';
import type { ScanSession } from './types';

export type SessionsViewProps = { sessions: ScanSession[] };

export function SessionsView({ sessions }: SessionsViewProps) {
  return (
    <table className="lp-table" style={tableStyle}>
      <thead>
        <tr style={tableHead}>
          <th style={th}>SESSION</th>
          <th style={th}>MODE</th>
          <th style={th}>TARGETS</th>
          <th style={th}>FORMAT</th>
          <th style={th}>STATUS</th>
          <th style={th}>CREATIVES</th>
          <th style={th}>STARTED</th>
          <th style={th}>DURATION</th>
        </tr>
      </thead>
      <tbody>
        {sessions.length === 0 && <tr><td colSpan={8} style={emptyRow}>Chưa có scan history.</td></tr>}
        {sessions.map((s) => {
          const dur = s.finishedAt ? Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 1000) : null;
          return (
            <tr key={s.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              {/* D366 · keep font-mono on session id hash for cross-row char alignment */}
              <td style={td} className="font-mono text-sm">{s.id.slice(0, 8)}<CopyBtn value={s.id} /></td>
              <td style={td}>{s.mode}<CopyBtn value={s.mode} /></td>
              <td style={{ ...td, textAlign: 'right' }} className="tabular-nums">{s.doneTargets}/{s.totalTargets}<CopyBtn value={`${s.doneTargets}/${s.totalTargets}`} /></td>
              <td style={td}><FormatBadge f={s.format.toLowerCase()} /></td>
              <td style={td}><SessionStatusBadge status={s.status} /></td>
              <td style={{ ...td, textAlign: 'right' }} className="tabular-nums">{s.totalCreatives}<CopyBtn value={s.totalCreatives} /></td>
              <td style={td} className="tabular-nums">{new Date(s.startedAt).toLocaleString('vi-VN')}<CopyBtn value={new Date(s.startedAt).toLocaleString('vi-VN')} /></td>
              <td style={td} className="tabular-nums">{dur !== null ? `${dur}s` : '—'}{dur !== null && <CopyBtn value={`${dur}s`} />}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
