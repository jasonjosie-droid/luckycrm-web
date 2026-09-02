// Type sidecar for oklch.mjs · luật 8e (ARCH §5). Runtime unchanged.

export interface OKLCH {
  readonly L: number;
  readonly C: number;
  readonly H: number;
}
export function hexToOKLCH(hex: string): OKLCH;
export function compositeOnPaper(overHex: string, alpha: number, underHex?: string): string;
export function luminanceSRGB(hex: string): number;
export function contrastRatio(hexA: string, hexB: string): number;
export function channelDistanceSRGB(hexA: string, hexB: string): number;
export function hueDistanceOKLCH(hexA: string, hexB: string): number;
