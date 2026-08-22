// §K6-β2b-2 · V1 · Permission Console (PC v2) page · Gate LEADER+ (D44 · D179/L36).
// Khuôn `settings/founder-powers/page.tsx` (10 dòng gate + client render).
// STAFF vào ⇒ requireRole('LEADER') redirect '/dashboard' (auth.ts:124 · helper
// TỪ CHỐI trực tiếp § 2.3). CẤM inline hasWsRole (K14z-β/γ vừa dọn).

import { requireRole } from '@/lib/auth';
import PermissionConsoleClient from './PermissionConsoleClient';

export const dynamic = 'force-dynamic';

export default async function PermissionConsolePage() {
  await requireRole('LEADER');
  return <PermissionConsoleClient />;
}
