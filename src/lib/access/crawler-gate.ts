// Role gate cho Crawler module (P0.6).
// APPROVED 2026-08-01 by user:
//   TRIGGER (crawl / spy scan / bulk campaign gen): MASTERMIND + OWNER + ADMIN + MANAGER (=LEADER concept)
//   VIEW    (danh sách / detail):                    tất cả role có session
// STAFF không có trong ROLES enum (chỉ MailResourceAssignment) — mặc định = VIEWER.

import type { Session } from '../auth';
import { hasAtLeast } from '../auth';

export type CrawlerAction = 'trigger' | 'view';

export function canCrawlAction(role: string, action: CrawlerAction): boolean {
  if (action === 'view') return true;                          // mọi session xem được
  if (role === 'MASTERMIND') return true;                      // bypass, không nằm trong enum ROLES
  return hasAtLeast(role, 'MANAGER');                          // OWNER/ADMIN/MANAGER
}

// API-side gate: check API role. Return Session or 401/403 Response.
export function checkCrawlApiRole(action: CrawlerAction, session: Session | null): Response | Session {
  if (!session) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!canCrawlAction(session.role, action)) {
    return new Response(JSON.stringify({ ok: false, error: 'forbidden', need: 'MASTERMIND|OWNER|ADMIN|MANAGER' }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return session;
}
