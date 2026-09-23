// go-live-3f X2b: admin API for FounderPowerGrant matrix. Mirror /api/admin/feature-grants.
// System-identity only (checkElevatedApi 404s otherwise).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkElevatedApi } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { FOUNDER_POWERS, FOUNDER_POWER_KEYS, isFounderPowerKey } from '@/lib/founder-powers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await checkElevatedApi();
  if (gate instanceof Response) return gate;

  const [workspaces, grants] = await Promise.all([
    prisma.workspace.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
    prisma.founderPowerGrant.findMany({ select: { workspaceId: true, powerKey: true } }),
  ]);

  const byWs = new Map<number, string[]>();
  for (const g of grants) {
    const arr = byWs.get(g.workspaceId) ?? [];
    arr.push(g.powerKey);
    byWs.set(g.workspaceId, arr);
  }

  return NextResponse.json({
    ok: true,
    powers: FOUNDER_POWER_KEYS.map((k) => ({
      key: k,
      label: FOUNDER_POWERS[k].label,
      danger: FOUNDER_POWERS[k].danger,
      group: FOUNDER_POWERS[k].group,
    })),
    workspaces: workspaces.map((w) => ({ ...w, grants: byWs.get(w.id) ?? [] })),
  });
}

// POST { workspaceId, powerKey, granted } → grant (true) or revoke (false).
export async function POST(req: Request) {
  const gate = await checkElevatedApi();
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = await req.json().catch(() => ({}));
  const workspaceId = Number(body?.workspaceId);
  const powerKey = String(body?.powerKey || '');
  const granted = !!body?.granted;

  if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-workspace' }, { status: 400 });
  }
  if (!isFounderPowerKey(powerKey)) {
    return NextResponse.json({ ok: false, error: 'bad-power' }, { status: 400 });
  }

  if (granted) {
    await prisma.founderPowerGrant.upsert({
      where: { workspaceId_powerKey: { workspaceId, powerKey } },
      create: { workspaceId, powerKey, grantedBy: session.sub },
      update: {},
    });
  } else {
    await prisma.founderPowerGrant.deleteMany({ where: { workspaceId, powerKey } });
  }

  await audit(session, {
    action: granted ? 'FOUNDER_POWER.GRANT' : 'FOUNDER_POWER.REVOKE',
    target: 'workspace',
    targetId: workspaceId,
    meta: { powerKey },
  });

  return NextResponse.json({ ok: true, workspaceId, powerKey, granted });
}
