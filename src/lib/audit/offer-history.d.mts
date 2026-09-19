// K-AOD-ε · 2026-09-14 · Type sidecar for offer-history.mjs
// D309 sidecar law · no sibling .ts

export type Truc = 'overview' | 'profile' | 'ads' | 'commission' | 'cashflow' | null;

export const TRUC_LABELS: Readonly<{
  overview: 'Tổng quan';
  profile: 'Hồ sơ';
  ads: 'Quảng cáo';
  commission: 'Hoa hồng';
  cashflow: 'Dòng tiền';
}>;

export const TRUC_ICONS: Readonly<{
  overview: 'dashboard';
  profile: 'contact_page';
  ads: 'campaign';
  commission: 'workspace_premium';
  cashflow: 'account_balance_wallet';
}>;

export const TRUC_HUES: Readonly<{
  overview: 'zinc';
  profile: 'cyan';
  ads: 'orange';
  commission: 'violet';
  cashflow: 'emerald';
}>;

export type AuditRowInput = {
  action: string;
  metaJson?: string | null;
  target?: string | null;
  targetId?: string | null;
};

export type StructuredAuditDelta = {
  field: string;
  before: unknown;
  after: unknown;
};

export type ClassifiedRow = {
  trục: Truc;
  trucLabel: string | null;
  trucIcon: string | null;
  trucHue: string | null;
  target: string | null;
  changeFrom: string | null;
  changeTo: string | null;
  deltaUsd: number | null;
  /** K-APP-α (Q-84-08 · D104): true when action starts with ACCOUNT.PASSWORD_ or
   * AFFILIATE_NETWORK_ACCOUNT.PASSWORD_ · caller renders target/change as `•••`. */
  passwordMasked: boolean;
  /** K-MONEY-GRAIN · kỳ 4 · α · K-AUDIT-META-V2 · structured meta shape for
   * downstream renderers. `structuredKind` non-null ⇒ row emitted via
   * `emitStructuredAudit` (V2 writer); null ⇒ legacy freeform row.
   * Consumers may render structured delta[]/before/after when kind is set,
   * or fall back to changeFrom/changeTo. */
  structuredKind: string | null;
  structuredDelta: ReadonlyArray<StructuredAuditDelta>;
  structuredBefore: Record<string, unknown> | null;
  structuredAfter: Record<string, unknown> | null;
};

export function classifyAuditRow(row: AuditRowInput): ClassifiedRow;
export function isPasswordMaskedAction(action: string): boolean;
