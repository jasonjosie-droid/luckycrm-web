// GET  /api/crawler-tokens[?platform=xxx]     — list (FOUNDER)
// POST /api/crawler-tokens { platform, token, label } — add
// PATCH { id, active } — toggle
// DELETE ?id=xxx — remove

import { NextResponse } from 'next/server';
import { getSession, hasWsRole } from '@/lib/auth';
import { addToken, listTokens, toggleToken, deleteToken } from '@/lib/crawlers/tokens/token-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function guard() {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // D470 (HF-1): rank gate by REAL membership role — no isElevated override.
  if (!await hasWsRole(s, 'FOUNDER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  return { sub: s.sub };
}

export async function GET(req: Request) {
  const g = await guard();
  if (g instanceof Response) return g;
  const platform = new URL(req.url).searchParams.get('platform') || undefined;
  const tokens = await listTokens(platform);
  return NextResponse.json({ ok: true, tokens });
}

export async function POST(req: Request) {
  const g = await guard();
  if (g instanceof Response) return g;
  const body = await req.json();
  if (!body?.platform || !body?.token) {
    return NextResponse.json({ ok: false, error: 'missing platform/token' }, { status: 400 });
  }
  const created = await addToken(String(body.platform), String(body.token), body.label ?? null, g.sub);
  return NextResponse.json({ ok: true, ...created });
}

export async function PATCH(req: Request) {
  const g = await guard();
  if (g instanceof Response) return g;
  const body = await req.json();
  if (!body?.id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await toggleToken(String(body.id), !!body.active);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const g = await guard();
  if (g instanceof Response) return g;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await deleteToken(id);
  return NextResponse.json({ ok: true });
}
