// GET  /api/proxy-pool                — list (view: FOUNDER only per approval)
// POST /api/proxy-pool                — add single {url, label} OR bulk {lines: string[]}
// PATCH /api/proxy-pool                — toggle {id, active}
// DELETE /api/proxy-pool?id=xxx       — remove

import { NextResponse } from 'next/server';
import { getSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { addProxy, bulkAddProxies, deleteProxy, listProxies, toggleProxy } from '@/lib/crawlers/proxy-pool-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function requireAdmin(): Promise<Response | { sub: number }> {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // D470 (HF-1): rank gate by REAL membership role — no isElevated override.
  if (!await hasWsRole(s, 'FOUNDER')) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'FOUNDER' }, { status: 403 });
  }
  return { sub: s.sub };
}

export async function GET() {
  const g = await requireAdmin();
  if (g instanceof Response) return g;
  const proxies = await listProxies(true);
  return NextResponse.json({ ok: true, proxies });
}

export async function POST(req: Request) {
  const g = await requireAdmin();
  if (g instanceof Response) return g;
  const body = await req.json();
  if (Array.isArray(body?.lines)) {
    const result = await bulkAddProxies(body.lines as string[], g.sub);
    return NextResponse.json({ ok: true, ...result });
  }
  if (!body?.url) return NextResponse.json({ ok: false, error: 'missing url' }, { status: 400 });
  const created = await addProxy(String(body.url), body.label ?? null, g.sub);
  return NextResponse.json({ ok: true, ...created });
}

export async function PATCH(req: Request) {
  const g = await requireAdmin();
  if (g instanceof Response) return g;
  const body = await req.json();
  if (!body?.id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await toggleProxy(String(body.id), Boolean(body.active));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const g = await requireAdmin();
  if (g instanceof Response) return g;
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await deleteProxy(id);
  return NextResponse.json({ ok: true });
}
