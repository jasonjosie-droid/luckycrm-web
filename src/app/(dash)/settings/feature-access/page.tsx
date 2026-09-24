import { checkElevated } from '@/lib/auth';
import { Forbidden } from '@/components/errors/Forbidden';
import FeatureAccessClient from './FeatureAccessClient';

export const dynamic = 'force-dynamic';

// Elevated-only (Block 3 · D465/D471 · was opaque 404). Unelevated → honest 403.
export default async function FeatureAccessPage() {
  const s = await checkElevated('/settings/feature-access');
  if (!s) return <Forbidden message="Cần bật chế độ Nâng quyền (Elevated Mode) để quản lý Feature Access." backHref="/dashboard" />;
  return <FeatureAccessClient />;
}
