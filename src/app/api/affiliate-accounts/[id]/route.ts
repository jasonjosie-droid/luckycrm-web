// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// GET  /api/affiliate-accounts/[id] · scope via visibleProfilesFilter (D411)
// PATCH /api/affiliate-accounts/[id] · owner-visible + STAFF+
//   password change goes through this route (encrypted server-side) or the
//   parent create route. Reveal (plain-text) is a SEPARATE FOUNDER+ door.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
import { Encryptor } from '@/lib/context-library/encryptor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FIELDS = ['loginEmail', 'payoutMethod', 'payoutDestination', 'approvalStatus', 'note'] as const;

async function findVisibleAccount(session: Awaited<ReturnType<typeof requireSession>>, accountId: number) {
  const scope = await visibleProfilesFilter(session);
  return prisma.affiliateNetworkAccount.findFirst({
    where: { AND: [{ id: accountId }, { profile: scope }] },
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true } },
      selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true, affiliateNetwork: true } },
    },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const accountId = Number(id);
  if (!Number.isFinite(accountId) || accountId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const account = await findVisibleAccount(session, accountId);
  if (!account) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const { passwordEnc: _pw, ...rest } = account;
  return NextResponse.json({ ok: true, account: { ...rest, hasPassword: Boolean(_pw) } });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const accountId = Number(id);
  if (!Number.isFinite(accountId) || accountId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const existing = await findVisibleAccount(session, accountId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const data: Record<string, unknown> = {};
  for (const k of FIELDS) {
    if ((body as Record<string, unknown>)[k] !== undefined) {
      const v = (body as Record<string, unknown>)[k];
      data[k] = v == null ? null : String(v).slice(0, 2048);
    }
  }
  const rawPw = (body as { password?: unknown }).password;
  if (typeof rawPw === 'string' && rawPw.length > 0) {
    try {
      data.passwordEnc = Encryptor.encrypt('aes-256-gcm', rawPw);
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: 'encrypt-failed', message: String((err as Error).message) },
        { status: 500 },
      );
    }
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no-change' }, { status: 400 });
  }
  try {
    const updated = await prisma.affiliateNetworkAccount.update({
      where: { id: accountId },
      data,
    });
    const passwordChanged = Boolean(data.passwordEnc);
    // Redact passwordEnc from before/after · never surface ciphertext to audit
    // even though `metaJson` is server-side (D104 discipline · Q-84-08 mask).
    const redactedAfter = /** @type {Record<string, unknown>} */ ({ ...data });
    if ('passwordEnc' in redactedAfter) redactedAfter.passwordEnc = passwordChanged ? '••• (rotated)' : null;
    await emitStructuredAudit(session, {
      action: 'AFFILIATE_NETWORK_ACCOUNT.UPDATE',
      target: 'affiliate-network-account',
      targetId: accountId,
      meta: {
        kind: 'NETWORK_ACCOUNT',
        after: redactedAfter,
        extras: {
          profileCode: existing.profile.profileCode,
          networkKey: existing.networkKey,
          changed: Object.keys(data),
          passwordChanged,
        },
      },
      ip: ipFromRequest(req),
    });
    const { passwordEnc: _pw, ...rest } = updated;
    return NextResponse.json({ ok: true, account: { ...rest, hasPassword: Boolean(_pw) } });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}
