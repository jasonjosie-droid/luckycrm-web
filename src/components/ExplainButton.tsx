'use client';

// C7 (2026-08-06 · money-hotfix) · ExplainButton dùng chung, prop `topic` chọn MDX.
// Bê pattern focus-trap/Escape/return-focus từ analytics-hub/net-profit/_components/
// ExplainButton.tsx — KHÔNG viết lại logic a11y, chỉ mở rộng để nhận topic.
//
// [HARD] File này `'use client'` (dòng đầu) vì @mdx-js/react runtime dùng
//    createContext — import .mdx từ RSC boundary sẽ throw `createContext is not
//    a function` khi prod build (case Analytics Hub Phase B FD7 hotfix cb7c381).
// [HARD] STATIC import map — KHÔNG `await import()`. tsc không bắt được lỗi dynamic
//    import runtime; static giữ bundle tự trace được (dù LKCRM đã gỡ standalone
//    2026-08-06, luật này vẫn giữ để phòng bật lại + phòng SW MV3 rule).

import { useEffect, useRef, useState } from 'react';
import BillingCanonContent from '@/content/explain/billing-canon.mdx';
import NetProfitContent from '@/content/explain/net-profit.mdx';
import { Icon } from '@/components/shell/icons';

type Topic = 'billing-canon' | 'net-profit';

const CONTENT_MAP: Record<Topic, { title: string; Component: React.ComponentType }> = {
  'billing-canon': { title: 'Giải thích chỉ số tiền', Component: BillingCanonContent },
  'net-profit':    { title: 'Giải thích Net Profit',   Component: NetProfitContent },
};

// K-AOD-α (2026-09-13 · D398 spec:63 · D432): `variant='pill'` renders the
// trigger as the spec 32px circle with a Material Symbols `question_mark` glyph
// child + `title="Giải thích chỉ số"` (spec-exact text · A88 asserts this title
// literal). Default 'legacy' preserves the existing 36px trigger seen everywhere
// else in the app — zero visual change for /dashboard + analytics-hub call
// sites. Panel body (content + close button) is identical across variants.
export default function ExplainButton({ topic = 'billing-canon', variant = 'legacy' }: { topic?: Topic; variant?: 'legacy' | 'pill' }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const { title, Component } = CONTENT_MAP[topic];
  // Spec:63 tooltip is "Giải thích chỉ số" (no "tiền" suffix) · A88 asserts
  // the literal attribute value. Panel h2 keeps the CONTENT_MAP title for
  // dialog context.
  const triggerTitle = variant === 'pill' ? 'Giải thích chỉ số' : title;

  useEffect(() => {
    if (!open) return;
    const dlg = dialogRef.current;
    if (!dlg) return;
    const focusables = dlg.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    );
    const first = focusables[0] ?? dlg;
    first.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
      else if (e.key === 'Tab' && focusables.length > 0) {
        const active = document.activeElement as HTMLElement | null;
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && active === focusables[0]) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && active === last) { e.preventDefault(); focusables[0].focus(); }
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) triggerRef.current?.focus();
  }, [open]);

  return (
    <>
      {variant === 'pill' ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={triggerTitle}
          title={triggerTitle}
          className="aod-explain"
        >
          <span className="aod-explain__icon" aria-hidden="true">question_mark</span>
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={triggerTitle}
          title={triggerTitle}
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-full border border-decorative bg-surface-panel text-primary hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          ?
        </button>
      )}
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="explain-title"
          className="fixed inset-0 z-modal flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="max-w-2xl w-full max-h-[85vh] overflow-y-auto rounded-box border border-decorative bg-surface-panel focus:outline-none"
            style={{ boxShadow: 'var(--shadow-panel)' }}
          >
            <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-decorative bg-surface-panel px-5 py-3">
              <h2 id="explain-title" className="text-base font-semibold text-primary">{title}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng"
                className="min-w-[36px] min-h-[36px] rounded-md text-secondary hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus inline-flex items-center justify-center"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="prose prose-sm max-w-none px-5 py-4 text-primary">
              <Component />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
