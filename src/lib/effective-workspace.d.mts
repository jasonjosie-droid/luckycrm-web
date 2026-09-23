// TS type sidecar cho effective-workspace.mjs. Canonical logic ở .mjs
// (lý do: tests Node ESM không bundle TS — xem header .mjs).
// `.d.mts` cho phép TS import dù `tsconfig.json` để `allowJs: false`.

export type EffectiveWorkspaceMembership = {
  workspace: { id: number; slug: string };
  role: string;
  isDefault: boolean;
};

export type EffectiveWorkspaceInputs = {
  isElevated: boolean;
  cookieWsId: number | null;
  memberships: ReadonlyArray<EffectiveWorkspaceMembership>;
  hiddenSlug: string;
};

export type EffectiveWorkspaceResult = {
  wsId: number | null;
  wsRole: string | null;
};

export function pickEffectiveWorkspace(
  inputs: EffectiveWorkspaceInputs,
): EffectiveWorkspaceResult;
