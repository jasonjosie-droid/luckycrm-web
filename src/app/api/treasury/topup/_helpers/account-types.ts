// K3a-v2 · V-FIX-1 · D90: Loại TK là DANH SÁCH MỞ — nguồn duy nhất là bảng `Taxonomy`
// (kind='ACCOUNT_TYPE'). CẤM hằng danh sách trong code + CẤM CHECK constraint (buộc sửa
// code/migration để thêm loại mới). Validate qua truy vấn Taxonomy — active + scope
// GLOBAL (workspaceId IS NULL) hoặc per-workspace của người ghi.
//
// K-TOPUP-CRUD-α+ γ (2026-09-05 · D354): extracted from ../route.ts to be shared with
// PATCH handler in ../[id]/route.ts.

import { prisma } from '@/lib/db';

export async function loadAccountTypes(workspaceId: number | null): Promise<Set<string>> {
  const rows = await prisma.taxonomy.findMany({
    where: {
      kind: 'ACCOUNT_TYPE',
      active: true,
      OR: [{ workspaceId: null }, ...(workspaceId != null ? [{ workspaceId }] : [])],
    },
    select: { value: true },
    orderBy: { order: 'asc' },
  });
  return new Set(rows.map((r) => r.value));
}
