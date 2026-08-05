import { NextResponse } from 'next/server';
import { checkSystemApi } from '@/lib/auth';
import { readAtlas } from '@/lib/pandora/atlas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PANDORA · GET /api/pandora/atlas
// Gate: SYSTEM only. Opaque 404 for anyone else (checkSystemApi records the probe).
// Body: full atlas (see DATA_CONTRACT §1). Drift array already computed.
export async function GET() {
  const gate = await checkSystemApi('/api/pandora/atlas');
  if (gate instanceof Response) return gate;

  const atlas = readAtlas();
  return NextResponse.json(atlas);
}
