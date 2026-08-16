// K7a-v2 · FIX-1 — Adapter: giữ query có Prisma type + re-export hàm thuần từ `.mjs`.
//
// Hàm thuần (`SINGLE_LEVEL_KINDS`, `BRANCHED_KINDS`, `ACCOUNT_TYPE_ITEM`, `buildDatabaseItems`)
// sống ở `@/lib/taxonomy/database-items.mjs` để test ESM import hàng thật (luật 8d).
// File này chỉ giữ phần **có phụ thuộc Prisma type** (`activeNicheMajorsQuery`) và **re-export**
// để `page.tsx`/`DatabaseTab.tsx` không phải sửa import (khuôn `role-rank.mjs` ↔ `auth.ts`).

export {
  SINGLE_LEVEL_KINDS,
  ACCOUNT_TYPE_ITEM,
  BRANCHED_KINDS,
  buildDatabaseItems,
} from '@/lib/taxonomy/database-items.mjs';
export type { DatabaseItem } from '@/lib/taxonomy/database-items.mjs';

/**
 * Chữ ký query đọc active NICHE_MAJOR — trả về where + orderBy để page RSC gọi
 * `prisma.taxonomy.findMany({ ...args, select: { value: true } })` trực tiếp
 * (né type-mismatch giữa PrismaClient gốc và DynamicClientExtension đã wrap).
 * K7a-v2 phạm vi cha = global (workspaceId=NULL) — sheet Database chỉ có nhánh global;
 * nếu sau này Founder tạo nhánh per-ws, gộp OR sẽ trả đúng.
 */
export function activeNicheMajorsQuery(workspaceId: number | null) {
  return {
    where: {
      kind: 'NICHE_MAJOR' as const,
      active: true,
      OR: [{ workspaceId: null }, ...(workspaceId != null ? [{ workspaceId }] : [])],
    },
    orderBy: [{ order: 'asc' as const }, { value: 'asc' as const }],
  };
}
