import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { PROVIDERS, PROVIDER_MODELS, availableProviders } from '@/lib/ai/providers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/ai/providers — list which AI providers are configured (API key present).
// Used by dashboard AI panel to hide unavailable providers.
export async function GET() {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const available = availableProviders();
  return NextResponse.json({
    ok: true,
    providers: PROVIDERS.map((p) => ({
      name: p,
      available: available.includes(p),
      models: PROVIDER_MODELS[p],
    })),
  });
}
