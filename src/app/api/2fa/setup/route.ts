import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { generateSecretBase32, otpauthUrl, encryptSecret } from '@/lib/totp';

export const runtime = 'nodejs';

export async function POST() {
  const session = await requireSession();
  const user = await prisma.user.findUnique({ where: { id: session.sub } });
  if (!user) return NextResponse.json({ ok: false }, { status: 404 });
  if (user.totpEnabled) return NextResponse.json({ ok: false, error: 'already-enabled' }, { status: 400 });

  const secret = generateSecretBase32(20);
  const url = otpauthUrl(secret, user.email);
  await prisma.user.update({ where: { id: user.id }, data: { totpSecret: encryptSecret(secret), totpEnabled: false } });
  return NextResponse.json({ ok: true, secret, otpauthUrl: url });
}
