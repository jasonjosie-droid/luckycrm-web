import { requireSession } from '@/lib/auth';
import { subscribe, type BusEvent } from '@/lib/event-bus';
import { visibleCidList } from '@/lib/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireSession();
  // audit-wave-2 F-20: snapshot visible CIDs at subscribe time (null = SYSTEM,
  // see all events). Non-SYSTEM only receives events for CIDs in own workspace.
  // Notification events already filtered by userId; other events filtered by cid.
  const visibleCids = await visibleCidList(session);
  const cidSet = visibleCids ? new Set(visibleCids) : null;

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
