import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { signSession, setSessionCookie, readChallenge, clearChallenge } from '@/lib/auth';
import { decryptSecret, verifyTotp, verifyBackupCode } from '@/lib/totp';
import { audit, ipFromRequest } from '@/lib/audit';
import { recordAttempt, ipFromHeadersRaw } from '@/lib/login-history';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const { code, backupCode } = await req.json().catch(() => ({}));
  const ip = ipFromRequest(req);
  const ipRaw = ipFromHeadersRaw(req.headers);
  const userAgent = req.headers.get('user-agent');

  const challenge = await readChallenge();
  if (!challenge) return NextResponse.json({ ok: false, error: 'no-pending-2fa' }, { status: 401 });

  const user = await prisma.user.findUnique({ where: { id: challenge.sub } });
  if (!user || !user.totpEnabled || !user.totpSecret) return NextResponse.json({ ok: false, error: 'no-2fa' }, { status: 400 });

  let verified = false;
  let usedBackup = false;

  if (code) {
    verified = verifyTotp(decryptSecret(user.totpSecret), code);
  } else if (backupCode && user.totpBackupCodes) {
    const list: string[] = JSON.parse(user.totpBackupCodes);
    const result = verifyBackupCode(list, backupCode);
    if (result.ok) {
      verified = true;
      usedBackup = true;
      await prisma.user.update({ where: { id: user.id }, data: { totpBackupCodes: JSON.stringify(result.remaining) } });
    }
  }

  if (!verified) {
    await recordAttempt(user.email, ipRaw, userAgent, false, backupCode ? '2fa-backup-failed' : '2fa-failed');
    return NextResponse.json({ ok: false, error: 'invalid-2fa-code' }, { status: 401 });
  }

  await clearChallenge();
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  // Never elevated at login — step-up only (see /settings/identity-reveal).
  const session = { sub: user.id, email: user.email, role: user.role, name: user.name, employeeId: user.employeeId, isMastermind: false };
  const token = await signSession(session);
  await setSessionCookie(token);
  await recordAttempt(user.email, ipRaw, userAgent, true, usedBackup ? '2fa-backup-ok' : '2fa-ok');
  await audit(session, { action: 'AUTH.LOGIN_2FA', target: 'user', targetId: user.id, meta: { usedBackup }, ip });
  return NextResponse.json({ ok: true, usedBackup });
}
