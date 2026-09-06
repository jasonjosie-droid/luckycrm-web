// K-ADS-SCANNER-UX-EXTRACT · D359 · role-scoped offer picker endpoint.
// STAFF → assignedEmployeeId=self · LEADER/FOUNDER → whole workspace (default) or self.
// Q90 dropped 'team' scope.

import { NextResponse } from 'next/server';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { fetchScannerOffers, type PickerScope } from '@/lib/offers/scanner-picker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;

  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });

  const url = new URL(req.url);
  const scopeRaw = url.searchParams.get('scope');
  const scope: PickerScope | null = scopeRaw === 'mine' || scopeRaw === 'all' ? scopeRaw : null;

  const result = await fetchScannerOffers({ session, wsId, scope });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.reason }, { status: 403 });
  }
  return NextResponse.json(result);
}
