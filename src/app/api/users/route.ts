import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { requireRole, ROLES , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  await requireRole('ADMIN');
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, email: true, name: true, role: true, status: true, lastLoginAt: true, createdAt: true, employeeId: true },
  });
  return NextResponse.json({ ok: true, items: users });
}

export async function POST(req: Request) {
  const session = await requireRole('ADMIN');
  const body = await req.json().catch(() => ({}));
  const { email, password, name, role, employeeId } = body || {};
  if (!email || !password || !name || !role) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  if (!ROLES.includes(role)) return NextResponse.json({ ok: false, error: 'bad-role' }, { status: 400 });
  if (role === 'OWNER' && !(await hasWsRole(session, 'FOUNDER'))) return NextResponse.json({ ok: false, error: 'only-owner-can-create-owner' }, { status: 403 });
  if (password.length < 6) return NextResponse.json({ ok: false, error: 'password-too-short' }, { status: 400 });
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return NextResponse.json({ ok: false, error: 'email-exists' }, { status: 400 });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, name, role, status: 'ACTIVE', employeeId: employeeId ?? null },
  });
  await audit(session, { action: 'USER.CREATE', target: 'user', targetId: user.id, meta: { email, role }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}
