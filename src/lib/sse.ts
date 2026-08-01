// SSE (Server-Sent Events) helper — cho long-running job stream progress về client.
// Dùng bởi crawler routes (/api/crawl/*), spy scan, bulk-campaign generate.
// Pattern: caller nhận `send()` fn, gọi bao lần tuỳ ý; wrapper tự đóng stream khi worker done.
// Chú ý: Next.js route dùng runtime='nodejs' (không edge) để giữ stream lâu + Postgres access.

export type SseEvent<T = Record<string, unknown>> = { type: string } & T;

export type SseSender = <T extends Record<string, unknown>>(type: string, data?: T) => void;

export type SseWorker = (send: SseSender, abortSignal: AbortSignal) => Promise<void>;

const ENCODER = new TextEncoder();

// Wrap async worker → SSE Response. Keep-alive comment mỗi 15s để proxy (Caddy/Cloudflare) không đóng.
export function sseResponse(worker: SseWorker, req?: Request): Response {
  const controller = new AbortController();
  const stream = new ReadableStream({
    async start(streamController) {
      const send: SseSender = (type, data) => {
        try {
          streamController.enqueue(ENCODER.encode(`data: ${JSON.stringify({ type, ...(data || {}) })}\n\n`));
        } catch { /* client disconnected */ }
      };
      const keepAlive = setInterval(() => {
        try { streamController.enqueue(ENCODER.encode(`: ping\n\n`)); } catch { /* ignore */ }
      }, 15000);
      // Client huỷ (browser đóng tab / fetch abort) → propagate xuống worker qua AbortSignal
      req?.signal?.addEventListener('abort', () => controller.abort(), { once: true });
      try {
        await worker(send, controller.signal);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        send('error', { message: msg });
      } finally {
        clearInterval(keepAlive);
        try { streamController.close(); } catch { /* already closed */ }
      }
    },
    cancel() { controller.abort(); },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
