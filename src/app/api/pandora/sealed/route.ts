// PANDORA · GET/PUT /api/pandora/sealed
// Sealed body is AES-256-GCM encrypted at rest (3-field packing per DATA_CONTRACT §3).
// Gate: checkElevatedApi — non-SYSTEM (i.e. not-elevated-via-step-up-TOTP) → 404 opaque.
// Because `isElevated` is ephemeral and only flips true after step-up TOTP at
// /settings/identity-reveal, the requireElevated/checkElevatedApi gate is the
// SAME thing as "step-up required" per DATA_CONTRACT §5.
//
// NEVER: leak sealed body in any non-elevated response, in atlas.generated.json,
// in git (card .md file only carries frontmatter + `sealed: true`).

import { NextResponse } from 'next/server';
import { checkElevatedApi } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { sealEncrypt, sealDecrypt, SealedKeyMissingError } from '@/lib/pandora/sealed-crypto';
import { isValidNodeId } from '@/lib/pandora/node-id';

// FIX-2: distinct 503 payload for missing encryption key so the client can render
// a red banner ("Chưa cấu hình khoá mã hoá — không lưu được card sealed") rather
// than crash to an error boundary.
function keyMissingResponse() {
  return NextResponse.json(
    {
      ok: false,
      error: 'sealed-key-missing',
      message: 'Chưa cấu hình khoá mã hoá — không lưu được card sealed. Đặt LP_AI_KEY_ENC_SECRET trong .env prod.',
    },
    { status: 503 },
  );
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const gate = await checkElevatedApi('/api/pandora/sealed');
  if (gate instanceof Response) return gate;

  const url = new URL(req.url);
  const nodeId = url.searchParams.get('nodeId') ?? '';
  if (!isValidNodeId(nodeId)) {
    return NextResponse.json({ ok: false, error: 'invalid-nodeId' }, { status: 400 });
  }
  const row = await prisma.pandoraSealed.findUnique({ where: { nodeId } });
  if (!row) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  try {
    const body = sealDecrypt({ bodyEnc: row.bodyEnc, ivB64: row.ivB64, tagB64: row.tagB64 });
    return NextResponse.json({
      ok: true,
      nodeId: row.nodeId,
      body,
      updatedAt: row.updatedAt.toISOString(),
    });
  } catch (e) {
    if (e instanceof SealedKeyMissingError) return keyMissingResponse();
    return NextResponse.json({ ok: false, error: 'decrypt-failed' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const gate = await checkElevatedApi('/api/pandora/sealed');
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = (await req.json().catch(() => null)) as {
    nodeId?: unknown;
    body?: unknown;
  } | null;
  if (!body) return NextResponse.json({ ok: false, error: 'bad-body' }, { status: 400 });
  if (!isValidNodeId(body.nodeId)) {
    return NextResponse.json({ ok: false, error: 'invalid-nodeId' }, { status: 400 });
  }
  if (typeof body.body !== 'string') {
    return NextResponse.json({ ok: false, error: 'body-required' }, { status: 400 });
  }
  let blob;
  try {
    blob = sealEncrypt(body.body);
  } catch (e) {
    if (e instanceof SealedKeyMissingError) return keyMissingResponse();
    throw e;
  }
  const row = await prisma.pandoraSealed.upsert({
    where: { nodeId: body.nodeId as string },
    create: {
      nodeId: body.nodeId as string,
      bodyEnc: blob.bodyEnc,
      ivB64: blob.ivB64,
      tagB64: blob.tagB64,
      updatedBy: session.sub,
    },
    update: {
      bodyEnc: blob.bodyEnc,
      ivB64: blob.ivB64,
      tagB64: blob.tagB64,
      updatedBy: session.sub,
    },
  });
  return NextResponse.json({
    ok: true,
    nodeId: row.nodeId,
    updatedAt: row.updatedAt.toISOString(),
  });
}

export async function DELETE(req: Request) {
  const gate = await checkElevatedApi('/api/pandora/sealed');
  if (gate instanceof Response) return gate;

  const url = new URL(req.url);
  const nodeId = url.searchParams.get('nodeId') ?? '';
  if (!isValidNodeId(nodeId)) {
    return NextResponse.json({ ok: false, error: 'invalid-nodeId' }, { status: 400 });
  }
  const r = await prisma.pandoraSealed.deleteMany({ where: { nodeId } });
  return NextResponse.json({ ok: true, deleted: r.count > 0 });
}
