import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: 'asc' },
    include: { ownerEmployee: { select: { name: true } }, _count: { select: { accounts: true } } },
  });
  return NextResponse.json({ ok: true, items: projects });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { code, name, status, ownerEmployeeId, note } = body || {};
  if (!code || !name) return NextResponse.json({ ok: false, error: 'code-and-name-required' }, { status: 400 });
  try {
    const created = await prisma.project.create({
      data: { code, name, status: status || 'ACTIVE', ownerEmployeeId: ownerEmployeeId ?? null, note: note || null },
    });
    await audit(session, { action: 'PROJECT.CREATE', target: 'project', targetId: created.id, meta: { code, name }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, project: created });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
