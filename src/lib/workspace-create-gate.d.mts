export type CanOpenInput = {
  isElevated: boolean;
  hasFounderMembership: boolean;
  unopenedNewWsInviteId: number | null;
  inviteCode?: string | null;
};

export type CanOpenResult =
  | { ok: true; reason: 'system' | 'founder-membership' | 'new-ws-invite'; inviteCode?: string | null }
  | { ok: false; reason: 'no-gate' };

export function canOpenOwnWorkspace(input: CanOpenInput | null | undefined): CanOpenResult | false;
