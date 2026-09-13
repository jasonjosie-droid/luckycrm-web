// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// POST /api/affiliate-accounts/[id]/reveal-password
// FOUNDER+ only (D104/D51/D398 §STAFF-MASK). Decrypts passwordEnc via Encryptor
// aes-256-gcm strategy. Audit every reveal for forensics.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';
import { Encryptor } from '@/lib/context-library/encryptor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const accountId = Number(id);
  if (!Number.isFinite(accountId) || accountId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const acc = await prisma.affiliateNetworkAccount.findFirst({
    where: { AND: [{ id: accountId }, { profile: scope }] },
    select: {
      id: true,
      passwordEnc: true,
      profile: { select: { profileCode: true } },
    },
  });
  if (!acc) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (!acc.passwordEnc) return NextResponse.json({ ok: false, error: 'no-password' }, { status: 404 });
  let plain: string;
  try {
    plain = Encryptor.decrypt('aes-256-gcm', acc.passwordEnc);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: 'decrypt-failed', message: String((err as Error).message) },
      { status: 500 },
    );
  }
  await audit(session, {
    action: 'AFFILIATE_NETWORK_ACCOUNT.REVEAL_PASSWORD',
    target: 'affiliate-network-account',
    targetId: accountId,
    meta: { profileCode: acc.profile.profileCode },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true, password: plain });
}
