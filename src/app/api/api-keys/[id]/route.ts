import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole('ADMIN');
  const { id } = await params;
  await prisma.apiKey.update({ where: { id: Number(id) }, data: { status: 'REVOKED' } });
  await audit(session, { action: 'API_KEY.REVOKE', target: 'api-key', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
