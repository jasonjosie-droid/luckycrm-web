// K-ADS-SCANNER-HF-α · CP-1 · D364.
// LKCRM canonical ephemeral feedback — inline toast local to the nearest
// positioned parent (main body). Never viewport-fixed. 3s auto-dismiss.
// Semantic type triple (ok / warn / error) with --status-*-fg left-stripe.
'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/shell/icons';

export type ToastType = 'ok' | 'warn' | 'error';

type ToastState = { msg: string; type: ToastType; key: number } | null;

type ToastCtx = { show: (msg: string, type?: ToastType) => void };

const InlineToastContext = createContext<ToastCtx | null>(null);

export function InlineToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((msg: string, type: ToastType = 'ok') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ msg, type, key: Date.now() });
    timerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  // Wrap in a positioned div so the toast auto-anchors to this subtree instead
  // of falling back to <body> (viewport-fixed) — enforces D364 GUARD "local to
  // main body" by component construction rather than consumer discipline.
  return (
    <InlineToastContext.Provider value={{ show }}>
      <div style={{ position: 'relative' }}>
        {children}
        {toast && (
          <InlineToastView
            key={toast.key}
            msg={toast.msg}
            type={toast.type}
            onDismiss={() => setToast(null)}
          />
        )}
      </div>
    </InlineToastContext.Provider>
  );
}

export function useInlineToast(): ToastCtx {
  const ctx = useContext(InlineToastContext);
  if (!ctx) {
    throw new Error('useInlineToast must be used inside <InlineToastProvider>');
  }
  return ctx;
}

// Icon registry lacks 'error' slug (icons.tsx IconName union); 'cancel' is the
// closest semantic X-in-circle already present.
const ICON_BY_TYPE: Record<ToastType, IconName> = {
  ok: 'check_circle',
  warn: 'warning',
  error: 'cancel',
};

// Literal className strings (NOT `border-l-status-${slot}-fg` template) so the
// Tailwind extractor emits every variant — same contract as globals.css §K5c.
const STRIPE_BY_TYPE: Record<ToastType, string> = {
  ok: 'border-l-status-good-fg',
  warn: 'border-l-status-warn-fg',
  error: 'border-l-status-bad-fg',
};

// Static className built by string concatenation (NOT a template literal with
// `${}`) so K-DS G-24c template-ternary guard stays green — extractor sees
// literal strings and the stripe swap picks from the lookup above.
const TOAST_STATIC_CLASSES =
  'lp-toast-anim absolute bottom-4 left-1/2 -translate-x-1/2 z-toast ' +
  'flex items-center gap-2 px-4 py-2 rounded-box ' +
  'bg-surface-panel border border-decorative border-l-4 shadow-panel ' +
  'pointer-events-auto text-sm';

function InlineToastView({
  msg,
  type,
  onDismiss,
}: {
  msg: string;
  type: ToastType;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={TOAST_STATIC_CLASSES + ' ' + STRIPE_BY_TYPE[type]}
    >
      <Icon name={ICON_BY_TYPE[type]} size={16} aria-hidden={true} />
      <span>{msg}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Đóng"
        className="ml-2 opacity-40 hover:opacity-100"
      >
        <Icon name="close" size={14} aria-hidden={true} />
      </button>
    </div>
  );
}
