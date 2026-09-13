// K-AFFPROFILE-MODEL M1 · types for offer-code.mjs (D309 sidecar pattern)
export declare function rootLabelOf(rootDomain: string): string;
export declare function buildOfferPrefixCandidates(rootDomain: string): string[];
export declare function resolveOfferCode(args: {
  rootDomain: string;
  existing: Array<{ rootDomain: string; code: string }>;
}): { code: string; isNew: boolean };
export declare function composeParticipationCode(offerCode: string, profileCode: string): string;
export declare function composeRefLinkCode(participationCode: string, seq: number): string;
