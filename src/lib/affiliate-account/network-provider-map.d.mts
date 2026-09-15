// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · D309 sidecar type declarations.
// Consumers: γ NetworkTablist · writer guard · resolveNetworkName.

export type NetworkProviderEntry = {
  readonly displayName: string;
  readonly hueSlug: string;
  readonly iconInitials: string;
};

export declare const NETWORK_PROVIDER_MAP: Readonly<Record<string, NetworkProviderEntry>>;
export declare const PROJECT_CODE_PREFIX_TO_PROVIDER: Readonly<Record<string, string>>;

export declare function deriveNetworkFromProjectCode(projectCode: string | null | undefined): string;
export declare function deriveNetworkKeyFromProjectCode(projectCode: string | null | undefined): string;
export declare function isKnownNetworkKey(key: unknown): boolean;
export declare function hueSlugForNetworkKey(networkKey: string | null | undefined): string;
export declare function iconInitialsForNetworkKey(networkKey: string | null | undefined): string;
