import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkMastermindApi } from '@/lib/auth';
import { emitDeviceCommand } from '@/lib/device-bus';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const KNOWN_KINDS = ['sync-now', 'refresh-cid', 'open-cid', 'cycle-all', 'ping', 'restart'];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g; const session = _g;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { kind, payload, ttlSeconds } = body || {};
  if (!kind || !KNOWN_KINDS.includes(kind)) {
    return NextResponse.json({ ok: false, error: 'invalid-kind', known: KNOWN_KINDS }, { status: 400 });
  }
  const device = await prisma.extensionDevice.findUnique({ where: { deviceId: id } });
  if (!device) return NextResponse.json({ ok: false, error: 'device-not-found' }, { status: 404 });

  const expiresAt = new Date(Date.now() + (Number(ttlSeconds) || 300) * 1000);
  const cmd = await prisma.deviceCommand.create({
    data: {
      deviceId: id, kind,
      payload: payload ? JSON.stringify(payload) : null,
      issuedBy: session.sub, expiresAt,
    },
  });

  emitDeviceCommand(id, {
    type: 'command', id: cmd.id, kind, payload: payload || null,
    issuedAt: cmd.issuedAt.toISOString(),
  });

  await audit(session, { action: 'DEVICE.COMMAND', target: 'device', targetId: id, meta: { kind, payload }, ip: ipFromRequest(req) });

  return NextResponse.json({ ok: true, commandId: cmd.id });
}
