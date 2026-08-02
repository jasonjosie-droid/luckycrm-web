import { NextResponse } from 'next/server';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { upsertEnvelope, type Envelope } from '@/lib/sync-upsert';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  let body: Envelope;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }

  try {
    const result = await upsertEnvelope(body, { deviceIdOverride: `import:${session.email}` });
    await audit(session, { action: 'IMPORT.JSON', target: 'envelope', meta: { items: body.items?.length || 0, ...result }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
