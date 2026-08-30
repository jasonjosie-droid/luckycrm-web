'use client';

import { ReactNode } from 'react';

// K5b V1 · Status pill (rounded-full) per D316 clause 5.
// Reuses status tint tokens (bg-status-*-bg + text-status-*-fg) mapped in tailwind.config.ts.
// Neutral tone uses surface-sunken + text-secondary (no status color).

export type StatusTone = 'good' | 'bad' | 'warn' | 'info' | 'neutral';

const TONE_CLASSES: Record<StatusTone, string> = {
  good:    'bg-status-good-bg text-status-good-fg',
  bad:     'bg-status-bad-bg text-status-bad-fg',
  warn:    'bg-status-warn-bg text-status-warn-fg',
  info:    'bg-status-info-bg text-status-info-fg',
  neutral: 'bg-surface-sunken text-secondary',
};

type Props = {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
};

export default function StatusPill({ tone = 'neutral', children, className }: Props) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${TONE_CLASSES[tone]} ${className ?? ''}`}
    >
      {children}
    </span>
  );
}
