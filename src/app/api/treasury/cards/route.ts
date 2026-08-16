import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { requireTreasuryRead } from '@/lib/rbac-gate';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { cardRepo } from '@/lib/treasury';
import { PrepaidCard, CARD_STATUSES } from '@/lib/context-library';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+.
  const gate = await requireTreasuryRead(session);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: 403 });
  const url = new URL(req.url);
  const rows = await cardRepo.list({
    workspaceId: await scopeWorkspaceId(session),
    status: url.searchParams.get('status') || undefined,
  });
  // Hydrate via Context Library domain class → returns masked display, never plain number/cvc.
  const cards = rows.map((r) => new PrepaidCard(r).toJSON());
  return NextResponse.json({ ok: true, rows: cards, statuses: CARD_STATUSES });
}

export async function POST(req: Request) {
  const session = await requireSession();
  // Restrict card creation to FOUNDER+ (sensitive data).
  if (!await hasWsRole(session, 'FOUNDER')) {
    return NextResponse.json({ ok: false, error: 'forbidden — need FOUNDER role' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  if (!body?.label) {
    return NextResponse.json({ ok: false, error: 'label required' }, { status: 400 });
  }
  const created = await cardRepo.create({
    label: String(body.label),
    bin: body.bin ? String(body.bin) : null,
    last4: body.last4 ? String(body.last4) : null,
    numberPlain: body.numberPlain ? String(body.numberPlain) : null,
    expiry: body.expiry ? String(body.expiry) : null,
    cvcPlain: body.cvcPlain ? String(body.cvcPlain) : null,
    brand: body.brand ? String(body.brand) : null,
    status: body.status ? String(body.status) : undefined,
    note: body.note ? String(body.note) : null,
    workspaceId: await writeWorkspaceId(session),
    createdById: session.sub,
  });
  // Return masked view via domain class.
  return NextResponse.json({ ok: true, row: new PrepaidCard(created).toJSON() });
}
