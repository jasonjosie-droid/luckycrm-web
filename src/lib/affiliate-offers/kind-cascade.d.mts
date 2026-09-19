// K-MONEY-GRAIN · kỳ 4 · α · HF-Bug1 kind cascade · sidecar type declarations.

export type CascadeOutcome = 'noop' | 'cleared' | 'same-provider' | 'flipped';

export type CascadeFlippedRow = {
  readonly accountId: number;
  readonly from: string;
  readonly to: string;
  readonly profileId: number;
};

export type CascadeResult = {
  readonly cascade: CascadeOutcome;
  readonly flipped: ReadonlyArray<CascadeFlippedRow>;
};

export type CascadeInput = {
  readonly offerId: number;
  readonly oldNetwork: string | null | undefined;
  readonly newNetwork: string | null | undefined;
  readonly projectCode: string | null | undefined;
  /** REQUIRED Prisma transaction client · caller wraps this call in
   * `prisma.$transaction(async (tx) => cascadeNetworkKindOnOfferChange({...,tx}))`. */
  readonly tx: unknown;
};

export declare function cascadeNetworkKindOnOfferChange(
  input: CascadeInput,
): Promise<CascadeResult>;
