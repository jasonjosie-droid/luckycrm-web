import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { normalizeDomain } from '@/lib/domain-normalize.mjs';
import {
  validateProjectCode,
  suggestNextProjectCode,
} from '@/lib/offers/project-code-rules.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// K7d · V3 (2026-08-17 · D112 · D99 vế 3)
// GET /api/offers/code-check?code=<xxx>&domain=<yyy>
//
// Cửa kiểm mã + domain cho form /affiliate-offers/new (đỡ ma sát UI).
// CẤM coi đây là cổng — POST /api/offers vẫn validate lần cuối (client kiểm
// có thể bị bypass · phải đóng ở server · V5).
//
// Gate LEADER+ (khớp POST /api/offers).
//
// Luật domain khớp partial unique SQL raw:
//   `(workspaceId, LOWER(landingDomain)) WHERE parentOfferId IS NULL
//    AND landingDomain <> ''`
// (migration 20260809000000_cockpit_a_project_schema/migration.sql:102-104)
// Prisma queryMode='insensitive' cho LOWER(), lọc parentOfferId=null và
// landingDomain != '' để SQL ↔ app CÙNG LUẬT (feedback_sql_guard_index_same_law).

export async function GET(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const rawCode = searchParams.get('code') || '';
  const rawDomain = searchParams.get('domain') || '';

  const workspaceId = await writeWorkspaceId(session);

  // Nạp toàn bộ projectCode đã có trong workspace (kể cả mã con cho luật cướp
  // họ). Không lọc theo parentOfferId — mã con hợp lệ cũng chiếm họ.
  const existingRows = await prisma.affiliateOffer.findMany({
    where: {
      workspaceId,
      projectCode: { not: null },
    },
    select: { projectCode: true },
  });
  const existingCodes: string[] = [];
  for (const r of existingRows) {
    if (typeof r.projectCode === 'string' && r.projectCode.length > 0) {
      existingCodes.push(r.projectCode);
    }
  }

  // (a) codeCheck — chỉ tính nếu user nhập
  let codeOk: boolean | null = null;
  let codeReason: string | undefined;
  let codeConflict: string | undefined;
  if (rawCode) {
    const v = validateProjectCode(rawCode, { existingCodes });
    codeOk = v.ok;
    if (!v.ok) {
      codeReason = v.reason;
      if ('conflict' in v) codeConflict = v.conflict;
    }
  }

  // (b) suggestion — từ domain (nếu có), tự lọc theo existingCodes
  const domain = normalizeDomain(rawDomain);
  const suggestion = domain
    ? (suggestNextProjectCode(domain, { existingCodes }) || null)
    : null;

  // (c) domainCheck — khớp partial unique SQL: LOWER + parentOfferId IS NULL
  //     + landingDomain <> '' (SQL ↔ app cùng luật)
  let domainOk: boolean | null = null;
  let domainConflict: { id: number; offerName: string } | null = null;
  if (domain) {
    const existingOffer = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId,
        landingDomain: { equals: domain, mode: 'insensitive' },
        parentOfferId: null,
        NOT: { landingDomain: '' },
      },
      select: { id: true, offerName: true },
    });
    if (existingOffer) {
      domainOk = false;
      domainConflict = existingOffer;
    } else {
      domainOk = true;
    }
  }

  return NextResponse.json({
    ok: true,
    codeOk,
    codeReason,
    codeConflict,
    domainOk,
    domainConflict,
    suggestion,
  });
}
