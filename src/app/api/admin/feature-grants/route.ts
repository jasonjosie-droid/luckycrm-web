import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkMastermindApi } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { GATED_FEATURES, FEATURE_KEYS, isFeatureKey } from '@/lib/features';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Feature-access console — system-identity only (checkMastermindApi 404s otherwise).
// Grants a gated module to a specific workspace; absence of a grant = hidden.

export async function GET() {
  const gate = await checkMastermindApi();
  if (gate instanceof Response) return gate;

  const [workspaces, grants] = await Promise.all([
    prisma.workspace.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
    prisma.featureGrant.findMany({ select: { workspaceId: true, featureKey: true } }),
  ]);

  const byWs = new Map<number, string[]>();
  for (const g of grants) {
    const arr = byWs.get(g.workspaceId) ?? [];
    arr.push(g.featureKey);
    byWs.set(g.workspaceId, arr);
  }

  return NextResponse.json({
    ok: true,
    features: FEATURE_KEYS.map((k) => ({ key: k, label: GATED_FEATURES[k].label })),
    workspaces: workspaces.map((w) => ({ ...w, grants: byWs.get(w.id) ?? [] })),
  });
}

// POST { workspaceId, featureKey, granted } → grant (true) or revoke (false).
export async function POST(req: Request) {
  const gate = await checkMastermindApi();
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = await req.json().catch(() => ({}));
  const workspaceId = Number(body?.workspaceId);
  const featureKey = String(body?.featureKey || '');
  const granted = !!body?.granted;

  if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-workspace' }, { status: 400 });
  }
  if (!isFeatureKey(featureKey)) {
    return NextResponse.json({ ok: false, error: 'bad-feature' }, { status: 400 });
  }

  if (granted) {
    await prisma.featureGrant.upsert({
      where: { workspaceId_featureKey: { workspaceId, featureKey } },
      create: { workspaceId, featureKey, grantedBy: session.sub },
      update: {},
    });
  } else {
    await prisma.featureGrant.deleteMany({ where: { workspaceId, featureKey } });
  }

  await audit(session, {
    action: granted ? 'FEATURE.GRANT' : 'FEATURE.REVOKE',
    target: 'workspace',
    targetId: workspaceId,
    meta: { featureKey },
  });

  return NextResponse.json({ ok: true, workspaceId, featureKey, granted });
}
