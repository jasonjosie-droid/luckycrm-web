// Type sidecar for period-decision.mjs (luật 8e · sibling of .mjs).

export type CloseBookSource = 'manual' | 'auto' | null | undefined;

export type CloseBookPeriodInput = {
  closeBookSource?: CloseBookSource;
  opaque?: boolean;
  workspaceId?: number | null;
};

export type CloseBookPeriodAction = 'lock' | 'unlock' | null;

export function decideCloseBookPeriodAction(input: CloseBookPeriodInput): CloseBookPeriodAction;
