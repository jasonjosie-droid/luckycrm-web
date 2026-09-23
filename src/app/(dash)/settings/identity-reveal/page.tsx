import { notFound } from 'next/navigation';
import { requireSession, hasWsRole } from '@/lib/auth';
import IdentityRevealClient from './IdentityRevealClient';

export const dynamic = 'force-dynamic';

export default async function IdentityRevealPage() {
  const session = await requireSession();
  // D468 (Block 2b): any FOUNDER may reach elevated-mode activation (was the
  // User.isSystem holder). 404 kept opaque for non-Founders for now — flipping
  // feature-hiding 404→403 is Block 3 (D465).
  if (!(await hasWsRole(session, 'FOUNDER'))) notFound();
  return <IdentityRevealClient elevated={!!session.isElevated} elevExp={session._elevExp ?? null} />;
}
