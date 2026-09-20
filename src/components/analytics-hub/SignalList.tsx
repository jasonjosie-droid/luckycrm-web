'use client';

// K-MONEY-HF-δ-2 · S7 Cảnh báo · Canonical §S7 (line 381-428)
// Severity 4-tier (crit/high/med/low · CANONICAL labels Nguy cấp/Cao/Trung/Thấp)
// Row layout: 7px dot + text flex:1 + impact 12.5px/700 tabular + "Đã xử" resolve button
// Custom resolved-log toggle (chevron_right rotates 90°) with border-left 2px divider
// Empty state: "Không còn cảnh báo mở — tất cả đã xử lý."

import { useState, useCallback } from 'react';
import { MSIcon } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type SignalSeverity = 'crit' | 'high' | 'med' | 'low';

export type SignalItem = {
  id: string;
  severity: SignalSeverity;
  text: string;              // canonical single line body
  estLabel?: string;         // "Ước ~$9.3K" · "—"
  bonusMarker?: boolean;     // Q3 verdict b · inline chip
};

export type ResolvedItem = {
  id: string;
  severity: SignalSeverity;
  text: string;
  dateLabel: string;         // "12/08"
};

export type SignalListProps = {
  variant: AhubVariant;
  signals: SignalItem[];
  resolvedSeed?: ResolvedItem[];
};

const SEV_LABEL: Record<SignalSeverity, string> = {
  crit: 'Nguy cấp',
  high: 'Cao',
  med: 'Trung',
  low: 'Thấp',
};

const SEV_ORDER: SignalSeverity[] = ['crit', 'high', 'med', 'low'];

export function SignalList(props: SignalListProps) {
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(new Set());
  const [logOpen, setLogOpen] = useState(false);
  const toggle = useCallback((id: string) => {
    setResolvedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const open = props.signals.filter((s) => !resolvedIds.has(s.id));
  const resolvedFromOpen = props.signals.filter((s) => resolvedIds.has(s.id));
  const resolvedSeed = props.resolvedSeed ?? [];
  const resolvedCount = resolvedFromOpen.length + resolvedSeed.length;

  const summary: Record<SignalSeverity, number> = { crit: 0, high: 0, med: 0, low: 0 };
  for (const s of props.signals) summary[s.severity] = (summary[s.severity] ?? 0) + 1;

  return (
    <div className="ahub-signals">
      <div className="ahub-signals-summary" aria-label="Tổng số cảnh báo theo mức nghiêm trọng">
        {SEV_ORDER.map((sev) => (
          <div key={sev} className="ahub-signals-chip" data-severity={sev}>
            <span className="ahub-signals-chip-label">{SEV_LABEL[sev]}</span>
            <span className="ahub-signals-chip-value">{summary[sev]}</span>
          </div>
        ))}
      </div>
      <div className="ahub-signals-list-wrap">
        {open.length === 0 ? (
          <div className="ahub-signals-empty">Không còn cảnh báo mở — tất cả đã xử lý.</div>
        ) : (
          <ul className="ahub-signals-list">
            {open.map((s) => (
              <li key={s.id} className="ahub-signal" data-severity={s.severity}>
                <span className="ahub-signal-dot" aria-hidden="true" />
                <span className="ahub-signal-text">
                  {s.text}
                  {s.bonusMarker ? <span className="ahub-signal-threshold-chip">Threshold Advantage</span> : null}
                </span>
                <span className="ahub-signal-impact">{s.estLabel ?? '—'}</span>
                <button
                  type="button"
                  className="ahub-signal-resolve"
                  onClick={() => toggle(s.id)}
                  aria-pressed={false}
                >
                  Đã xử
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {resolvedCount > 0 ? (
        <>
          <button
            type="button"
            className="ahub-signals-resolved-toggle"
            onClick={() => setLogOpen((v) => !v)}
            aria-expanded={logOpen}
          >
            <span className="ahub-signals-resolved-caret" data-open={logOpen ? 'true' : 'false'}>
              <MSIcon name="chevron_right" size={16} />
            </span>
            Đã xử {resolvedCount} mục
          </button>
          {logOpen ? (
            <div className="ahub-signals-resolved">
              {resolvedFromOpen.map((s) => (
                <div key={s.id} className="ahub-signal ahub-signal-resolved-row" data-severity={s.severity}>
                  <span className="ahub-signal-dot" aria-hidden="true" />
                  <span className="ahub-signal-text">{s.text}</span>
                  <span className="ahub-signal-date">vừa xong</span>
                </div>
              ))}
              {resolvedSeed.map((s) => (
                <div key={s.id} className="ahub-signal ahub-signal-resolved-row" data-severity={s.severity}>
                  <span className="ahub-signal-dot" aria-hidden="true" />
                  <span className="ahub-signal-text">{s.text}</span>
                  <span className="ahub-signal-date">{s.dateLabel}</span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
