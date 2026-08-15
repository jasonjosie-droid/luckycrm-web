export const ROLES_LADDER: readonly ['FOUNDER', 'LEADER', 'STAFF'];
export type RoleLadder = (typeof ROLES_LADDER)[number];
export const ROLE_RANK: Readonly<{ SYSTEM: 9; FOUNDER: 5; LEADER: 3; STAFF: 1 }>;
export function hasAtLeastRank(role: string, min: RoleLadder | 'SYSTEM'): boolean;
