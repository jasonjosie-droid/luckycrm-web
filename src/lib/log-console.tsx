'use client';

// Nt-3 P5.1 · Shared log-console primitives — §15 QUY ƯỚC ÁP CHUNG.
// Ports T2 review N6 12/08: text tokens '[ok]/[err]/[run]/[stop]' (introduced by
// N6 sweep to escape play_arrow/pause icon codepoints) — structured LogEntry + Icon render.
// Cook N6 dán text token vuông xấu UX, Jason chốt dùng Icon component (D10).
//
// Bảng ánh xạ CỨNG (4 cặp, không mở rộng — luật mẹ second-copy). Slug đích
// tồn tại trong `components/shell/icons.tsx` registry (N6 sweep + Nt-3 P3 additions).
//
// Consumers (§15 QUY ƯỚC):
//   Nt-2 · TrafficAnalysisClient.tsx (7 dòng)
//   Nt-3 · AdsScannerClient.tsx (8 dòng)
//   Nt-3 · AffiliateProgramsClient.tsx (3 dòng)
//   Nt-4 · BulkGenerator.tsx (9 dòng)

import { Icon, type IconName } from '@/components/shell/icons';

export type LogLevel = 'ok' | 'err' | 'run' | 'stop';

export type LogEntry = {
  level: LogLevel;
  text: string;
  ts?: number;
};

// §15 QUY ƯỚC ÁP CHUNG · CỨNG 4 cặp, không mở rộng.
export const LEVEL_SLUG: Record<LogLevel, IconName> = {
  ok: 'check',
  err: 'close',
  run: 'play_arrow',
  stop: 'stop',
};

// makeAddLog · factory hook cho setLogs handler.
// Signature: addLog(level, text) hoặc addLog(text) (parse token prefix nếu có).
export function makeAddLog(setLogs: React.Dispatch<React.SetStateAction<LogEntry[]>>, capacity = 200) {
  return function addLog(levelOrText: LogLevel | string, maybeText?: string) {
    const entry: LogEntry = typeof maybeText === 'string'
      ? { level: levelOrText as LogLevel, text: maybeText, ts: Date.now() }
      : parseLegacyTokenLine(levelOrText);
    setLogs((prev) => [...prev.slice(-(capacity - 1)), entry]);
  };
}

// Legacy token line parser — nếu string bắt đầu với '[ok]/[err]/[run]/[stop] '
// (từ cook N6), extract level + strip prefix. Otherwise level='ok' default.
function parseLegacyTokenLine(line: string): LogEntry {
  const m = line.match(/^\[(ok|err|run|stop)\]\s?(.*)$/);
  if (m) return { level: m[1] as LogLevel, text: m[2], ts: Date.now() };
  return { level: 'ok', text: line, ts: Date.now() };
}

// LogConsole component — render logs as scrollable console with icons.
export function LogConsole({ logs, height = 200 }: { logs: LogEntry[]; height?: number }) {
  return (
    <div style={{ background: 'var(--surface-console)', color: 'var(--text-on-console)', padding: 10, fontFamily: 'monospace', fontSize: 11, height, overflow: 'auto', borderRadius: 6 }}>
      {logs.map((l, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4, lineHeight: 1.5 }}>
          <Icon name={LEVEL_SLUG[l.level]} size={11} />
          <span>{l.ts ? `${new Date(l.ts).toLocaleTimeString('vi-VN')} ` : ''}{l.text}</span>
        </div>
      ))}
    </div>
  );
}
