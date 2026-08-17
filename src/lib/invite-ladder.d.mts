import type { RoleLadder } from './role-rank.mjs';

export const INVITE_LADDER_ROLES: readonly ['FOUNDER', 'LEADER', 'STAFF'];

export function canInviteRole(inviterRole: string, targetRole: string): boolean;

export function allowedInviteTargets(inviterRole: string): RoleLadder[];
