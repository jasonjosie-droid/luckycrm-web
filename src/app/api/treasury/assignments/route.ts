import { NextResponse } from 'next/server';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { assignmentRepo } from '@/lib/treasury';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  await requireSession();
  const url = new URL(req.url);
  const rows = await assignmentRepo.listActive({
    cardId: url.searchParams.get('cardId') ? Number(url.searchParams.get('cardId')) : undefined,
    employeeId: url.searchParams.get('employeeId') ? Number(url.searchParams.get('employeeId')) : undefined,
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!body?.cardId || !body?.employeeId) {
    return NextResponse.json({ ok: false, error: 'cardId + employeeId required' }, { status: 400 });
  }
  const created = await assignmentRepo.create({
    cardId: Number(body.cardId),
    employeeId: Number(body.employeeId),
    note: body.note ? String(body.note) : null,
  });
  return NextResponse.json({ ok: true, row: created });
}
