// K-TRAFFIC-V2-γ · 17-col SoT · BRAINSTORM §2 Table B · D387 sole component ownership.
// Adding a column = append to ENRICHMENT_COLUMNS · KHÔNG sửa panel.client render logic.

import type { ReactNode } from 'react';
import type { NormalizedResult } from '@/lib/enrich/provider';
import type { CommissionInfo } from '@/lib/parsers/affiliate-policy';
import { getRegisterLink } from './register-link';

export type ColumnMode = 'both' | 'full-only' | 'compact-only';

export type ColumnKey =
  | 'domain'
  | 'network'
  | 'netPayout'
  | 'minPay'
  | 'advertiser'
  | 'creative'
  | 'visits'
  | 'tc1'
  | 'tc2'
  | 'tc3'
  | 'tc4'
  | 'category'
  | 'search'
  | 'topCountry'
  | 'topKeyword'
  | 'registerLink'
  | 'status';

export interface EnrichmentRow {
  domain: string;
  enrichment: NormalizedResult | null;
  adsAdvertiserCount: number;
  adsCreativeCount: number;
  network: string | null;
  netPayout: string;
  minPay: string;
  commission: CommissionInfo & { rate: string };
  enterprise: boolean;
  subscription: boolean;
  tc1: boolean;
  tc2: boolean;
  tc3: boolean;
  tc4: boolean;
  status: 'READY' | 'WATCH' | 'SKIP';
}

export interface EnrichmentColumn {
  key: ColumnKey;
  label: string;
  /** K-TRAFFIC-V2-HF-γ-03: optional tooltip surfaced in <th> via <abbr title=...>. */
  tooltip?: string;
  mode: ColumnMode;
  render(row: EnrichmentRow): ReactNode;
  widthPx?: number;
  align?: 'left' | 'right' | 'center';
}

export function fmtNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (abs >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (abs >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(Math.round(n));
}

function fallbackDash(v: string | null | undefined): string {
  const s = (v ?? '').toString().trim();
  return s.length > 0 ? s : '—';
}

export const ENRICHMENT_COLUMNS: EnrichmentColumn[] = [
  { key: 'domain', label: 'Domain', mode: 'both', widthPx: 200, align: 'left', render: (row) => row.domain },
  { key: 'network', label: 'Network', mode: 'both', widthPx: 120, render: (row) => fallbackDash(row.network) },
  { key: 'netPayout', label: 'Net Payout', mode: 'both', widthPx: 110, render: (row) => fallbackDash(row.netPayout) },
  { key: 'minPay', label: 'Min Pay', mode: 'both', widthPx: 100, render: (row) => fallbackDash(row.minPay) },
  { key: 'advertiser', label: 'NQC', tooltip: 'data 45 ngày gần nhất', mode: 'both', widthPx: 90, align: 'right', render: (row) => String(row.adsAdvertiserCount ?? 0) },
  { key: 'creative', label: 'CAMPs', tooltip: 'chiến dịch quảng cáo 45 ngày gần nhất', mode: 'both', widthPx: 100, align: 'right', render: (row) => String(row.adsCreativeCount ?? 0) },
  { key: 'visits', label: 'Visits/mo', mode: 'both', widthPx: 100, align: 'right', render: (row) => fmtNumber(row.enrichment?.metrics?.monthlyVisits ?? null) },
  { key: 'tc1', label: 'TC1', mode: 'both', widthPx: 60, align: 'center', render: (row) => (row.tc1 ? '✓' : '—') },
  { key: 'tc2', label: 'TC2', mode: 'both', widthPx: 60, align: 'center', render: (row) => (row.tc2 ? '↑' : '—') },
  { key: 'tc3', label: 'TC3', mode: 'both', widthPx: 60, align: 'center', render: (row) => (row.tc3 ? '✓' : '—') },
  { key: 'tc4', label: 'TC4', mode: 'both', widthPx: 60, align: 'center', render: (row) => (row.tc4 ? '✓' : '—') },
  { key: 'category', label: 'Category', mode: 'full-only', widthPx: 130, render: (row) => fallbackDash(row.enrichment?.metrics?.category ?? null) },
  { key: 'search', label: 'Search', mode: 'full-only', widthPx: 80, align: 'right', render: (row) => {
      const so = row.enrichment?.sources?.searchOrganic;
      return so == null || !Number.isFinite(so) ? '—' : (so * 100).toFixed(1) + '%';
    } },
  { key: 'topCountry', label: 'Top 3 country', mode: 'full-only', widthPx: 140, render: (row) =>
      (row.enrichment?.extended?.topCountries ?? []).slice(0, 3).map((c) => c.code).join(' · ') || '—' },
  { key: 'topKeyword', label: 'Top 3 keyword', mode: 'full-only', widthPx: 200, render: (row) =>
      (row.enrichment?.extended?.topKeywords ?? []).slice(0, 3).map((k) => k.keyword).join(' · ') || '—' },
  { key: 'registerLink', label: 'Register', mode: 'both', widthPx: 110, render: (row) => {
      const url = getRegisterLink(row.network, row.domain);
      return url.length > 0 ? url : '—';
    } },
  { key: 'status', label: 'Status', mode: 'full-only', widthPx: 90, align: 'center', render: (row) => row.status },
];

// Compile-time invariant: ENRICHMENT_COLUMNS must contain exactly 17 items.
// If this becomes 16 or 18, `count === 17` guard test flips red — same source, same law.
export const ENRICHMENT_COLUMN_COUNT = 17;
