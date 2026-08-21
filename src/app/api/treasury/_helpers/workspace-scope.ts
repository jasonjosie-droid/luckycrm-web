// K9b · V2 · shared helper — kiểm ownership row theo workspace (opaque 404 khuôn K9a).
//
// Dùng cho `/api/treasury/accounts/[id]` + `/api/treasury/transfers/[id]` (và bất kỳ
// row-scoped treasury endpoint tương lai). Trước đây inline ⇒ K14s2 baseline bắt
// symbol duplicate. Nhà chung: cùng shape "findUnique + so workspaceId + opaque 404".
//
// Ranh giới: helper KHÔNG chạm auth (caller đã checkApiRole trước).
// Opaque 404 vs 403: K9a memory · tránh leak tồn tại cross-workspace.
//
// K6-α · V4 (2026-08-21 · K9b memory landmine 3 cleaner API):
//   Chấp nhận `T | null | undefined` — Prisma `findUnique` trả `T | null`, một số
//   lookup trả `undefined`. Chấp nhận cả hai ⇒ caller không cần `?? null` phòng
//   thủ. Backward compat 100% với K9b callers (T | null vẫn khớp union rộng hơn).
//   Overload thứ hai (`assertRowOwnershipById(session, model, id)` tự fetch) TREO
//   tới K6-β khi có consumer thứ hai cần (YAGNI · câu 7 vế 2 Chặt Chẽ).

import { NextResponse } from 'next/server';
import type { Session } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';

type OwnershipResult<T> =
  | { row: T; guard: null }
  | { row: null; guard: Response };

/**
 * Kiểm row (đã fetch trước) thuộc workspace của session hay không.
 * SYSTEM view=all (ws=undefined) bypass · trả row nguyên.
 * Non-SYSTEM: ws khác ⇒ opaque 404.
 * row=null/undefined ⇒ opaque 404 (không tồn tại).
 */
export async function assertRowOwnership<T extends { workspaceId: number }>(
  session: Session,
  row: T | null | undefined,
): Promise<OwnershipResult<T>> {
  if (!row) return { row: null, guard: NextResponse.json({ ok: false, error: 'not found' }, { status: 404 }) };
  const ws = await scopeWorkspaceId(session);
  if (ws !== undefined && row.workspaceId !== ws) {
    return { row: null, guard: NextResponse.json({ ok: false, error: 'not found' }, { status: 404 }) };
  }
  return { row, guard: null };
}
