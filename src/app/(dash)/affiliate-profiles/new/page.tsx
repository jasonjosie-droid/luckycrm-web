// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D412 · D399 (21-field form)
// /affiliate-profiles/new — create form for the 21-field persona (D399).
// Owner=creator (session.sub · D409); workspace resolved server-side. Code auto-
// generated per D436 name-form (NVMINH-01) — client never types it (D400 GUARD).
// Kỳ 3 K-AFFPROFILE-PAGES-V2 restyles against Jason's .dc.html.

import { requireSession } from '@/lib/auth';
import { AffiliateProfileNewClient } from './AffiliateProfileNewClient';

export const dynamic = 'force-dynamic';

export default async function AffiliateProfileNewPage() {
  await requireSession();
  return <AffiliateProfileNewClient />;
}
