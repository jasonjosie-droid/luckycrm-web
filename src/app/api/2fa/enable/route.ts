import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { decryptSecret, verifyTotp, generateBackupCodes } from '@/lib/totp';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  const { code } = await req.json().catch(() => ({}));
  const user = await prisma.user.findUnique({ where: { id: session.sub } });
  if (!user || !user.totpSecret) return NextResponse.json({ ok: false, error: 'no-pending-setup' }, { status: 400 });

  const secret = decryptSecret(user.totpSecret);
  if (!verifyTotp(secret, code)) return NextResponse.json({ ok: false, error: 'invalid-code' }, { status: 400 });

  const { plain, hashed } = generateBackupCodes(10);
  await prisma.user.update({
    where: { id: user.id },
    data: { totpEnabled: true, totpEnabledAt: new Date(), totpBackupCodes: JSON.stringify(hashed) },
  });
  await audit(session, { action: 'USER.2FA_ENABLE', target: 'user', targetId: user.id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, backupCodes: plain, message: 'Lưu 10 backup code này — hệ thống KHÔNG hiện lại.' });
}
