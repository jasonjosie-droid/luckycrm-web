// K7a-v2 · V4 · sidecar type declarations cho catalog-rules.mjs (luật 8d + 8e).

export type ParentKindMap = Readonly<Record<string, string>>;

export interface RefConfig {
  readonly model: string;
  readonly column: string;
  readonly byValue: boolean;
}

export type ReferencedByMap = Readonly<Record<string, ReadonlyArray<RefConfig>>>;

export const PARENT_KIND: ParentKindMap;
export const REFERENCED_BY: ReferencedByMap;

export function parentKindOf(kind: string): string | null;
export function refConfigOf(kind: string): ReadonlyArray<RefConfig>;
export function childKindsOf(parentKind: string): string[];

export type Decision =
  | { ok: true; softDelete?: boolean; cascade?: boolean; childCount?: number; referencedBy?: number }
  | { ok: false; reason: string; hint?: string; referencedBy?: number };

export function decideCreate(args: {
  kind: string;
  parentValue: string | null;
  parentExists: boolean;
  parentActive: boolean;
}): Decision;

export function decideRenameValue(args: {
  kind: string;
  isParent: boolean;
  refCount: number;
  childCount: number;
  changed: boolean;
}): Decision;

export function decideDelete(args: { refCount: number; childCount: number }): Decision;
