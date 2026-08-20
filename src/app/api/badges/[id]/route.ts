import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  await prisma.badge.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'BADGE.DELETE', target: 'badge', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
