// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α (w-app-a · 2026-09-15) · Q-84-12 phán
//
// GET /api/affiliate-profiles/[id]/activity?limit=<n>
//   Returns classified audit rows for a single AffiliateProfile · consumer:
//   β Profile Detail Overview tab "Hoạt động gần đây" section (Canvas 1
//   spec:468-506) + β Profile Detail "Lịch sử" tab full list (limit>4).
//
// Scope discipline: audit rows for THIS profile only · dual-accept prefixes
//   PROFILE.* (kỳ 3 alias) AND AFFILIATE_PROFILE.* (kỳ 1/2 legacy) per
//   Master 5 phán 15/09. Meta shape: writer emits `{"profileId": <id>, ...}`
//   at minimum · Prisma JSON path filter reads that key.
//
// Passwords: never surface plaintext. Classifier (`offer-history.mjs`
// `isPasswordMaskedAction` + `classifyAuditRow.passwordMasked` flag) marks
// rows where change pair MUST render as `•••`. This route returns the raw
// row + classifier output; downstream renderer applies mask.
//
// SystemAuditLog NEVER queried (D045 · D078). No SYSTEM-tier rows leak here.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { classifyAuditRow } from '@/lib/audit/offer-history.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_LIMIT = 4;
const MAX_LIMIT = 100;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    select: { id: true, profileCode: true },
  });
  if (!profile) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const url = new URL(req.url);
  const rawLimit = Number(url.searchParams.get('limit'));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.min(MAX_LIMIT, Math.floor(rawLimit))
    : DEFAULT_LIMIT;

  const rows = await prisma.auditLog.findMany({
    where: {
      OR: [
        // Kỳ 3 alias · PROFILE.* prefix
        { action: { startsWith: 'PROFILE.' } },
        // Kỳ 1/2 legacy · AFFILIATE_PROFILE.* prefix
        { action: { startsWith: 'AFFILIATE_PROFILE.' } },
        // Kỳ 3 · ACCOUNT.* actions with profileId in meta
        { AND: [{ action: { startsWith: 'ACCOUNT.' } }, { metaJson: { contains: `"profileId":${profileId}` } }] },
        // Kỳ 1/2 legacy · AFFILIATE_NETWORK_ACCOUNT.* prefix
        { AND: [{ action: { startsWith: 'AFFILIATE_NETWORK_ACCOUNT.' } }, { metaJson: { contains: `"profileId":${profileId}` } }] },
        // Participation events on this profile
        { AND: [{ action: { startsWith: 'PARTICIPATION.' } }, { metaJson: { contains: `"profileId":${profileId}` } }] },
      ],
      // Scope by profile · a PROFILE.* / AFFILIATE_PROFILE.* row without matching
      // target/targetId OR meta.profileId must be excluded. Additional scope:
      // target = 'affiliate-profile' + targetId = <id> (writer contract from
      // src/app/api/affiliate-profiles/[id]/route.ts:127 · consistent kỳ 1).
      AND: [{
        OR: [
          { target: { in: ['affiliate-profile', 'AffiliateProfile'] }, targetId: String(profileId) },
          { metaJson: { contains: `"profileId":${profileId}` } },
          { metaJson: { contains: `"profileCode":"${profile.profileCode}"` } },
        ],
      }],
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      createdAt: true,
      action: true,
      userId: true,
      userEmail: true,
      target: true,
      targetId: true,
      metaJson: true,
    },
  });

  const actorIds = Array.from(new Set(rows.map((r) => r.userId).filter((v): v is number => v != null)));
  const users = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, email: true } })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const classified = rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    action: r.action,
    actor: r.userId != null
      ? (userMap.get(r.userId) ?? { id: r.userId, name: r.userEmail ?? `user#${r.userId}`, email: r.userEmail ?? '' })
      : { id: null, name: r.userEmail ?? '—', email: r.userEmail ?? '' },
    target: r.target,
    targetId: r.targetId,
    metaJson: r.metaJson,
    classified: classifyAuditRow({
      action: r.action,
      metaJson: r.metaJson,
      target: r.target,
      targetId: r.targetId,
    }),
  }));

  return NextResponse.json({ ok: true, rows: classified, count: classified.length, limit });
}
