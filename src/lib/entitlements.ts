import { notFound } from 'next/navigation';
import { prisma } from './db';
import { requireSession, getSession, getEffectiveRole, type Session } from './auth';
import { audit } from './audit';
import { dispatchAlertTelegram } from './telegram';
import { GATED_FEATURES, GATED_HREFS, type FeatureKey } from './features';

function notFoundResponse(): Response {
  return new Response(JSON.stringify({ ok: false, error: 'not-found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ── Feature entitlements (server) ───────────────────────────────────────────
// A gated feature is off for every workspace until explicitly granted. Two
// principals bypass the gate: the system identity (sees all), and any workspace
// holding a FeatureGrant row for that feature.

// Hrefs the given workspace is allowed to see in nav. System identity → all.
export async function listGrantedHrefs(workspaceId: number | null, systemAccess: boolean): Promise<string[]> {
  if (systemAccess) return [...GATED_HREFS];
  if (!workspaceId) return [];
  try {
    const rows = await prisma.featureGrant.findMany({
      where: { workspaceId },
      select: { featureKey: true },
    });
    const out: string[] = [];
    for (const r of rows) {
      const f = GATED_FEATURES[r.featureKey as FeatureKey];
      if (f) out.push(f.href);
    }
    return out;
  } catch {
    return [];
  }
}

// True if the workspace may use a feature (does NOT consider system identity).
export async function workspaceHasFeature(workspaceId: number | null, featureKey: FeatureKey): Promise<boolean> {
  if (!workspaceId) return false;
  const grant = await prisma.featureGrant
    .findUnique({ where: { workspaceId_featureKey: { workspaceId, featureKey } } })
    .catch(() => null);
  return !!grant;
}

// Page guard for a gated route. Allowed → returns the session. Not allowed → records
// the access attempt (a probe of a hidden route), fires a Telegram tripwire, then 404s
// so the route never reveals that it exists.
export async function requireFeatureAccess(featureKey: FeatureKey): Promise<Session> {
  const session = await requireSession();
  if (session.isMastermind) return session;
  const { wsId } = await getEffectiveRole(session);
  if (await workspaceHasFeature(wsId, featureKey)) return session;
  await recordRestrictedProbe(session, featureKey, wsId);
  notFound();
}

// API guard for a gated route. Allowed → returns the session (handlers keep using it).
// Not allowed → 404 Response (stealth), plus a probe record + Telegram tripwire. No
// session → plain 404 too (never leak that the endpoint exists).
export async function checkFeatureApi(featureKey: FeatureKey): Promise<Session | Response> {
  const session = await getSession();
  if (!session) return notFoundResponse();
  if (session.isMastermind) return session;
  const { wsId } = await getEffectiveRole(session);
  if (await workspaceHasFeature(wsId, featureKey)) return session;
  await recordRestrictedProbe(session, featureKey, wsId);
  return notFoundResponse();
}

async function recordRestrictedProbe(session: Session, featureKey: FeatureKey, wsId: number | null) {
  await audit(session, {
    action: 'ACCESS.RESTRICTED_ROUTE',
    target: 'feature',
    targetId: featureKey,
    meta: { workspaceId: wsId },
  });
  try {
    await dispatchAlertTelegram({
      type: 'ACCESS_TRIPWIRE',
      severity: 'HIGH',
      title: 'Restricted route probed',
      message: `${session.email} attempted ${featureKey} (workspace ${wsId ?? '—'})`,
    });
  } catch {
    /* tripwire is best-effort — never block the 404 on a telegram failure */
  }
}
