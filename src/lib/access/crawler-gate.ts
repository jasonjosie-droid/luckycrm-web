// Role gate cho Crawler module (P0.6).
// APPROVED 2026-08-01 by user:
//   TRIGGER (crawl / spy scan / bulk campaign gen): SYSTEM + OWNER + ADMIN + MANAGER (=LEADER concept)
//   VIEW    (danh sách / detail):                    tất cả role có session
// STAFF không có trong ROLES enum (chỉ MailResourceAssignment) — mặc định = VIEWER.
//
// C6 fix (2026-08-03): previously read session.role (the global User.role JWT
// claim, deprecated per RBAC decision R-D3). Now goes through hasWsRole which
// resolves the active workspace's Membership.role — so a user's trigger tier in
// workspace A does NOT bleed into workspace B where they are just a member.

import type { Session } from '../auth';
import { hasWsRole } from '../auth';

export type CrawlerAction = 'trigger' | 'view';

// API-side gate: check per-workspace role. Return Session or 401/403 Response.
// NB: async — previous synchronous signature used the stale global User.role.
export async function checkCrawlApiRole(action: CrawlerAction, session: Session | null): Promise<Response | Session> {
  if (!session) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (action === 'view') return session; // mọi session view được
  // TRIGGER: SYSTEM bypass or workspace MANAGER+ (hasWsRole handles SYSTEM internally).
  if (!(await hasWsRole(session, 'MANAGER'))) {
    return new Response(JSON.stringify({ ok: false, error: 'forbidden', need: 'SYSTEM|OWNER|ADMIN|MANAGER' }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return session;
}
