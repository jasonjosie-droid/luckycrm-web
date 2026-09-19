// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// D399 D409 (create · owner=User · STAFF+) · D411 (list · session-scoped)
// D403 (picker mode: forPicker=1 gọn 3 field · vẫn tôn D411)
// GUARD ARCH §2.3: workspaceId + ownerUserId đều lấy từ session, KHÔNG từ body.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole, requireSession } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
import { generateProfileCode } from '@/lib/affiliate-profile/code.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Fields the client may set on create/update. Regstration data set from D399 (21
// fields minus profileCode which is server-generated + status which has its own
// path). Any extra key on the body is ignored — do NOT accept workspaceId,
// ownerUserId, profileCode, status from client (D411 GUARD · D400 GUARD).
const EDITABLE_FIELDS = [
  'fullName',
  'firstName',
  'lastName',
  'mail',
  'paypalMail',
  'address1',
  'phone1',
  'address2',
  'phone2',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'twitter',
  'linkedin',
  'companyName',
  'companyWebsite',
  'aboutMe',
  'howPromote',
  'whyJoin',
] as const;

// ─── GET · list ──────────────────────────────────────────────────────────
// GET /api/affiliate-profiles?forPicker=1&q=<partial>
//   forPicker=1 → gọn (id, profileCode, fullName, ownerName) cho picker (D403)
//   Otherwise → full row set (id, profileCode, all fields, status, ownerName)
// Scope always resolved server-side via visibleProfilesFilter(session) (D411).
export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const forPicker = searchParams.get('forPicker') === '1';
  const q = (searchParams.get('q') || '').trim();
  const scope = await visibleProfilesFilter(session);
  const where: Parameters<typeof prisma.affiliateProfile.findMany>[0] = {
    where: {
      AND: [
        scope,
        q ? {
          OR: [
            { profileCode: { contains: q, mode: 'insensitive' } },
            { fullName: { contains: q, mode: 'insensitive' } },
          ],
        } : {},
      ],
    },
    take: forPicker ? 200 : 200,
    orderBy: [{ createdAt: 'desc' }],
  };
  if (forPicker) {
    const items = await prisma.affiliateProfile.findMany({
      ...where,
      select: {
        id: true,
        profileCode: true,
        fullName: true,
        status: true,
        owner: { select: { id: true, name: true, email: true } },
      },
    });
    return NextResponse.json({ ok: true, items });
  }
  const items = await prisma.affiliateProfile.findMany({
    ...where,
    include: { owner: { select: { id: true, name: true, email: true } } },
  });
  return NextResponse.json({ ok: true, count: items.length, items });
}

// ─── POST · create ───────────────────────────────────────────────────────
// STAFF+ (D409). Owner = session.sub. workspaceId = active workspace (server).
// profileCode auto-generated via code.mjs generator against a system-wide
// snapshot (D400 · D413 · R-M3 widening).
export async function POST(req: Request) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const rawFullName = (body as { fullName?: unknown }).fullName;
  const fullName = typeof rawFullName === 'string' ? rawFullName.trim() : '';
  if (!fullName || fullName.length > 255) {
    return NextResponse.json({ ok: false, error: 'invalid-fullName' }, { status: 400 });
  }
  const workspaceId = await writeWorkspaceId(session);
  // Snapshot every profile in the SYSTEM for code generation (D413 GLOBAL unique).
  // Take is capped — realistic system has ~O(1e3) profiles; TABLE SCAN acceptable
  // for the create door. If load grows, cache in Redis (out of scope M1).
  const existing = await prisma.affiliateProfile.findMany({
    select: { profileCode: true, ownerUserId: true, fullName: true },
  });
  const profileCode = generateProfileCode({
    fullName,
    ownerUserId: session.sub,
    existing,
  });

  const data: Record<string, unknown> = {
    workspaceId,
    ownerUserId: session.sub,
    profileCode,
    fullName,
    status: 'ACTIVE',
  };
  for (const k of EDITABLE_FIELDS) {
    if (k === 'fullName') continue;
    const v = (body as Record<string, unknown>)[k];
    if (v !== undefined) data[k] = v == null ? null : String(v).slice(0, 2048);
  }
  try {
    const created = await prisma.affiliateProfile.create({
      data: data as Parameters<typeof prisma.affiliateProfile.create>[0]['data'],
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    await emitStructuredAudit(session, {
      action: 'AFFILIATE_PROFILE.CREATE',
      target: 'affiliate-profile',
      targetId: created.id,
      meta: {
        kind: 'PROFILE',
        after: { profileCode: created.profileCode, fullName: created.fullName, ownerUserId: session.sub, workspaceId },
        extras: { profileCode: created.profileCode, workspaceId, ownerUserId: session.sub },
      },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, profile: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}
