// K-MONEY-HF-δ-2 · HF-1 · pure money formatters · SERVER-SAFE (NO 'use client').
//
// Homed in src/lib per ARCH §5 (nhà chung: logic thuần, không I/O). These were
// previously defined in the 'use client' DeltaBreakdownBars.tsx, which turned them
// into CLIENT references — and src/app/(dash)/analytics-hub/page.tsx (an RSC/server
// component) invokes ahubSignedMoney() to build the S2 `verdictSummary` prop. Next
// forbids calling a client function from the server, so /analytics-hub threw during
// RSC flight serialization at request time ("Attempted to call ahubSignedMoney() from
// the server but ahubSignedMoney is on the client"). force-dynamic hid it from build
// (ARCH §5 landmine). Moving the pure fns to a server-safe module lets both the RSC
// page and the client sections import them.
//
// canonical money() line 687 · signedMoney() line 695 · U+2212 minus · en-US grouping · no decimals.

export function ahubMoney(v: number): string {
  if (!Number.isFinite(v)) return '—';
  return (v < 0 ? '−' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
}

export function ahubSignedMoney(v: number): string {
  return (v >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
}
