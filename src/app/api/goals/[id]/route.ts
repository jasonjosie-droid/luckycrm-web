import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  // audit-wave-1 F-06: verify goal's employee thuộc active workspace.
  const empFilter = await visibleEmployeesFilter(session);
  const goal = await prisma.goal.findFirst({
    where: { AND: [{ id: Number(id) }, { employee: empFilter }] },
    select: { id: true },
  });
  if (!goal) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.goal.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'GOAL.DELETE', target: 'goal', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
