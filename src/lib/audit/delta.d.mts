// K-MONEY-GRAIN · kỳ 4 · α · pure delta helper · sidecar type declarations.

export type AuditDelta = {
  readonly field: string;
  readonly before: unknown;
  readonly after: unknown;
};

export declare function computeDelta<T extends Record<string, unknown>>(
  before: T | null | undefined,
  after: T | null | undefined,
  fields?: ReadonlyArray<keyof T>,
): AuditDelta[];

export declare function normalizeValue(v: unknown): unknown;
