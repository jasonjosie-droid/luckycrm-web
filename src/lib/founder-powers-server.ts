// go-live-3f X2a (2026-08-03): server helpers for FounderPowerGrant. Page + API guards.
// Absence of grant row = deny. isSystem bypass respects elevation (P-D).
// Non-Founder (LEADER/MEMBER) bounced BEFORE the grant lookup — power gate is
// only meaningful for FOUNDER tier.

import { notFound, redirect } from 'next/navigation';
import { prisma } from './db';
import { requireSession, getSession, getEffectiveRole, type Session } from './auth';
import { recordProbe } from './access-alert';
import type { FounderPowerKey } from './founder-powers';

function notFoundResponse(): Response {
  return new Response(JSON.stringify({ ok: false, error: 'not-found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** True = Founder of this ws has this power. Absence of row = false. */
export async function founderHasPower(wsId: number | null, key: FounderPowerKey): Promise<boolean> {
  if (!wsId) return false;
  const grant = await prisma.founderPowerGrant
    .findUnique({ where: { workspaceId_powerKey: { workspaceId: wsId, powerKey: key } } })
    .catch(() => null);
  return !!grant;
}

/** Enumerate powers granted to a workspace. Empty = default fully locked. */
export async function listWorkspacePowers(wsId: number): Promise<FounderPowerKey[]> {
  const rows = await prisma.founderPowerGrant
    .findMany({ where: { workspaceId: wsId }, select: { powerKey: true } })
    .catch(() => []);
  return rows.map((r) => r.powerKey as FounderPowerKey);
}

/** Page guard. isSystem bypass. FOUNDER without power → probe + notFound. */
export async function requireFounderPower(key: FounderPowerKey): Promise<Session> {
  const s = await requireSession();
  if (s.isSystem) return s;
  const { wsId, wsRole } = await getEffectiveRole(s);
  if (wsRole !== 'FOUNDER' && wsRole !== 'OWNER') {
    redirect('/dashboard');
  }
  if (await founderHasPower(wsId, key)) return s;
  await recordProbe(s, {
    kind: 'RESTRICTED_ROUTE',
    target: `power:${key}`,
    meta: { workspaceId: wsId },
  });
  notFound();
}

/** API guard. 404 (opaque) if not allowed. Returns Session or Response. */
export async function checkFounderPowerApi(key: FounderPowerKey): Promise<Session | Response> {
  const s = await getSession();
  if (!s) return notFoundResponse();
  if (s.isSystem) return s;
  const { wsId, wsRole } = await getEffectiveRole(s);
  if (wsRole !== 'FOUNDER' && wsRole !== 'OWNER') return notFoundResponse();
  if (await founderHasPower(wsId, key)) return s;
  await recordProbe(s, {
    kind: 'RESTRICTED_ROUTE',
    target: `power:${key}`,
    meta: { workspaceId: wsId },
  });
  return notFoundResponse();
}
