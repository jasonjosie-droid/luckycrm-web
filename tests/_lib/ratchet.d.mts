// Type sidecar for ratchet.mjs · luật 8e (ARCH §5). Runtime unchanged.

export function loadBaselineWithContent(path: string): Map<string, string | null>;
export function loadBaseline(path: string): Set<string>;

export interface RatchetDelta {
  readonly newHits: string[];
  readonly fixed: string[];
}
export function ratchet(hits: Set<string>, baseline: Set<string>): RatchetDelta;

export function readEntryContent(entry: string, rootDir: string): string;

export interface WriteBaselineOpts {
  readonly rootDir: string;
  readonly getContent?: (entry: string) => string;
}
export function writeBaseline(
  path: string,
  hits: Set<string>,
  comment: string,
  opts: WriteBaselineOpts,
): number;
