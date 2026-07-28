import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast } from '@/lib/auth';
import { listMemberships } from '@/lib/workspace';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

function slugify(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace';
}

export async function GET() {
  const session = await requireSession();
  const memberships = await listMemberships(session.sub);
  const all = hasAtLeast(session.role, 'OWNER')
    ? await prisma.workspace.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { memberships: true } } } })
    : [];
  return NextResponse.json({ ok: true, memberships, all });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!hasAtLeast(session.role, 'OWNER')) return NextResponse.json({ ok: false, error: 'owner-only' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return NextResponse.json({ ok: false, error: 'name-required' }, { status: 400 });

  let slug = slugify(name);
  let n = 1;
  while (await prisma.workspace.findUnique({ where: { slug } })) { slug = slugify(name) + '-' + (++n); }

  const ws = await prisma.workspace.create({
    data: {
      slug, name, planTier: body.planTier || 'STANDARD', createdBy: session.sub,
      memberships: { create: { userId: session.sub, role: 'OWNER', isDefault: false } },
    },
  });
  await audit(session, { action: 'WORKSPACE.CREATE', target: 'workspace', targetId: ws.id, meta: { name, slug }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, workspace: ws });
}
