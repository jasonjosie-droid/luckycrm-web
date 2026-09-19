// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// POST /api/affiliate-accounts/[id]/reveal-password
// FOUNDER+ only (D104/D51/D398 §STAFF-MASK). Decrypts passwordEnc via Encryptor
// aes-256-gcm strategy. Audit every reveal for forensics.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
import { Encryptor } from '@/lib/context-library/encryptor';
import { resolveNetworkName } from '@/lib/affiliate-account/network-resolver.mjs';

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
      networkKey: true,
      selfHostedOfferId: true,
      passwordEnc: true,
      profile: { select: { id: true, profileCode: true } },
      selfHostedOffer: { select: { projectCode: true, affiliateNetwork: true } },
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
  // D442 (Jason phán 15/09 · Q-AUD-03 LỐI A): password reveal writes to
  // AuditLog (Founder+ visible · never SystemAuditLog · classifier
  // passwordMasked short-circuit renders target as `•••`). Action string
  // `ACCOUNT.PASSWORD_REVEAL` matches classifier `startsWith('ACCOUNT.PASSWORD_')`
  // branch at src/lib/audit/offer-history.mjs · body/change never surface
  // plaintext (D104).
  const networkName = resolveNetworkName({
    networkKey: acc.networkKey,
    selfHostedOfferId: acc.selfHostedOfferId,
    selfHostedOffer: acc.selfHostedOffer,
  });
  await emitStructuredAudit(session, {
    action: 'ACCOUNT.PASSWORD_REVEAL',
    target: 'AffiliateNetworkAccount',
    targetId: accountId,
    meta: {
      kind: 'ACCOUNT',
      extras: {
        profileCode: acc.profile.profileCode,
        profileId: acc.profile.id,
        networkKey: networkName,
        networkAccountId: acc.id,
        passwordMasked: true,
      },
    },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true, password: plain });
}
