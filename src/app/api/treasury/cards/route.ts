import { NextResponse } from 'next/server';
import { requireSession, checkApiRole } from '@/lib/auth';
import { requireTreasuryRead } from '@/lib/rbac-gate';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { cardRepo } from '@/lib/treasury';
import { PrepaidCard, CARD_STATUSES } from '@/lib/context-library';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+. K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryRead(session);
  if (guard instanceof Response) return guard;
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
  // Restrict card creation to FOUNDER+ (sensitive data).
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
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
