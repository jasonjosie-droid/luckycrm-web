// GET /api/lpp/stream?deviceId=X — SSE remote command channel from LKCRM to LPP.
// Migrated from /api/extension/stream (P1e.2 2026-08-03). Auth: LppToken Bearer.
// Opaque clients cannot subscribe — command channel requires authenticated device.

import { prisma } from '@/lib/db';
import { resolveLppToken, touchLppTokenTelemetry } from '@/lib/lpp-auth';
import { ipFromHeaders } from '@/lib/rate-limit';
import { subscribeDevice, type DeviceCommandEvent } from '@/lib/device-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const lpp = await resolveLppToken(req);
  if (!lpp.authenticated) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized', reason: lpp.reason }), { status: 401 });
  }
  touchLppTokenTelemetry(lpp.tokenId, ipFromHeaders(req));

  const { searchParams } = new URL(req.url);
  const deviceId = (searchParams.get('deviceId') || '').trim();
  if (!deviceId) return new Response(JSON.stringify({ ok: false, error: 'deviceId-required' }), { status: 400 });

  const device = await prisma.extensionDevice.findUnique({ where: { deviceId } });
  if (!device) return new Response(JSON.stringify({ ok: false, error: 'device-unknown' }), { status: 404 });

  // audit-batch-1 B1.c: real ownership check (lifts F-24 interim heuristic).
  // ExtensionDevice now carries ownerUserId + workspaceId (backfilled from
  // DeviceCommand.issuedBy history). Access rules:
  //   - system-root workspace token → bypass (SYSTEM devices)
  //   - LppToken.userId === device.ownerUserId → allow (own device)
  //   - LppToken.workspaceId === device.workspaceId → allow (same-tenant device)
  //   - device.workspaceId is null (unclaimed legacy) → SYSTEM only
  const rootWs = await prisma.workspace.findUnique({ where: { slug: 'system-root' }, select: { id: true } });
  const isSystemToken = rootWs && lpp.workspaceId === rootWs.id;
  const isOwner = device.ownerUserId != null && device.ownerUserId === lpp.userId;
  const sameWs = device.workspaceId != null && device.workspaceId === lpp.workspaceId;
  if (!isSystemToken && !isOwner && !sameWs) {
    return new Response(JSON.stringify({ ok: false, error: 'device-not-owned' }), { status: 404 });
  }

  await prisma.extensionDevice.update({ where: { deviceId }, data: { lastSeenAt: new Date() } });

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (obj: unknown) => { try { controller.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`)); } catch {} };

      send({ type: 'hello', deviceId, at: Date.now() });

      const pending = await prisma.deviceCommand.findMany({
        where: { deviceId, status: 'PENDING', expiresAt: { gte: new Date() } },
        orderBy: { issuedAt: 'asc' },
        take: 50,
      });
      for (const cmd of pending) {
        send({
          type: 'command',
          id: cmd.id, kind: cmd.kind,
          payload: cmd.payload ? JSON.parse(cmd.payload) : null,
          issuedAt: cmd.issuedAt.toISOString(),
        });
        await prisma.deviceCommand.update({ where: { id: cmd.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } }).catch(() => {});
      }

      const unsub = subscribeDevice(deviceId, async (ev: DeviceCommandEvent) => {
        send(ev);
        await prisma.deviceCommand.update({ where: { id: ev.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } }).catch(() => {});
      });

      const heartbeat = setInterval(async () => {
        send({ type: 'ping', at: Date.now() });
        await prisma.extensionDevice.update({ where: { deviceId }, data: { lastSeenAt: new Date() } }).catch(() => {});
      }, 25_000);

      const cleanup = () => { clearInterval(heartbeat); unsub(); try { controller.close(); } catch {} };
      (controller as ReadableStreamDefaultController & { _cleanup?: () => void })._cleanup = cleanup;
    },
    cancel() {
      const ctrl = this as unknown as ReadableStreamDefaultController & { _cleanup?: () => void };
      ctrl._cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
