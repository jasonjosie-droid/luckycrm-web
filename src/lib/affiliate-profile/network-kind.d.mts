// K-AFFPROFILE-MODEL M1 · types for network-kind.mjs (D309 sidecar pattern)
export type NetworkKind = 'MARKETPLACE' | 'SELF_HOSTED';
export declare const MARKETPLACE: 'MARKETPLACE';
export declare const SELF_HOSTED: 'SELF_HOSTED';
export declare const NETWORK_KIND: Readonly<Record<string, NetworkKind>>;
export declare function classifyNetwork(networkKey: string): NetworkKind;
export declare function isMarketplace(networkKey: string): boolean;
export declare function isSelfHosted(networkKey: string): boolean;
export declare function knownNetworkKeys(): readonly string[];
