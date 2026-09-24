import { redirect } from 'next/navigation';
import { checkElevated } from '@/lib/auth';
import { Forbidden } from '@/components/errors/Forbidden';

export const dynamic = 'force-dynamic';

// PANDORA · L-1 P1: content moved to card `docs/pandora/playbook.debug.md`.
// Route kept as SYSTEM-gated redirect to preserve any bookmarks / audit trails.
// `requireElevated` still records the probe when a non-SYSTEM user hits this path.
export default async function DebugPlaybookRedirectPage() {
  const s = await checkElevated('/settings/debug-playbook');
  if (!s) return <Forbidden message="Cần bật chế độ Nâng quyền (Elevated Mode) để truy cập." backHref="/dashboard" />;
  redirect('/settings/pandora');
}
