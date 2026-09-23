import { redirect } from 'next/navigation';
import { requireElevated } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// PANDORA · L-1 P1: content moved to card `docs/pandora/playbook.debug.md`.
// Route kept as SYSTEM-gated redirect to preserve any bookmarks / audit trails.
// `requireElevated` still records the probe when a non-SYSTEM user hits this path.
export default async function DebugPlaybookRedirectPage() {
  await requireElevated('/settings/debug-playbook');
  redirect('/settings/pandora');
}
