// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// D420/D423/D426 · Flat rows of AffiliateNetworkAccount (profile × network).
// D104 · passwordEnc AES-256-GCM (via Encryptor). Reveal FOUNDER+ (separate route).
// D411 scope on read/write via visibleProfilesFilter (parent AffiliateProfile).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
import { Encryptor } from '@/lib/context-library/encryptor';
import { deriveNetworkKeyFromProjectCode } from '@/lib/affiliate-account/network-provider-map.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FIELDS = ['loginEmail', 'payoutMethod', 'payoutDestination', 'approvalStatus', 'note'] as const;

export async function GET(req: Request) {
  const session = await requireSession();
  const scope = await visibleProfilesFilter(session);
  const { searchParams } = new URL(req.url);
  const profileIdRaw = searchParams.get('profileId');
  const profileId = profileIdRaw ? Number(profileIdRaw) : null;
  const items = await prisma.affiliateNetworkAccount.findMany({
    where: {
      AND: [
        { profile: scope },
        profileId != null && Number.isFinite(profileId) ? { profileId } : {},
      ],
    },
    take: 500,
    orderBy: [{ id: 'desc' }],
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true, ownerUserId: true } },
      selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true, affiliateNetwork: true } },
    },
  });
  // Strip passwordEnc from list; reveal is a separate FOUNDER+ door.
  const stripped = items.map(({ passwordEnc: _pw, ...rest }) => ({
    ...rest,
    hasPassword: Boolean(_pw),
  }));
  return NextResponse.json({ ok: true, count: stripped.length, items: stripped });
}

// POST /api/affiliate-accounts — create a marketplace account row.
// Self-hosted rows are auto-created by the participation door (D426); a plain
// POST here without selfHostedOfferId is the marketplace case.
// Body: { profileId, networkKey, loginEmail?, password?, payoutMethod?, payoutDestination?, approvalStatus?, note?, selfHostedOfferId? }
export async function POST(req: Request) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const profileId = Number((body as { profileId?: unknown }).profileId);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-profileId' }, { status: 400 });
  }
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    select: { id: true, workspaceId: true, profileCode: true },
  });
  if (!profile) return NextResponse.json({ ok: false, error: 'profile-not-visible' }, { status: 403 });
  const rawNetworkKey = String((body as { networkKey?: unknown }).networkKey || '').trim().slice(0, 64);
  const rawSelfHosted = (body as { selfHostedOfferId?: unknown }).selfHostedOfferId;
  const wantsSelfHosted =
    rawSelfHosted != null && Number.isFinite(Number(rawSelfHosted)) && Number(rawSelfHosted) > 0;

  // K-APP-α · kỳ 3 (D441 · Q-84 Finding A · writer guard):
  // REJECT literal `networkKey='self-hosted'` writes at POST. Self-hosted rows
  // must supply `selfHostedOfferId` and let the server derive networkKey via
  // network-provider-map. This keeps the tablist keyed on real provider names
  // (per D441 GUARD) and prevents future "self-hosted" pseudo-network leaks.
  if (rawNetworkKey === 'self-hosted') {
    return NextResponse.json({
      ok: false,
      error: 'networkKey-reserved',
      message: 'networkKey must be a real provider name (e.g. "impact"). For self-hosted, supply selfHostedOfferId and omit networkKey.',
    }, { status: 400 });
  }

  let networkKey = rawNetworkKey;
  let selfHostedOfferIdValue: number | null = null;
  if (wantsSelfHosted) {
    const n = Number(rawSelfHosted);
    // Validate the self-hosted offer is visible to caller (via workspace scope)
    const shOffer = await prisma.affiliateOffer.findFirst({
      where: { id: n, workspaceId: profile.workspaceId },
      select: { id: true, projectCode: true },
    });
    if (!shOffer) {
      return NextResponse.json({ ok: false, error: 'selfHostedOffer-not-found' }, { status: 404 });
    }
    selfHostedOfferIdValue = n;
    // Auto-derive networkKey when caller omitted it OR supplied placeholder
    if (!networkKey) {
      networkKey = deriveNetworkKeyFromProjectCode(shOffer.projectCode);
    }
  }
  if (!networkKey) {
    return NextResponse.json({ ok: false, error: 'invalid-networkKey' }, { status: 400 });
  }
  const data: Record<string, unknown> = {
    workspaceId: profile.workspaceId,
    profileId,
    networkKey,
    selfHostedOfferId: selfHostedOfferIdValue,
  };
  for (const k of FIELDS) {
    const v = (body as Record<string, unknown>)[k];
    if (v !== undefined) data[k] = v == null ? null : String(v).slice(0, 2048);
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
  try {
    const created = await prisma.affiliateNetworkAccount.create({
      data: data as Parameters<typeof prisma.affiliateNetworkAccount.create>[0]['data'],
      include: {
        profile: { select: { id: true, profileCode: true, fullName: true } },
      },
    });
    await emitStructuredAudit(session, {
      action: 'AFFILIATE_NETWORK_ACCOUNT.CREATE',
      target: 'affiliate-network-account',
      targetId: created.id,
      meta: {
        kind: 'NETWORK_ACCOUNT',
        after: {
          profileId,
          networkKey,
          selfHostedOfferId: created.selfHostedOfferId,
          loginEmail: created.loginEmail,
          approvalStatus: created.approvalStatus,
        },
        extras: {
          profileCode: profile.profileCode,
          networkKey,
          selfHosted: created.selfHostedOfferId != null,
        },
      },
      ip: ipFromRequest(req),
    });
    const { passwordEnc: _pw, ...rest } = created;
    return NextResponse.json({ ok: true, account: { ...rest, hasPassword: Boolean(_pw) } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}
