import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkDeviceToken } from '@/lib/auth';

export const runtime = 'nodejs';

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  if (!checkDeviceToken(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body?.deviceId) {
    await prisma.extensionDevice.updateMany({
      where: { deviceId: body.deviceId },
      data: { lastSeenAt: new Date() },
    });
  }
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
