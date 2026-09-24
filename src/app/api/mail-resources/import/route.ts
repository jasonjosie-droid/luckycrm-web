import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { canImportMailResources, creatorAssignedRole } from '@/lib/mail-resource-acl';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/mail-resources/import (Jason 2026-08-01: mở cho MỌI role authenticated).
// Body: { rows: Array<Record<string,string>>, defaults?: { labelOwnerUserId?, labelLeaderUserId?, labelStaffUserId?, labelDeptId? } }
// - upsert theo unique email
// - áp default labels vào MailResourceAssignment (skip nếu row đã có assignment cùng role/target)
// - AUTO-ASSIGN CREATOR: mọi row import add assignment userId=self, role mapped (nếu chưa có)
// - trả về stats {inserted, updated, assignmentsCreated, skipped, errors}
export async function POST(req: Request) {
  const session = await requireSession();
  if (!canImportMailResources(session)) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const rows = Array.isArray(body?.rows) ? body.rows : [];
  const defaults = body?.defaults || {};
  if (!rows.length) return NextResponse.json({ ok: false, error: 'no-rows' }, { status: 400 });

  const labelPairs: Array<{ role: 'FOUNDER'|'LEADER'|'STAFF'|'DEPT'; targetType: 'USER'|'DEPT'; id: number }> = [];
  for (const [k, roleName, tt] of [
    ['labelOwnerUserId', 'FOUNDER', 'USER'],
    ['labelLeaderUserId', 'LEADER', 'USER'],
    ['labelStaffUserId', 'STAFF', 'USER'],
    ['labelDeptId', 'DEPT', 'DEPT'],
  ] as const) {
    const val = Number(defaults[k]);
    if (Number.isFinite(val) && val > 0) labelPairs.push({ role: roleName, targetType: tt, id: val });
  }

  const workspaceId = await writeWorkspaceId(session);
  let inserted = 0, updated = 0, assignmentsCreated = 0, skipped = 0;
  const errors: Array<{ row: number; error: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] as Record<string, string | undefined>;
    const email = String(r.email || '').trim().toLowerCase();
    if (!email) { skipped++; continue; }
    try {
      const data = {
        seller: r.seller || null,
        ownerName: r.ownerName || null,
        profileName: r.profileName || null,
        createdDay: r.createdDay || null,
        password: r.password || null,
        totpSecret: r.totpSecret || null,
        recoveryEmail: r.recoveryEmail || null,
        helloAlias: r.helloAlias || null,
        progress: r.progress || null,
        note: r.note || null,
      };
      const existing = await prisma.mailResource.findUnique({ where: { email }, select: { id: true } });
      let resourceId: number;
      if (existing) {
        await prisma.mailResource.update({ where: { id: existing.id }, data });
        resourceId = existing.id;
        updated++;
      } else {
        const created = await prisma.mailResource.create({ data: { ...data, email, workspaceId } });
        resourceId = created.id;
        inserted++;
      }
      // Apply default labels (skip nếu đã có assignment cùng role + target)
      for (const p of labelPairs) {
        const dup = await prisma.mailResourceAssignment.findFirst({
          where: {
            mailResourceId: resourceId,
            assignedRole: p.role,
            ...(p.targetType === 'USER' ? { userId: p.id } : { departmentId: p.id }),
          },
          select: { id: true },
        });
        if (dup) continue;
        await prisma.mailResourceAssignment.create({
          data: {
            mailResourceId: resourceId,
            targetType: p.targetType,
            assignedRole: p.role,
            userId: p.targetType === 'USER' ? p.id : null,
            departmentId: p.targetType === 'DEPT' ? p.id : null,
            assignedBy: session.sub,
          },
        });
        assignmentsCreated++;
      }
      // Auto-assign creator — EVERY session, elevated included (D464 · HF-1: elevated no
      // longer sees all resources, so the creator must hold an assignment to see the row).
      const creatorRole = await creatorAssignedRole(session);
      const dupSelf = await prisma.mailResourceAssignment.findFirst({
        where: { mailResourceId: resourceId, userId: session.sub, assignedRole: creatorRole },
        select: { id: true },
      });
      if (!dupSelf) {
        await prisma.mailResourceAssignment.create({
          data: {
            mailResourceId: resourceId,
            targetType: 'USER',
            userId: session.sub,
            assignedRole: creatorRole,
            assignedBy: session.sub,
          },
        });
        assignmentsCreated++;
      }
    } catch (err) {
      errors.push({ row: i + 1, error: String((err as Error).message).slice(0, 200) });
    }
  }

  await audit(session, {
    action: 'MAIL_RESOURCE.IMPORT', target: 'mail-resource', targetId: 0,
    meta: { inserted, updated, assignmentsCreated, skipped, errorCount: errors.length, defaultsApplied: labelPairs.length },
    ip: ipFromRequest(req),
  });

  return NextResponse.json({
    ok: true,
    stats: { inserted, updated, assignmentsCreated, skipped, errorCount: errors.length },
    errors: errors.slice(0, 20),
  });
}
