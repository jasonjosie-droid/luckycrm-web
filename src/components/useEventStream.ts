'use client';

import { useEffect, useRef } from 'react';

export type StreamEvent =
  | { type: 'hello'; at: number }
  | { type: 'ping'; at: number }
  | { type: 'notification'; userId: number; severity: string; title: string; body?: string; link?: string }
  | { type: 'sync-received'; cid: string | null; deviceId?: string; recordsReceived: number }
  | { type: 'alert-created'; cid: string | null; severity: string; alertId: number; type_: string }
  | { type: 'cycle-progress'; done: number; total: number; currentCid?: string | null };

export function useEventStream(onEvent: (e: StreamEvent) => void) {
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  useEffect(() => {
    let es: EventSource | null = null;
    let retry = 0;
    let cancelled = false;

    function connect() {
      if (cancelled) return;
      es = new EventSource('/api/events/stream');
      es.onmessage = (msg) => {
        try {
          const data = JSON.parse(msg.data) as StreamEvent;
          cbRef.current(data);
        } catch {}
      };
      es.onerror = () => {
        es?.close();
        if (cancelled) return;
        const delay = Math.min(30_000, 1000 * Math.pow(2, retry++));
        setTimeout(connect, delay);
      };
    }

    connect();
    return () => { cancelled = true; es?.close(); };
  }, []);
}
