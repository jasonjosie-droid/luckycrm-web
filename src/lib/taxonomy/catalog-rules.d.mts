// K7a-v2 · V4 · sidecar type declarations cho catalog-rules.mjs (luật 8d + 8e).
// K5a · D125a · thêm `renameCascade` field + `cascadeByValue` decision + `byValueCascadeOf`.

export type ParentKindMap = Readonly<Record<string, string>>;

export type RenameCascade = 'byValue' | 'reject';

export interface RefConfig {
  readonly model: string;
  readonly column: string;
  readonly byValue: boolean;
  readonly renameCascade?: RenameCascade;
}

export type ReferencedByMap = Readonly<Record<string, ReadonlyArray<RefConfig>>>;

export const PARENT_KIND: ParentKindMap;
export const REFERENCED_BY: ReferencedByMap;

export function parentKindOf(kind: string): string | null;
export function refConfigOf(kind: string): ReadonlyArray<RefConfig>;
export function childKindsOf(parentKind: string): string[];
export function byValueCascadeOf(kind: string): RefConfig | null;

export type Decision =
  | {
      ok: true;
      softDelete?: boolean;
      cascadeChild?: boolean;
      cascadeByValue?: boolean;
      childCount?: number;
      refCount?: number;
      referencedBy?: number;
    }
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
