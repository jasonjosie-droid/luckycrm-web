import { checkElevated } from '@/lib/auth';
import { Forbidden } from '@/components/errors/Forbidden';
import FounderPowersClient from './FounderPowersClient';

export const dynamic = 'force-dynamic';

// Elevated-only (Block 3 · D465/D471 · was opaque 404). Any elevated Founder mints
// FounderPowerGrant (D470 capability); unelevated → honest 403.
export default async function FounderPowersPage() {
  const s = await checkElevated('/settings/founder-powers');
  if (!s) return <Forbidden message="Cần bật chế độ Nâng quyền (Elevated Mode) để mở Founder Powers." backHref="/dashboard" />;
  return <FounderPowersClient />;
}
