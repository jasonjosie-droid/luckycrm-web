import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { generateBackupCodes } from '@/lib/totp';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  const { password } = await req.json().catch(() => ({}));
  const user = await prisma.user.findUnique({ where: { id: session.sub } });
  if (!user || !user.totpEnabled) return NextResponse.json({ ok: false, error: 'no-2fa' }, { status: 400 });
  const okPw = await bcrypt.compare(password || '', user.passwordHash);
  if (!okPw) return NextResponse.json({ ok: false, error: 'bad-password' }, { status: 400 });

  const { plain, hashed } = generateBackupCodes(10);
  await prisma.user.update({ where: { id: user.id }, data: { totpBackupCodes: JSON.stringify(hashed) } });
  await audit(session, { action: 'USER.2FA_BACKUP_REGEN', target: 'user', targetId: user.id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, backupCodes: plain });
}
