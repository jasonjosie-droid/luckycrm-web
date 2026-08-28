// Type sidecar for period-decision.mjs (luật 8e · sibling of .mjs).

export type CloseBookSource = 'manual' | 'auto' | null | undefined;

export type CloseBookPeriodInput = {
  closeBookSource?: CloseBookSource;
  opaque?: boolean;
  workspaceId?: number | null;
};

export type CloseBookPeriodAction = 'lock' | 'unlock' | null;

export function decideCloseBookPeriodAction(input: CloseBookPeriodInput): CloseBookPeriodAction;

// §CHOT-SO-SERVER · D288 (2026-08-28) — records path union.
// `manual-reopen` là literal MỚI, CHỈ đi qua envelope.closeBookRecords[] —
// items path GIỮ union 'manual' | 'auto' | null (contract cũ · F3 §6-CHAM).
export type CloseBookRecordSource = 'manual' | 'auto' | 'manual-reopen' | null | undefined;

export type CloseBookReopenInput = {
  source?: CloseBookRecordSource;
  opaque?: boolean;
  workspaceId?: number | null;
};

export type CloseBookReopenAction = 'unlock-request' | null;

export function decideCloseBookReopen(input: CloseBookReopenInput): CloseBookReopenAction;
