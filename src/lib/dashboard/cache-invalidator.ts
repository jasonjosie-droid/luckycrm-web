// Dashboard v1 Phase B · cache-tag invalidator (patch P13).
// PLAN §6.B.6 · RULE-8 broad + per-user tag pair.
//
// Callers (verified 2026-08-04):
//   - src/lib/sync-upsert.ts               (end of upsertEnvelope + close-book hook)
//   - src/app/api/treasury/expense/route.ts (POST create)
//   - src/app/api/settings/view-mode/route.ts (per-user, on viewmode switch)
// The PLAN's fourth site — src/app/api/admin/membership/** — is not yet a
// route in this codebase; skipped intentionally (Rule 7 KISS). Follow-up when
// admin membership CRUD lands.

import { revalidateTag } from 'next/cache';

export const DASHBOARD_V1_BROAD_TAG = 'dashboard-v1';
export const dashboardV1UserTag = (userId: number) => `dashboard-v1-user-${userId}`;

export function invalidateDashboardBroad(): void {
  try {
    revalidateTag(DASHBOARD_V1_BROAD_TAG);
  } catch {
    // revalidateTag throws outside a request scope (e.g. cron). Broad cache
    // will time out via the 5-min TTL anyway; swallow so callers stay safe.
  }
}

export function invalidateDashboardUser(userId: number): void {
  if (!Number.isFinite(userId) || userId <= 0) return;
  try {
    revalidateTag(dashboardV1UserTag(userId));
  } catch {
    /* same rationale as broad */
  }
}
