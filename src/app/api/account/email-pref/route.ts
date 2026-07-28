import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  const body = await req.json().catch(() => ({}));
  if (body.emailNotifications === undefined) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  await prisma.user.update({ where: { id: session.sub }, data: { emailNotifications: !!body.emailNotifications } });
  await audit(session, { action: 'USER.EMAIL_PREF', meta: { emailNotifications: body.emailNotifications }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
