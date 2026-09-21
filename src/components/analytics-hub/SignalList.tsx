'use client';

// K-MONEY-HF-δ-2 · S7 Cảnh báo · Canonical §S7 (dc.html line 381-428 · SIGNALS 668-679 · RESOLVED0 682-684)
// Severity 4-tier (crit/high/med/low · canonical labels Nguy cấp/Cao/Trung/Thấp) · chip counts OPEN only.
// Row: 7px dot + 13px text flex:1 + impact 12.5px/700 tabular + "Đã xử" resolve button (data-noprint).
// Resolved log: custom toggle (chevron_right rotates 90°) · seed first, then newly-resolved dated "hôm nay".
// Empty state: "Không còn cảnh báo mở — tất cả đã xử lý."
// Resolve → toast 'Đã đánh dấu xử lý' (canonical resolveSignal line 714 · provider mounted by shell · no-op outside it).

import { useState, useCallback } from 'react';
import { MSIcon } from '@/components/shell/icons';
import { useAhubToast } from '@/app/(dash)/analytics-hub/_components/Toast';
import type { AhubVariant } from './AnalyticsHubShell';

export type SignalSeverity = 'crit' | 'high' | 'med' | 'low';

export type SignalItem = {
  id: string;
  severity: SignalSeverity;
  text: string;              // canonical single line body
  estLabel?: string;         // signedMoney "−$4,200" · omitted ⇒ "—"
};

export type ResolvedItem = {
  id: string;
  severity: SignalSeverity;
  text: string;
  dateLabel: string;         // "12/08" · newly resolved ⇒ "hôm nay"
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

const SEV_ORDER: readonly SignalSeverity[] = ['crit', 'high', 'med', 'low'];
const RESOLVED_TODAY = 'hôm nay';
const RESOLVE_TOAST = 'Đã đánh dấu xử lý';   // canonical line 714

export function SignalList(props: SignalListProps) {
  const [resolvedIds, setResolvedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [logOpen, setLogOpen] = useState(false);
  const showToast = useAhubToast();
  const resolve = useCallback((id: string) => {
    setResolvedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    showToast(RESOLVE_TOAST);
  }, [showToast]);

  const open = props.signals.filter((s) => !resolvedIds.has(s.id));
  const resolvedFromOpen = props.signals.filter((s) => resolvedIds.has(s.id));
  const resolvedSeed = props.resolvedSeed ?? [];
  const resolvedCount = resolvedSeed.length + resolvedFromOpen.length;

  const counts: Record<SignalSeverity, number> = { crit: 0, high: 0, med: 0, low: 0 };
  for (const s of open) counts[s.severity] += 1;

  return (
    <div className="ahub-signals">
      <div className="ahub-signals-summary" aria-label="Số cảnh báo mở theo mức nghiêm trọng">
        {SEV_ORDER.map((sev) => (
          <div key={sev} className="ahub-signals-chip" data-severity={sev}>
            {SEV_LABEL[sev]} {counts[sev]}
          </div>
        ))}
      </div>
      <div className="ahub-signals-list-wrap">
        {open.map((s) => (
          <div key={s.id} className="ahub-signal" data-severity={s.severity}>
            <span className="ahub-signal-dot" aria-hidden="true" />
            <span className="ahub-signal-text">{s.text}</span>
            <span className="ahub-signal-impact">{s.estLabel ?? '—'}</span>
            <button
              type="button"
              className="ahub-signal-resolve"
              data-noprint="1"
              data-id={s.id}
              onClick={() => resolve(s.id)}
            >
              Đã xử
            </button>
          </div>
        ))}
        {open.length === 0 ? (
          <div className="ahub-signals-empty">Không còn cảnh báo mở — tất cả đã xử lý.</div>
        ) : null}
      </div>
      <div className="ahub-signals-log">
        <button
          type="button"
          className="ahub-signals-resolved-toggle"
          onClick={() => setLogOpen((v) => !v)}
          aria-expanded={logOpen}
        >
          <span className="ahub-signals-resolved-caret" data-open={logOpen ? 'true' : 'false'}>
            <MSIcon name="chevron_right" size={16} />
          </span>
          {' '}Đã xử {resolvedCount} mục
        </button>
        {logOpen ? (
          <div className="ahub-signals-resolved">
            {resolvedSeed.map((s) => (
              <div key={s.id} className="ahub-signal-resolved-row" data-severity={s.severity}>
                <span className="ahub-signal-dot" aria-hidden="true" />
                <span className="ahub-signal-resolved-text">{s.text}</span>
                <span className="ahub-signal-date">{s.dateLabel}</span>
              </div>
            ))}
            {resolvedFromOpen.map((s) => (
              <div key={s.id} className="ahub-signal-resolved-row" data-severity={s.severity}>
                <span className="ahub-signal-dot" aria-hidden="true" />
                <span className="ahub-signal-resolved-text">{s.text}</span>
                <span className="ahub-signal-date">{RESOLVED_TODAY}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
