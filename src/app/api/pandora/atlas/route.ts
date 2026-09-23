import { NextResponse } from 'next/server';
import { checkElevatedApi } from '@/lib/auth';
import { readAtlasWithDrafts } from '@/lib/pandora/atlas-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PANDORA · GET /api/pandora/atlas
// Gate: SYSTEM only. Opaque 404 for anyone else (checkElevatedApi records the probe).
// Body: full atlas (see DATA_CONTRACT §1) with PENDING_DRAFT / STALE_DRAFT
// drift merged at request time from PandoraDraft rows.
export async function GET() {
  const gate = await checkElevatedApi('/api/pandora/atlas');
  if (gate instanceof Response) return gate;

  const atlas = await readAtlasWithDrafts();
  return NextResponse.json(atlas);
}
