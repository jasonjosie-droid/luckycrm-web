import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { buildMailResourceWhere, canImportMailResources, creatorAssignedRole } from '@/lib/mail-resource-acl';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/mail-resources — list filtered by session role + workspace scope.
export async function GET() {
  const session = await requireSession();
  // go-live-3f X4: defense-in-depth — scope by active workspace on top of assignment-based ACL.
  const [aclWhere, ws] = await Promise.all([
    buildMailResourceWhere(session),
    scopeWorkspaceId(session),
  ]);
  const where = ws === undefined ? aclWhere : { AND: [aclWhere, { workspaceId: ws }] };
  const items = await prisma.mailResource.findMany({
    where,
    orderBy: { id: 'desc' },
    include: {
      assignments: {
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      },
    },
    take: 5000,
  });
  return NextResponse.json({ ok: true, items });
}

// POST /api/mail-resources — create single. MỌI role authenticated (Jason 2026-08-01).
// Auto-assign creator (userId=self, role mapped từ User.role) để creator luôn thấy được.
export async function POST(req: Request) {
  const session = await requireSession();
  if (!canImportMailResources(session)) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const email = String(body?.email || '').trim().toLowerCase();
  if (!email) return NextResponse.json({ ok: false, error: 'email-required' }, { status: 400 });
  try {
    const workspaceId = await writeWorkspaceId(session);
    const created = await prisma.mailResource.create({
      data: {
        workspaceId,
        seller: body.seller || null,
        ownerName: body.ownerName || null,
        profileName: body.profileName || null,
        createdDay: body.createdDay || null,
        email,
        password: body.password || null,
        totpSecret: body.totpSecret || null,
        recoveryEmail: body.recoveryEmail || null,
        helloAlias: body.helloAlias || null,
        progress: body.progress || null,
        note: body.note || null,
      },
    });
    // Auto-assign creator — EVERY session, elevated included (D464 · HF-1: elevated no
    // longer sees all resources, so the creator must hold an assignment to see the row).
    await prisma.mailResourceAssignment.create({
      data: {
        mailResourceId: created.id,
        targetType: 'USER',
        userId: session.sub,
        assignedRole: await creatorAssignedRole(session),
        assignedBy: session.sub,
      },
    }).catch(() => { /* skip on dup */ });
    await audit(session, {
      action: 'MAIL_RESOURCE.CREATE', target: 'mail-resource', targetId: created.id,
      meta: { email }, ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, item: created });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
