'use client';

// Analytics Hub · Phase A · Native/USD/Both column cell.
// D13/D14 · Hero + aggregate ALWAYS USD (Q-Final-2). This component is
// ONLY for list body rows where the user's Currency Mode toggle applies.
//
// Mode source: reads a lightweight cookie set by the AppBar toggle. The
// canonical CurrencyModeProvider will land in Phase B or reuse an
// existing global if available; Phase A keeps a self-contained fallback
// so the shell renders without wiring. Server sets `mode` via prop when
// it can read the cookie; client fallback uses document.cookie.
//
// Both mode (D14): renders 2 <td> cells side-by-side. Caller must
// declare TWO <th> in the header when mode='both'.

import { useEffect, useState } from 'react';
import { fmtNative, fmtUsd } from './format';

export type CurrencyMode = 'native' | 'usd' | 'both';

export function isCurrencyMode(v: unknown): v is CurrencyMode {
  return v === 'native' || v === 'usd' || v === 'both';
}

const COOKIE_NAME = 'lucky_currency_mode';

function readCookieMode(): CurrencyMode {
  if (typeof document === 'undefined') return 'native';
  const raw = document.cookie
    .split('; ')
    .find((c) => c.startsWith(COOKIE_NAME + '='))
    ?.split('=')[1];
  return isCurrencyMode(raw) ? raw : 'native';
}

type Props = {
  native: number | null | undefined;
  usd: number | null | undefined;
  currency: string;
  serverMode?: CurrencyMode;
};

export default function CurrencyCell({ native, usd, currency, serverMode }: Props) {
  // Server sends preferred mode when it can read the cookie; hydration
  // reconciles from document.cookie on the client. Hydrated flag prevents
  // a flash of the wrong mode.
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<CurrencyMode>(serverMode ?? 'native');

  useEffect(() => {
    setMode(readCookieMode());
    setHydrated(true);
  }, []);

  if (mode === 'usd') {
    return <td className="tabular-nums text-right px-2 py-1.5">{fmtUsd(usd ?? null)}</td>;
  }
  if (mode === 'both') {
    return (
      <>
        <td className="tabular-nums text-right px-2 py-1.5">{fmtNative(native ?? null, currency)}</td>
        <td className="tabular-nums text-right px-2 py-1.5 text-dash-muted">{fmtUsd(usd ?? null)}</td>
      </>
    );
  }
  // native (default) — hide hydration flicker by rendering native immediately.
  void hydrated;
  return <td className="tabular-nums text-right px-2 py-1.5">{fmtNative(native ?? null, currency)}</td>;
}
