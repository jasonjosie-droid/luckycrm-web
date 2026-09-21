'use client';

// K-MONEY-HF-δ-2 · group C · δ.13 · Analytics Hub v8 toast singleton.
// Canonical Analytics-Hub-v8-canonical.dc.html line 33-35 (render) + line 701 (showToast):
//   showToast(msg){ clearTimeout(this._tt); this.setState({toast:msg}); this._tt=setTimeout(()=>this.setState({toast:null}),2400); }
// Route-local on purpose — src/components/toast/InlineToast is 1500 ms + semantic stripes and
// keys on Date.now(); v8 needs a 2400 ms plain slate toast with no nondeterministic keys.
//
// Mount: <AhubToastProvider> wraps the .ahub-root children (AnalyticsHubShell). The toast
// element renders FIRST inside the provider so DOM order matches canonical (toast → header).
// Consumers: PeriodPicker (custom → 'Chọn khoảng tùy chỉnh: date-picker mở ở bản build'),
// SignalList resolve ('Đã đánh dấu xử lý' · S7 owner wires), any deep-link stub.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export const AHUB_TOAST_MS = 2400;

type ShowToast = (msg: string) => void;

const AhubToastContext = createContext<ShowToast>(() => {});

export function AhubToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback<ShowToast>((next) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg(next);
    timer.current = setTimeout(() => setMsg(null), AHUB_TOAST_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <AhubToastContext.Provider value={showToast}>
      {msg ? (
        <div className="ahub-toast" data-noprint="1" role="status" aria-live="polite">
          {msg}
        </div>
      ) : null}
      {children}
    </AhubToastContext.Provider>
  );
}

/** Returns showToast(msg). Outside a provider it is a no-op (safe in tests / partial renders). */
export function useAhubToast(): ShowToast {
  return useContext(AhubToastContext);
}
