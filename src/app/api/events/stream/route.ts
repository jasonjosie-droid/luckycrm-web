import { requireSession } from '@/lib/auth';
import { subscribe, type BusEvent } from '@/lib/event-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireSession();

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (data: BusEvent | { type: string; at: number }) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`)); } catch {}
      };

      send({ type: 'hello', at: Date.now() });

      const unsubGlobal = subscribe((ev) => {
        if (ev.type === 'notification' && ev.userId !== session.sub) return;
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
