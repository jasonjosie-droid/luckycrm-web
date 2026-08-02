import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { PERMISSION_CATALOG, seedPermissionCatalog } from '@/lib/permissions-matrix';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  let catalog = await prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { weight: 'asc' }] });
  if (catalog.length === 0) {
    await seedPermissionCatalog();
    catalog = await prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { weight: 'asc' }] });
  }
  return NextResponse.json({ ok: true, items: catalog, fallback: PERMISSION_CATALOG });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const inserted = await seedPermissionCatalog();
  await audit(session, { action: 'PERMISSION.SEED', meta: { inserted }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, inserted });
}
