// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · D309 sidecar type declarations.
// K-MONEY-GRAIN · kỳ 4 · α · HF-Bug1 taxonomy priority (added
// `affiliateNetwork` to `selfHostedOffer` shape).

export type AccountForResolver = {
  readonly networkKey: string;
  readonly selfHostedOfferId: number | null;
  readonly selfHostedOffer?: {
    readonly projectCode?: string | null;
    readonly affiliateNetwork?: string | null;
  } | null;
};

export type ResolvedGroup<T> = {
  readonly networkKey: string;
  readonly displayName: string;
  readonly hueSlug: string;
  readonly iconInitials: string;
  readonly accounts: ReadonlyArray<T & AccountForResolver>;
};

export declare function resolveNetworkName(account: AccountForResolver): string;
export declare function resolveNetworkHue(account: AccountForResolver): string;
export declare function resolveNetworkIconInitials(account: AccountForResolver): string;
export declare function groupAccountsByResolvedNetwork<T>(
  accounts: ReadonlyArray<T & AccountForResolver>,
): Array<ResolvedGroup<T>>;
