'use client';

// Analytics Hub · Phase B · Explain Dialog.
// D19 · nút "?" cạnh phải tiêu đề Net Profit tab. FIX-W3 focus trap +
// Escape close + return focus. MDX content imported inside the client
// boundary so `@mdx-js/react` React Context runs on client only (prod
// build error `createContext is not a function` in RSC otherwise).

import { useEffect, useRef, useState } from 'react';
import ExplainContent from '@/content/explain/net-profit.mdx';

export default function ExplainButton() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const dlg = dialogRef.current;
    if (!dlg) return;

    // Focus first focusable element in dialog on mount.
    const focusables = dlg.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    );
    const first = focusables[0] ?? dlg;
    first.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === 'Tab' && focusables.length > 0) {
        const active = document.activeElement as HTMLElement | null;
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && active === focusables[0]) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          focusables[0].focus();
        }
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) {
      // Return focus to trigger on close.
      triggerRef.current?.focus();
    }
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Giải thích Net Profit"
        title="Giải thích Net Profit"
        className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-full border border-dash-border bg-dash-panel text-dash-ink hover:bg-dash-panel-alt focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent"
      >
        ?
      </button>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="explain-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="max-w-2xl w-full max-h-[85vh] overflow-y-auto rounded-xl border border-dash-border bg-dash-panel shadow-xl focus:outline-none"
          >
            <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-dash-border bg-dash-panel px-5 py-3">
              <h2 id="explain-title" className="text-base font-semibold text-dash-ink-strong">Giải thích Net Profit</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng"
                className="min-w-[36px] min-h-[36px] rounded-md text-dash-muted hover:text-dash-ink-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent"
              >
                ✕
              </button>
            </div>
            <div className="prose prose-sm max-w-none px-5 py-4 text-dash-ink">
              <ExplainContent />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
