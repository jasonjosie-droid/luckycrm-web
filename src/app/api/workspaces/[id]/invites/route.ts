import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRoleForWorkspace, hasAtLeast } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateInviteCode, INVITE_DEFAULT_TTL_DAYS, INVITE_MAX_TTL_DAYS, isValidInviteRole } from '@/lib/invite';
import { canInviteRole } from '@/lib/invite-ladder.mjs';
import { emailConfigured, sendEmail, buildInviteEmail } from '@/lib/email';

export const runtime = 'nodejs';

// D464 (Block 2a): removed the isElevated cross-ws bypass — an elevated session
// invites into a workspace only where it holds a real LEADER+ membership.
// (D458 · Block 2b: elevated passes shared helpers by real membership rank; no SYSTEM tier.)
async function resolveInviterRole(userId: number, workspaceId: number): Promise<{ ok: true; role: string } | { ok: false }> {
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  if (!m || !hasAtLeast(m.role, 'LEADER')) return { ok: false };
  return { ok: true, role: m.role };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspaceId = Number(id);
  // K14z-γ-1b · D168 · nhà chung URL-scoped (§5) — gate role LEADER+ tại wsId
  // từ URL param, sau đó vẫn cần role STRING cho canInviteRole check ⇒ giữ
  // resolveInviterRole local (D168 lối a · YAGNI · KHÔNG refactor logic).
  const guard = await checkApiRoleForWorkspace(workspaceId, 'LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const inviter = await resolveInviterRole(session.sub, workspaceId);
  if (!inviter.ok) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const items = await prisma.invite.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
    include: { invitedBy: { select: { id: true, name: true, email: true } } },
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspaceId = Number(id);
  // K14z-γ-1b · D168 · gate URL-scoped LEADER+, giữ resolveInviterRole cho role STRING.
  const guard = await checkApiRoleForWorkspace(workspaceId, 'LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const inviter = await resolveInviterRole(session.sub, workspaceId);
  if (!inviter.ok) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const invitedRole = isValidInviteRole(body.invitedRole) ? body.invitedRole : 'STAFF';
  // K13 · V1+V2 (D121a·D121b) — thang mời SUY TỪ VAI, 1 nguồn (invite-ladder.mjs). Cấm so chuỗi vai ở đây.
  if (!canInviteRole(inviter.role, invitedRole)) {
    return NextResponse.json({ ok: false, error: 'invite-ladder-denied', inviterRole: inviter.role, targetRole: invitedRole }, { status: 403 });
  }

  const maxUses = Math.max(1, Math.min(100, Number(body.maxUses) || 1));
  const ttlDays = Math.max(1, Math.min(INVITE_MAX_TTL_DAYS, Number(body.ttlDays) || INVITE_DEFAULT_TTL_DAYS));
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  // K13 · V4 (D121c) — chế độ 2 "tự mở nhóm riêng": chỉ hợp lệ khi mời bậc FOUNDER.
  // Người nhận sẽ được điều hướng sang /workspaces để tự tạo (dùng LẠI đường có sẵn).
  const noWorkspace = body.workspaceMode === 'new-ws';
  if (noWorkspace && invitedRole !== 'FOUNDER') {
    return NextResponse.json({ ok: false, error: 'new-ws-requires-founder' }, { status: 400 });
  }

  // K13 · V9 (D122c) — ô email tuỳ chọn. Có email ⇒ link mời gắn với đúng email đó,
  // người bấm link tự đặt mật khẩu (accept-with-password), không gõ email khác.
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const email = rawEmail || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: 'invalid-email' }, { status: 400 });
  }

  const code = generateInviteCode(24);
  const invite = await prisma.invite.create({
    data: {
      code,
      workspaceId: noWorkspace ? null : workspaceId,
      invitedRole,
      invitedById: session.sub,
      maxUses,
      expiresAt,
      email,
    },
  });

  // K13 · V5 (D120) — gửi mail bằng đúng `sendEmail`/`buildInviteEmail` của lib/email.
  // Mail hỏng KHÔNG chặn: vẫn trả invite + emailError để UI báo "copy tay".
  let emailSent = false;
  let emailError: string | undefined;
  if (email) {
    if (!emailConfigured()) {
      emailError = 'email-not-configured';
    } else {
      const inviteUrl = `${req.headers.get('x-forwarded-proto') || 'https'}://${req.headers.get('host') || 'aff.luckycrm.net'}/invite/${code}`;
      const wsName = noWorkspace ? null : (await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { name: true } }))?.name || null;
      const mail = buildInviteEmail({ url: inviteUrl, invitedRole, workspaceName: wsName, ttlDays });
      const sent = await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: mail.text });
      emailSent = sent.ok;
      if (!sent.ok) emailError = sent.error || 'send-failed';
    }
  }

  await audit(session, {
    action: 'INVITE.CREATE',
    target: 'workspace',
    // CẤM giá trị bịa cho chế độ 2 (⑤): workspaceId thật là null ⇒ targetId null.
    targetId: noWorkspace ? null : workspaceId,
    meta: { code, invitedRole, maxUses, ttlDays, email, noWorkspace, emailSent, emailError },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true, invite, emailSent, emailError }, { status: 201 });
}
