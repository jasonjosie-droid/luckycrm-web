// POST /api/lpp/ack — LPP ack a remote command execution. Migrated from
// /api/extension/ack (P1e.2 2026-08-03). Auth: LppToken Bearer required
// (opaque clients cannot ack — command routing tied to authenticated device).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolveLppToken, touchLppTokenTelemetry } from '@/lib/lpp-auth';
import { ipFromHeaders } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const lpp = await resolveLppToken(req);
  if (!lpp.authenticated) return NextResponse.json({ ok: false, error: 'unauthorized', reason: lpp.reason }, { status: 401 });
  touchLppTokenTelemetry(lpp.tokenId, ipFromHeaders(req));

  const body = await req.json().catch(() => ({}));
  const { commandId, deviceId, status, result } = body || {};
  if (!commandId || !deviceId) return NextResponse.json({ ok: false, error: 'commandId-and-deviceId-required' }, { status: 400 });
  if (!['ACK', 'FAILED'].includes(status)) return NextResponse.json({ ok: false, error: 'status-must-be-ACK-or-FAILED' }, { status: 400 });

  const cmd = await prisma.deviceCommand.findUnique({ where: { id: Number(commandId) } });
  if (!cmd) return NextResponse.json({ ok: false, error: 'command-not-found' }, { status: 404 });
  if (cmd.deviceId !== deviceId) return NextResponse.json({ ok: false, error: 'device-mismatch' }, { status: 403 });
  // audit-batch-1 B1.c: device ownership check (lifts F-24 interim heuristic).
  // Ack must come from a token whose user owns the device OR is same-workspace OR SYSTEM.
  const device = await prisma.extensionDevice.findUnique({ where: { deviceId } });
  const rootWs = await prisma.workspace.findUnique({ where: { slug: 'system-root' }, select: { id: true } });
  const isSystemToken = rootWs && lpp.workspaceId === rootWs.id;
  const isOwner = device?.ownerUserId != null && device.ownerUserId === lpp.userId;
  const sameWs = device?.workspaceId != null && device.workspaceId === lpp.workspaceId;
  if (!isSystemToken && !isOwner && !sameWs) {
    return NextResponse.json({ ok: false, error: 'command-not-found' }, { status: 404 });
  }

  await prisma.deviceCommand.update({
    where: { id: cmd.id },
    data: {
      status: status === 'ACK' ? 'ACK' : 'FAILED',
      ackedAt: new Date(),
      result: result ? JSON.stringify(result).slice(0, 4000) : null,
    },
  });
  return NextResponse.json({ ok: true });
}
