import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { buildMailResourceWhere, canManageMailResources } from '@/lib/mail-resource-acl';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function findVisible(session: Awaited<ReturnType<typeof requireSession>>, id: number) {
  const where = await buildMailResourceWhere(session, { id });
  return prisma.mailResource.findFirst({
    where,
    include: {
      assignments: {
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isFinite(idNum)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  const item = await findVisible(session, idNum);
  if (!item) return NextResponse.json({ ok: false, error: 'not-found-or-forbidden' }, { status: 404 });
  return NextResponse.json({ ok: true, item });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!(await canManageMailResources(session))) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'OWNER or MASTERMIND' }, { status: 403 });
  }
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isFinite(idNum)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  // Verify visible (non-mastermind must have assignment access)
  const existing = await findVisible(session, idNum);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found-or-forbidden' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  const fields = ['seller', 'ownerName', 'profileName', 'createdDay', 'password', 'totpSecret', 'recoveryEmail', 'helloAlias', 'progress', 'note'];
  for (const f of fields) if (f in body) data[f] = body[f] || null;
  if ('email' in body) {
    const em = String(body.email || '').trim().toLowerCase();
    if (!em) return NextResponse.json({ ok: false, error: 'email-required' }, { status: 400 });
    data.email = em;
  }
  try {
    const updated = await prisma.mailResource.update({ where: { id: idNum }, data });
    await audit(session, {
      action: 'MAIL_RESOURCE.UPDATE', target: 'mail-resource', targetId: idNum,
      meta: { fields: Object.keys(data) }, ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!(await canManageMailResources(session))) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'OWNER or MASTERMIND' }, { status: 403 });
  }
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isFinite(idNum)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  const existing = await findVisible(session, idNum);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found-or-forbidden' }, { status: 404 });
  await prisma.mailResource.delete({ where: { id: idNum } });
  await audit(session, {
    action: 'MAIL_RESOURCE.DELETE', target: 'mail-resource', targetId: idNum,
    meta: { email: existing.email }, ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true });
}
