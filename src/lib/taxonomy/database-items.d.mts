// K7a-v2 · FIX-1 · sidecar type declarations cho database-items.mjs (luật 8d + 8e).

export type DatabaseItem = {
  readonly id: string;
  readonly label: string;
  readonly kind: string;
  readonly parentValue: string | null;
  readonly warningNote?: string;
};

export type SingleLevelKindMeta = {
  readonly kind: string;
  readonly label: string;
  readonly warningNote?: string;
};

export type BranchedKindMeta = {
  readonly kind: string;
  readonly label: string;
};

export type AccountTypeItemMeta = {
  readonly kind: 'ACCOUNT_TYPE';
  readonly label: string;
  readonly warningNote: string;
};

export const SINGLE_LEVEL_KINDS: ReadonlyArray<SingleLevelKindMeta>;
export const ACCOUNT_TYPE_ITEM: AccountTypeItemMeta;
export const BRANCHED_KINDS: ReadonlyArray<BranchedKindMeta>;

export function buildDatabaseItems(activeNicheMajors: ReadonlyArray<string>): DatabaseItem[];
