import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession, signSession, setSessionCookie, elevatedSession, plainSession, ELEVATION_MS, hasWsRole, type Session } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { writeWorkspaceCookie } from '@/lib/workspace';
import { verifyTotp, decryptSecret, encryptSecret, generateSecretBase32, otpauthUrl } from '@/lib/totp';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// Block 3 (D465/D471): the eligibility gate returns an honest 403 (was an opaque
// feature-hiding 404) to an authenticated-but-ineligible caller — a role/admin
// gate, not cross-tenant isolation.
// D468 (Block 2b): eligibility = any FOUNDER (no DB identity flag). The
// per-user step-up 2FA secret (`systemStepUpSecret`, @map column renamed in
// Block 5) stays — each Founder enrolls on first use.
async function requireFounderUser(session: Session | null) {
  if (!session) return null;
  if (!(await hasWsRole(session, 'FOUNDER'))) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, systemStepUpSecret: true },
  });
  return user ?? null;
}

// GET → enrollment status. If not yet enrolled, returns a fresh pending secret the
// client displays (QR) and echoes back on POST to confirm.
export async function GET() {
  const session = await getSession();
  // D472 (HF-1): no session → 401 (authn ≠ role); authenticated non-Founder → 403.
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const user = await requireFounderUser(session);
  if (!user) {
    // Block 3 (D465/D471): honest 403 (was an opaque feature-hiding 404).
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  if (user.systemStepUpSecret) return NextResponse.json({ ok: true, enrolled: true });
  const secret = generateSecretBase32();
  return NextResponse.json({ ok: true, enrolled: false, secret, otpauth: otpauthUrl(secret, user.email, 'Lucky CRM · Elevated') });
}

// POST { code, secret? } → verify step-up TOTP, enroll on first use, then elevate the
// current session (ephemeral isElevated=true for ELEVATION_MS).
export async function POST(req: Request) {
  const session = await getSession();
  // D472 (HF-1): no session → 401 (authn ≠ role); authenticated non-Founder → 403.
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const user = await requireFounderUser(session);
  if (!user) {
    // Block 3 (D465/D471): honest 403 (was an opaque feature-hiding 404).
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const code = String(body?.code || '').trim();
  if (!code) return NextResponse.json({ ok: false, error: 'code-required' }, { status: 400 });

  const secretB32 = user.systemStepUpSecret ? decryptSecret(user.systemStepUpSecret) : String(body?.secret || '').trim();
  if (!secretB32) return NextResponse.json({ ok: false, error: 'no-secret' }, { status: 400 });
  if (!verifyTotp(secretB32, code)) {
    await audit(session, { action: 'AUTH.STEP_UP_FAIL', target: 'user', targetId: user.id, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: false, error: 'invalid-code' }, { status: 401 });
  }

  // Persist the secret on first successful enrollment (encrypted, like totpSecret).
  if (!user.systemStepUpSecret) {
    await prisma.user.update({ where: { id: user.id }, data: { systemStepUpSecret: encryptSecret(secretB32) } });
  }

  // D476 (HF-1): bind the elevation to the workspace it was activated in (the one
  // where the FOUNDER check above passed) and pin that workspace in the cookie.
  // ORDER: the workspace cookie is written FIRST (its strip is a no-op for wsId ===
  // _elevWs, and at most strips a stale stamp from an OLDER elevation); the fresh
  // elevated session token is set LAST, so nothing can overwrite it in this response.
  const { wsId } = await resolveEffectiveWorkspaceId(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 409 });
  await writeWorkspaceCookie(wsId);
  const token = await signSession(elevatedSession(session, wsId));
  await setSessionCookie(token);
  await audit(session, { action: 'AUTH.STEP_UP', target: 'user', targetId: user.id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, elevated: true, expiresInMs: ELEVATION_MS });
}

// DELETE → lock: drop the elevation immediately (re-sign the session with the elevated
// flag stripped) without waiting for the ELEVATION_MS window to lapse. Block 3
// (D465/D471): this is a STATE precondition, not an existence secret — an
// unauthenticated caller gets 401, an authenticated-but-not-elevated caller gets a
// clear 409 ("no active elevated session to lock"), never an opaque 404.
export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  if (!session.isElevated) return NextResponse.json({ ok: false, error: 'not-elevated' }, { status: 409 });

  // Strip the ephemeral elevation claims (incl. the D476 workspace stamp) — back to a plain session.
  const token = await signSession(plainSession(session));
  await setSessionCookie(token);
  await audit(session, { action: 'AUTH.STEP_DOWN', target: 'user', targetId: session.sub, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, locked: true });
}
