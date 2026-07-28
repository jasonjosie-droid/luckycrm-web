import { NextResponse } from 'next/server';
import { checkDeviceToken } from '@/lib/auth';
import { upsertEnvelope, type Envelope } from '@/lib/sync-upsert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  if (!checkDeviceToken(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });

  const startedAt = Date.now();
  let body: Envelope;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }
  try {
    const result = await upsertEnvelope(body);
    return NextResponse.json({ ok: true, durationMs: Date.now() - startedAt, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
