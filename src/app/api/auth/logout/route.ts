import { NextResponse } from 'next/server';
import { clearSessionCookie, getSession } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await getSession();
  if (session) await audit(session, { action: 'AUTH.LOGOUT', target: 'user', targetId: session.sub, ip: ipFromRequest(req) });
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
