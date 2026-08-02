import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkMastermindApi } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g;
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action') || undefined;
  const userEmail = searchParams.get('userEmail') || undefined;
  const take = Math.min(500, Math.max(1, Number(searchParams.get('limit') || 200)));
  const items = await prisma.auditLog.findMany({
    where: { action: action ? { contains: action } : undefined, userEmail: userEmail ? { contains: userEmail } : undefined },
    orderBy: { createdAt: 'desc' },
    take,
  });
  return NextResponse.json({ ok: true, items });
}
