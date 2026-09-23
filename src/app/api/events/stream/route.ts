import { requireSession } from '@/lib/auth';
import { subscribe, type BusEvent } from '@/lib/event-bus';
import { visibleCidList } from '@/lib/access';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { hasPermission } from '@/lib/permissions/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireSession();
  // audit-wave-2 F-20 + D464 (Block 2a): snapshot visible CIDs at subscribe time.
  // Every session — incl. elevated — only receives events for CIDs in its own
  // workspace (visibleCidList → access.ts, now membership-validated for isElevated).
  // Notification events already filtered by userId; other events filtered by cid.
  const visibleCids = await visibleCidList(session);
  const cidSet = visibleCids ? new Set(visibleCids) : null;
  // K3c-ACT-UI (2026-08-29 · D297·D301·D073) + D464 (Block 2a) — activity filter:
  //   · workspaceId TỪ SERVER (resolveActiveWorkspace) — CẤM nhận từ client (ARCH §2.3).
  //   · MỌI session (kể cả elevated) chỉ nhận activity của ws mình.
  //   · Không có active ws ⇒ KHÔNG nhận activity (không còn nhánh SYSTEM all-tenant).
  //   · `canReadActivity` isElevated-clause = capability gate (Block 2b · logged).
  const activityWs = await resolveActiveWorkspace(session);
  const activityWsId = activityWs?.id ?? null;
  const canReadActivity = session.isElevated || (await hasPermission(session, 'activity_log'));

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (data: BusEvent | { type: string; at: number }) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`)); } catch {}
      };

      send({ type: 'hello', at: Date.now() });

      const unsubGlobal = subscribe((ev) => {
        // Per-user notification filter (existing).
        if (ev.type === 'notification' && ev.userId !== session.sub) return;
        // F-20: filter CID-tagged events by visible set. SYSTEM (cidSet===null) bypass.
        if (cidSet !== null) {
          if (ev.type === 'sync-received' || ev.type === 'alert-created') {
            if (ev.cid && !cidSet.has(ev.cid)) return;
            // cid=null = system-wide (e.g. cross-tenant sync) → drop for non-SYSTEM.
            if (ev.cid === null) return;
          }
          if (ev.type === 'cycle-progress') {
            if (ev.currentCid && !cidSet.has(ev.currentCid)) return;
            // cycle-progress without currentCid = general progress → allow for non-SYSTEM.
          }
        }
        // K3c-ACT-UI (D297·D301·D073) + D464 (Block 2a) — activity events: only
        // to viewers with the activity_log capability AND ws match. No active ws
        // (activityWsId===null) ⇒ drop (no more SYSTEM all-tenant bypass).
        if (ev.type === 'activity') {
          if (!canReadActivity) return;
          if (activityWsId === null || ev.workspaceId !== activityWsId) return;
        }
        send(ev);
      });

      const heartbeat = setInterval(() => send({ type: 'ping', at: Date.now() }), 25_000);

      const cleanup = () => {
        clearInterval(heartbeat);
        unsubGlobal();
        try { controller.close(); } catch {}
      };
      (controller as ReadableStreamDefaultController & { _cleanup?: () => void })._cleanup = cleanup;
    },
    cancel() {
      const ctrl = this as unknown as ReadableStreamDefaultController & { _cleanup?: () => void };
      ctrl._cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
