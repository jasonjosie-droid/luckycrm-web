import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import IdentityRevealClient from './IdentityRevealClient';

export const dynamic = 'force-dynamic';

export default async function IdentityRevealPage() {
  const session = await requireSession();
  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { isSystem: true } });
  if (!user?.isSystem) notFound(); // opaque — non-holders get a plain 404
  return <IdentityRevealClient elevated={!!session.isElevated} elevExp={session._elevExp ?? null} />;
}
