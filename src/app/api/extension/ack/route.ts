import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkDeviceToken } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!checkDeviceToken(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { commandId, deviceId, status, result } = body || {};
  if (!commandId || !deviceId) return NextResponse.json({ ok: false, error: 'commandId-and-deviceId-required' }, { status: 400 });
  if (!['ACK', 'FAILED'].includes(status)) return NextResponse.json({ ok: false, error: 'status-must-be-ACK-or-FAILED' }, { status: 400 });

  const cmd = await prisma.deviceCommand.findUnique({ where: { id: Number(commandId) } });
  if (!cmd) return NextResponse.json({ ok: false, error: 'command-not-found' }, { status: 404 });
  if (cmd.deviceId !== deviceId) return NextResponse.json({ ok: false, error: 'device-mismatch' }, { status: 403 });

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
