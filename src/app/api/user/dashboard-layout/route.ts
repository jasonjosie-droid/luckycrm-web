import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { DEFAULT_LAYOUT, WIDGET_CATALOG, parseLayout } from '@/lib/widgets';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { dashboardLayout: true } });
  return NextResponse.json({ ok: true, layout: parseLayout(user?.dashboardLayout), catalog: WIDGET_CATALOG });
}

export async function PUT(req: Request) {
  const session = await requireSession();
  const body = await req.json().catch(() => ({}));
  const layout: unknown = body.layout;
  if (!Array.isArray(layout)) return NextResponse.json({ ok: false, error: 'layout-must-be-array' }, { status: 400 });
  const validIds = new Set(WIDGET_CATALOG.map((w) => w.id));
  const cleaned = layout.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  await prisma.user.update({ where: { id: session.sub }, data: { dashboardLayout: JSON.stringify(cleaned) } });
  return NextResponse.json({ ok: true, layout: cleaned });
}

export async function DELETE() {
  const session = await requireSession();
  await prisma.user.update({ where: { id: session.sub }, data: { dashboardLayout: null } });
  return NextResponse.json({ ok: true, layout: DEFAULT_LAYOUT });
}
