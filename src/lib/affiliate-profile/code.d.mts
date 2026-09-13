// K-AFFPROFILE-MODEL M2 · types for code.mjs (D309 sidecar pattern · D436 update)
export declare function nameFormOf(fullName: string): string;
export declare function buildPrefixCandidates(fullName: string, maxWide?: number): string[];
export declare function prefixForOwner(args: {
  fullName: string;
  ownerUserId: number;
  existing: Array<{ profileCode: string; ownerUserId: number; fullName: string }>;
}): string;
export declare function extractPrefix(code: string): string | null;
export declare function extractSeq(code: string): number;
export declare function generateProfileCode(args: {
  fullName: string;
  ownerUserId: number;
  existing: Array<{ profileCode: string; ownerUserId: number; fullName: string }>;
}): string;
