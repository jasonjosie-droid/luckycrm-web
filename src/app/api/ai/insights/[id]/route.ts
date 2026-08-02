import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  await prisma.aiInsight.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'AI.DELETE', target: 'aiInsight', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
