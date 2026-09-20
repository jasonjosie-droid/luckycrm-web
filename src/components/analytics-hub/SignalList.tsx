'use client';

// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S7 Signal list (Patch K + Q3 verdict b)
// Resolve toggle · Threshold Advantage inline chip · label carries no ticket-ref suffix.

import { useState, useCallback } from 'react';
import type { AhubVariant } from './AnalyticsHubShell';

export type SignalSeverity = 'info' | 'warn' | 'crit';

export type SignalItem = {
  id: string;
  severity: SignalSeverity;
  label: string;                  // NO ticket ref suffix (Patch K)
  body: string;
  impactLabel?: string;           // "Ước ~$3.2K"
  bonusMarker?: boolean;          // renders inline chip near label per Q3 verdict b (v8 display concept · identifier is code-level bonus marker · display label is UI copy)
};

export type SignalListProps = {
  variant: AhubVariant;
  signals: SignalItem[];
  emptyLabel?: string;
  resolvedFoldLabel?: (n: number) => string;
};

const SEVERITY_LABEL: Record<SignalSeverity, string> = {
  info: 'Thấp',
  warn: 'Trung bình',
  crit: 'Cao',
};

export function SignalList(props: SignalListProps) {
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(new Set());
  const toggle = useCallback((id: string) => {
    setResolvedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const open = props.signals.filter((s) => !resolvedIds.has(s.id));
  const resolved = props.signals.filter((s) => resolvedIds.has(s.id));
  const empty = props.emptyLabel ?? 'Không có tín hiệu nào cần xử.';
  const foldLabel = props.resolvedFoldLabel ?? ((n) => `Đã xử ${n} mục`);

  const summary = props.signals.reduce(
    (acc, s) => {
      acc[s.severity] = (acc[s.severity] ?? 0) + 1;
      return acc;
    },
    {} as Record<SignalSeverity, number>,
  );

  return (
    <div className="ahub-signals">
      <dl className="ahub-signals-summary" aria-label="Tổng số tín hiệu theo mức nghiêm trọng">
        {(['crit', 'warn', 'info'] as const).map((sev) => (
          <div key={sev} className="ahub-signals-chip" data-severity={sev}>
            <dt className="ahub-signals-chip-label">{SEVERITY_LABEL[sev]}</dt>
            <dd className="ahub-signals-chip-value">{summary[sev] ?? 0}</dd>
          </div>
        ))}
      </dl>
      {open.length === 0 ? (
        <p className="ahub-signals-empty">{empty}</p>
      ) : (
        <ul className="ahub-signals-list">
          {open.map((s) => (
            <li key={s.id} className="ahub-signal" data-severity={s.severity}>
              <span className="ahub-signal-dot" aria-hidden="true" />
              <div className="ahub-signal-body">
                <div className="ahub-signal-label">
                  {s.label}
                  {s.bonusMarker ? (
                    <span className="ahub-signal-threshold-chip">Threshold Advantage</span>
                  ) : null}
                </div>
                <p className="ahub-signal-text">{s.body}</p>
                {s.impactLabel ? (
                  <span className="ahub-signal-impact">{s.impactLabel}</span>
                ) : null}
              </div>
              <button
                type="button"
                className="ahub-signal-resolve"
                onClick={() => toggle(s.id)}
                aria-pressed={resolvedIds.has(s.id)}
              >
                Đã xử
              </button>
            </li>
          ))}
        </ul>
      )}
      {resolved.length > 0 ? (
        <details className="ahub-signals-resolved">
          <summary>{foldLabel(resolved.length)}</summary>
          <ul className="ahub-signals-list ahub-signals-list-resolved">
            {resolved.map((s) => (
              <li key={s.id} className="ahub-signal" data-severity={s.severity} data-resolved="true">
                <span className="ahub-signal-dot" aria-hidden="true" />
                <div className="ahub-signal-body">
                  <div className="ahub-signal-label">{s.label}</div>
                  <p className="ahub-signal-text">{s.body}</p>
                </div>
                <button
                  type="button"
                  className="ahub-signal-resolve"
                  onClick={() => toggle(s.id)}
                  aria-pressed={true}
                >
                  Mở lại
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
