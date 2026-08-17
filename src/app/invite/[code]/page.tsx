import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import InviteClient from './InviteClient';

export const dynamic = 'force-dynamic';

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const invite = await prisma.invite.findUnique({
    where: { code },
    include: {
      // K13 · V4 · workspace có thể null (chế độ 2 · D121c).
      workspace: { select: { id: true, name: true, slug: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });

  const now = new Date();
  let status: 'valid' | 'not-found' | 'revoked' | 'expired' | 'exhausted' = 'valid';
  if (!invite) status = 'not-found';
  else if (invite.revokedAt) status = 'revoked';
  else if (invite.expiresAt < now) status = 'expired';
  else if (invite.usedCount >= invite.maxUses) status = 'exhausted';

  const session = await getSession();

  return (
    <InviteClient
      code={code}
      status={status}
      invite={
        invite && status === 'valid'
          ? {
              // K13 · workspaceName null ⇒ chế độ "tự mở nhóm riêng".
              workspaceName: invite.workspace?.name ?? null,
              invitedRole: invite.invitedRole,
              inviterName: invite.invitedBy.name,
              inviterEmail: invite.invitedBy.email,
              expiresAt: invite.expiresAt.toISOString(),
              remainingUses: invite.maxUses - invite.usedCount,
              email: invite.email, // null = chế độ mã chuyển tay (giữ /signup cũ).
            }
          : null
      }
      isLoggedIn={!!session}
      currentEmail={session?.email || null}
    />
  );
}
