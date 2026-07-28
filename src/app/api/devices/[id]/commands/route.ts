import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireRole('ADMIN');
  const { id } = await params;
  const items = await prisma.deviceCommand.findMany({
    where: { deviceId: id },
    orderBy: { issuedAt: 'desc' },
    take: 50,
  });
  return NextResponse.json({ ok: true, items });
}
