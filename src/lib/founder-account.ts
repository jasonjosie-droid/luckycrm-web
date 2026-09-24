// D474 (K-WHITEWASH HF-1): "only the owner may modify or disable a Founder's account".
// A Founder account = a user holding the FOUNDER role in ANY workspace (Membership.role),
// or the legacy global User.role === 'FOUNDER'. Single home (ARCH §5): every route that
// mutates ANOTHER user's account calls this before writing, and refuses with 403 when
// it is true and the caller is not that user — elevated sessions included (D470: the
// elevated capabilities do not extend to another Founder's account).

import { prisma } from './db';

export async function isFounderAccount(user: { id: number; role: string }): Promise<boolean> {
  if (user.role === 'FOUNDER') return true;
  // Membership @@unique([userId, workspaceId]) — userId-prefixed index lookup.
  const m = await prisma.membership.findFirst({
    where: { userId: user.id, role: 'FOUNDER' },
    select: { id: true },
  });
  return !!m;
}
