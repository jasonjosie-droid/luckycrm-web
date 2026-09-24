// go-live-3f X2a (2026-08-03): server helpers for FounderPowerGrant. Page + API guards.
// Absence of grant row = deny. isElevated bypass respects elevation (P-D).
// Non-Founder (LEADER/STAFF) bounced BEFORE the grant lookup — power gate is
// only meaningful for FOUNDER tier.

import { prisma } from './db';
import { getSession, getEffectiveRole, type Session } from './auth';
import type { FounderPowerKey } from './founder-powers';

// Block 3 (D465/D471): the founder-power admin gate returns an honest 403 (was an
// opaque feature-hiding 404). This is a role/admin capability gate (D470), not
// cross-tenant isolation, so it de-opaques.
function forbiddenResponse(): Response {
  return new Response(JSON.stringify({ ok: false, error: 'forbidden' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  });
}

// D472 (HF-1): authn ≠ role — a caller with no session gets 401, not 403.
function unauthorizedResponse(): Response {
  return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
    status: 401,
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

// Block 3 (D465/D471): requireFounderPower (the page guard · opaque notFound) had
// 0 callers after Block 2b re-homed the FounderPowerGrant console to requireElevated
// — removed as dead scaffolding, leaving no opaque-404 tell behind.

/** API guard. 401 without a session (D472), 403 if not allowed (Block 3 · D465/D471 · was opaque 404). Returns Session or Response. */
export async function checkFounderPowerApi(key: FounderPowerKey): Promise<Session | Response> {
  const s = await getSession();
  if (!s) return unauthorizedResponse();
  if (s.isElevated) return s;
  const { wsId, wsRole } = await getEffectiveRole(s);
  if (wsRole !== 'FOUNDER') return forbiddenResponse();
  if (await founderHasPower(wsId, key)) return s;
  return forbiddenResponse();
}

/**
 * Workspace-explicit API guard (HF-2 · GLOSSARY §3 "Grant scope PER-WORKSPACE").
 * Same 401/403 semantics as checkFounderPowerApi, but the rank AND the grant are read
 * in `wsId` — the workspace of the TARGET row / URL — never the caller's active one.
 * Use it whenever the target's workspace is not guaranteed to be the active workspace.
 * The D470 elevated capability short-circuit applies only when the elevation is bound
 * to THAT workspace (D476 · `_elevWs === wsId`).
 */
export async function checkFounderPowerApiForWorkspace(key: FounderPowerKey, wsId: number): Promise<Session | Response> {
  const s = await getSession();
  if (!s) return unauthorizedResponse();
  if (s.isElevated && s._elevWs === wsId) return s;
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: s.sub, workspaceId: wsId } },
    select: { role: true },
  });
  if (m?.role !== 'FOUNDER') return forbiddenResponse();
  if (await founderHasPower(wsId, key)) return s;
  return forbiddenResponse();
}
