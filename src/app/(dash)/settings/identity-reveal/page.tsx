import { requireSession, hasWsRole } from '@/lib/auth';
import { Forbidden } from '@/components/errors/Forbidden';
import IdentityRevealClient from './IdentityRevealClient';

export const dynamic = 'force-dynamic';

export default async function IdentityRevealPage() {
  const session = await requireSession();
  // D468 (Block 2b): any FOUNDER may reach elevated-mode activation (was the
  // User.isSystem holder). Block 3 (D465/D471): a non-Founder no longer gets an
  // opaque 404 — this role gate renders an honest 403 <Forbidden/>.
  if (!(await hasWsRole(session, 'FOUNDER'))) return <Forbidden message="Chế độ Nâng quyền (Elevated Mode) chỉ dành cho Founder." backHref="/dashboard" />;
  return <IdentityRevealClient elevated={!!session.isElevated} elevExp={session._elevExp ?? null} />;
}
