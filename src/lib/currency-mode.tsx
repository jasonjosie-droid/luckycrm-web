'use client';

// AU3 (2026-08-02) · Currency mode toggle — Native / USD.
//
// Controls display of money values across dashboard, accounts list, account detail.
// - native (default): show account's own currency (KRW, USD, VND, ...) using native columns
// - usd:              show USD-frozen columns (Wise rate at sync time) — cross-currency comparable
//
// When mode=usd and USD value missing (Wise fetch failed at sync), falls back to native
// with a muted marker so ops still see something. Persisted in localStorage.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type CurrencyMode = 'native' | 'usd';

const LS_KEY = 'lp-currency-mode';

type Ctx = {
  mode: CurrencyMode;
  setMode: (m: CurrencyMode) => void;
  hydrated: boolean; // true after localStorage read completes (avoid SSR flash)
};

const CurrencyModeContext = createContext<Ctx>({
  mode: 'native',
  setMode: () => {},
  hydrated: false,
});

export function CurrencyModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<CurrencyMode>('native');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LS_KEY);
      if (saved === 'usd' || saved === 'native') setModeState(saved);
    } catch { /* localStorage blocked */ }
    setHydrated(true);
  }, []);

  function setMode(m: CurrencyMode) {
    setModeState(m);
    try { localStorage.setItem(LS_KEY, m); } catch { /* ignore */ }
  }

  return (
    <CurrencyModeContext.Provider value={{ mode, setMode, hydrated }}>
      {children}
    </CurrencyModeContext.Provider>
  );
}

export function useCurrencyMode(): Ctx {
  return useContext(CurrencyModeContext);
}
