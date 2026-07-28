import { NextResponse } from 'next/server';
import { requireApiKey } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireApiKey(req, 'accounts:read');
  if (auth instanceof Response) return auth;
  return NextResponse.json({ ok: true, api: 'v1', scopes: auth.scopes, keyId: auth.keyId, now: new Date().toISOString() });
}
