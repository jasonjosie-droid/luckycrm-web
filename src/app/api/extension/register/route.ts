import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  let body: { deviceId?: string; extensionVersion?: string; gpmProfile?: { gpmProfileName?: string | null; gpmProfileId?: string | null } | null };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }
  if (!body.deviceId) return NextResponse.json({ ok: false, error: 'no-deviceId' }, { status: 400 });

  const token = process.env.EXTENSION_DEVICE_TOKEN || 'dev-device-token';
  await prisma.extensionDevice.upsert({
    where: { deviceId: body.deviceId },
    update: {
      lastSeenAt: new Date(),
      extensionVersion: body.extensionVersion || undefined,
      gpmProfileName: body.gpmProfile?.gpmProfileName || undefined,
      gpmProfileId: body.gpmProfile?.gpmProfileId || undefined,
    },
    create: {
      deviceId: body.deviceId,
      deviceToken: token,
      extensionVersion: body.extensionVersion,
      gpmProfileName: body.gpmProfile?.gpmProfileName,
      gpmProfileId: body.gpmProfile?.gpmProfileId,
    },
  });
  return NextResponse.json({ ok: true, deviceToken: token });
}
