import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleDepartmentsFilter } from '@/lib/access';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const where = await visibleDepartmentsFilter(session);
  const departments = await prisma.department.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { employees: true } } },
  });
  return NextResponse.json({ ok: true, items: departments });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, code, description, roleDefault } = body || {};
  if (!name || !code) return NextResponse.json({ ok: false, error: 'name-and-code-required' }, { status: 400 });
  try {
    const workspaceId = await writeWorkspaceId(session);
    const dept = await prisma.department.create({
      data: { workspaceId, name, code, description: description || null, roleDefault: roleDefault || 'MEDIA_BUYER' },
    });
    await audit(session, { action: 'DEPARTMENT.CREATE', target: 'department', targetId: dept.id, meta: { name, code }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, department: dept });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
