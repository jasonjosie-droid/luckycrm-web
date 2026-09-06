// K-ADS-SCANNER-UX-EXTRACT · CP-2 · pure helpers (moved from AdsScannerClient.tsx monolith).
// Behavior-preserve: identical logic + return values. LS_SCAN_CONFIG import from ./types.

import { LS_SCAN_CONFIG, type AdCreative, type AdvertiserAgg, type DomainAgg, type ScanConfig, type View } from './types';

export function loadScanPresets(): Record<string, ScanConfig> {
  try { const s = localStorage.getItem(LS_SCAN_CONFIG); return s ? JSON.parse(s) : {}; } catch { return {}; }
}

export function saveScanPresets(m: Record<string, ScanConfig>) {
  try { localStorage.setItem(LS_SCAN_CONFIG, JSON.stringify(m)); } catch { /* noop */ }
}

export function getViewData(view: View, ads: AdCreative[], d: DomainAgg[], a: AdvertiserAgg[]) {
  if (view === 'ads') return ads;
  if (view === 'domains') return d;
  if (view === 'advertisers') return a;
  return [];
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatTraffic(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return String(v);
}

export function matchTrafficFilter(v: number | null | undefined, filter: string): boolean {
  if (filter === '') return true;
  if (filter === 'none') return v == null;
  if (v == null) return false;
  if (filter === '1m') return v >= 1_000_000;
  if (filter === '100k') return v >= 100_000;
  if (filter === '10k') return v >= 10_000;
  if (filter === 'lt10k') return v < 10_000;
  return true;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
