import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const STATUS = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELED'];
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || undefined;
  const employee = searchParams.get('employee') || undefined;
  const cid = searchParams.get('cid') || undefined;

  const isMgr = await hasWsRole(session, 'MANAGER');
  const scopeFilter = isMgr ? {} : { assignedEmployeeId: (await getActiveEmployeeId(session)) ?? -1 };
  const tasks = await prisma.task.findMany({
    where: {
      status,
      assignedEmployeeId: employee ? Number(employee) : undefined,
      relatedCid: cid,
      ...scopeFilter,
    },
    include: { assignedEmployee: { select: { name: true } } },
    orderBy: [{ status: 'asc' }, { priority: 'desc' }, { dueDate: 'asc' }],
  });
  return NextResponse.json({ ok: true, items: tasks });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { title, description, priority, assignedEmployeeId, relatedCid, relatedCampaignId, dueDate } = body || {};
  if (!title) return NextResponse.json({ ok: false, error: 'title-required' }, { status: 400 });
  if (priority && !PRIORITY.includes(priority)) return NextResponse.json({ ok: false, error: 'bad-priority' }, { status: 400 });
  try {
    const task = await prisma.task.create({
      data: {
        title, description: description || null,
        priority: priority || 'MEDIUM',
        status: 'TODO',
        assignedEmployeeId: assignedEmployeeId ?? null,
        relatedCid: relatedCid || null,
        relatedCampaignId: relatedCampaignId ?? null,
        dueDate: dueDate || null,
        createdById: session.sub,
      },
    });
    await audit(session, { action: 'TASK.CREATE', target: 'task', targetId: task.id, meta: { title, assignedEmployeeId, relatedCid }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, task });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
