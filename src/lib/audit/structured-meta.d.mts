// K-MONEY-GRAIN · kỳ 4 · α · K-AUDIT-META-V2 writer · sidecar type declarations.

import type { Session } from '../auth';

export type AuditMetaKind =
  | 'PROFILE'
  | 'ACCOUNT'
  | 'PARTICIPATION'
  | 'NETWORK_ACCOUNT'
  | 'OFFER'
  | 'REFLINK'
  | 'COMMISSION'
  | 'TOPUP'
  | 'CASH';

export type AuditDelta = {
  readonly field: string;
  readonly before: unknown;
  readonly after: unknown;
};

export type StructuredAuditMeta = {
  readonly kind: AuditMetaKind;
  readonly before?: Record<string, unknown> | null;
  readonly after?: Record<string, unknown> | null;
  readonly delta?: ReadonlyArray<AuditDelta>;
  readonly extras?: Record<string, unknown>;
};

export type StructuredAuditEntry = {
  readonly action: string;
  readonly target?: string;
  readonly targetId?: string | number | null;
  readonly meta: StructuredAuditMeta;
  readonly ip?: string | null;
};

export declare function emitStructuredAudit(
  session: Session | null | undefined,
  entry: StructuredAuditEntry,
  tx?: unknown,
): Promise<void>;

// `computeDelta` type declaration lives in `./delta.d.mts` · consumers import
// it from `@/lib/audit/delta` directly.
