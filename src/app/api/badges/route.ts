import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkElevatedApi, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { seedDefaultBadges } from '@/lib/gamification';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  const badges = await prisma.badge.findMany({ orderBy: { points: 'asc' } });
  return NextResponse.json({ ok: true, items: badges });
}

export async function POST(req: Request) {
  const session = await requireSession();
  const body = await req.json().catch(() => ({}));
  // audit-wave-3 F-32: seed mutates global Badge table → SYSTEM only.
  if (body?.seed) {
    const gate = await checkElevatedApi('/api/badges/seed');
    if (gate instanceof Response) return gate;
    const inserted = await seedDefaultBadges();
    await audit(session, { action: 'BADGE.SEED', meta: { inserted }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, inserted });
  }
  if (!await hasWsRole(session, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { key, name, description, icon, points, rarity, autoRule } = body || {};
  if (!key || !name) return NextResponse.json({ ok: false, error: 'key-and-name-required' }, { status: 400 });
  try {
    const badge = await prisma.badge.create({ data: { key, name, description: description || null, icon: icon || null, points: Number(points) || 50, rarity: rarity || 'COMMON', autoRule: autoRule || null } });
    await audit(session, { action: 'BADGE.CREATE', target: 'badge', targetId: badge.id, meta: { key, name }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, badge });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
