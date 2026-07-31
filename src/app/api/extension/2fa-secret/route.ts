import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkDeviceToken } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

// POST /api/extension/2fa-secret
// Auth: Bearer EXTENSION_DEVICE_TOKEN (reuse existing extension auth pattern).
// Body: { email?: string, profileName?: string } — ít nhất 1 phải có.
// Resolver: match email trước (unique index), fallback profileName.
// Return: { ok: true, secret, source, matchedEmail, matchedProfileName }
//   hoặc  { ok: false, error: 'not-found'|'no-input'|'no-secret'|'unauthorized' }
export async function POST(req: Request) {
  if (!checkDeviceToken(req)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  let body: { email?: string; profileName?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }

  const email = String(body?.email || '').trim().toLowerCase();
  const profileName = String(body?.profileName || '').trim();
  if (!email && !profileName) {
    return NextResponse.json({ ok: false, error: 'no-input', message: 'Cần cung cấp email hoặc profileName' }, { status: 400 });
  }

  let match = null as null | { email: string; profileName: string | null; totpSecret: string | null };
  let source: 'email' | 'profileName' = 'email';

  if (email) {
    match = await prisma.mailResource.findUnique({
      where: { email },
      select: { email: true, profileName: true, totpSecret: true },
    });
    source = 'email';
  }
  if (!match && profileName) {
    match = await prisma.mailResource.findFirst({
      where: { profileName },
      select: { email: true, profileName: true, totpSecret: true },
    });
    source = 'profileName';
  }

  if (!match) {
    return NextResponse.json({ ok: false, error: 'not-found', tried: { email, profileName } }, { status: 404 });
  }
  if (!match.totpSecret) {
    return NextResponse.json({ ok: false, error: 'no-secret', matchedEmail: match.email }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    secret: match.totpSecret,
    source,
    matchedEmail: match.email,
    matchedProfileName: match.profileName,
  });
}
