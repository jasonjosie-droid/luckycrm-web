// Effective workspace I/O · HF-WS-SOURCE (D109·D110 · 2026-08-17).
//
// Hàm chung `resolveEffectiveWorkspaceId(session)` là NGUỒN DUY NHẤT trả
// workspace hiệu dụng đã lọc cho mọi cửa. Trước fix có hai bộ giải mã:
// resolveActiveWorkspace (LỌC) vs getEffectiveRole/scopeWorkspaceId/3 hàm
// access.ts (KHÔNG lọc). Sau fix: mọi non-SYSTEM đi qua đây (RULE-3).
//
// Tên file `effective-workspace-lookup.ts` — KHÔNG trùng basename với
// `effective-workspace.mjs` (luật 8e). Sidecar thuần `.mjs` giữ phần quyết
// định (`pickEffectiveWorkspace`), file này chỉ nạp dữ liệu + gọi hàm thuần.
//
// KHÔNG import từ `./auth` (runtime) và KHÔNG import `./workspace` để tránh
// vòng: `auth.ts` sẽ import file này cho `getEffectiveRole`. Chỉ dùng
// `import type` cho `Session`.

import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from './db';
import type { Session } from './auth';
import { SYSTEM_ROOT_SLUG } from './lpp-token';
import { pickEffectiveWorkspace } from './effective-workspace.mjs';

const WORKSPACE_COOKIE = 'lucky_workspace';

export type EffectiveWorkspaceRole = {
  wsId: number | null;
  wsRole: string | null;
};

async function readCookieWsId(): Promise<number | null> {
  const c = await cookies();
  const raw = c.get(WORKSPACE_COOKIE)?.value;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// D109·D110: NGUỒN DUY NHẤT giải mã workspace hiệu dụng.
// - isElevated (D464 · Block 2a): TRA membership như non-SYSTEM — cookie được
//   VALIDATE theo membership (không còn tin cookie thô = lỗ cross-tenant cũ),
//   nhưng pickEffectiveWorkspace giữ wsRole 'SYSTEM' (role-tier = Block 2b).
// - non-SYSTEM: lọc SYSTEM_ROOT_SLUG cả hai nhánh (cookie-match + fallback).
//
// PERF-01α · V1 · React cache() dedupe cùng session trong 1 request. auth.ts
// getEffectiveRole gọi hàm này ⇒ mọi RSC caller chia sẻ 1 lần DB findMany.
export const resolveEffectiveWorkspaceId = cache(
  async (session: Session): Promise<EffectiveWorkspaceRole> => {
    const cookieWsId = await readCookieWsId();
    const isElevated = !!session.isElevated;
    try {
      const raw = await prisma.membership.findMany({
        where: { userId: session.sub },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        select: {
          role: true,
          isDefault: true,
          workspace: { select: { id: true, slug: true } },
        },
      });
      return pickEffectiveWorkspace({
        isElevated,
        cookieWsId,
        memberships: raw,
        hiddenSlug: SYSTEM_ROOT_SLUG,
      });
    } catch {
      // Deny fail-safe — không giải được workspace ⇒ không có wsRole (kể cả
      // elevated · D458 Block 2b: không còn wsRole 'SYSTEM').
      return { wsId: null, wsRole: null };
    }
  },
);
