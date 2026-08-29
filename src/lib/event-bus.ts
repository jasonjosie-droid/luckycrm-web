import { EventEmitter } from 'events';

export type BusEvent =
  | { type: 'notification'; userId: number; severity: string; title: string; body?: string; link?: string }
  | { type: 'sync-received'; cid: string | null; deviceId?: string; recordsReceived: number }
  | { type: 'alert-created'; cid: string | null; severity: string; alertId: number; type_: string }
  | { type: 'cycle-progress'; done: number; total: number; currentCid?: string | null }
  // K3c-ACT-UI (2026-08-29 · D297·D301) — realtime activity feed cho /management.
  // workspaceId ở top-level để stream route filter theo ws user (D073 scope) mà
  // không bóc JSON payload; kind whitelist ĐÓNG per src/lib/activity/kinds.mjs.
  | {
      type: 'activity';
      workspaceId: number;
      activity: {
        id: number;
        kind: string;
        source: string;
        targetKind: string | null;
        targetRef: string | null;
        actorUserId: number | null;
        serverTime: string; // ISO — Date serialize trên wire (feedback_unstable_cache HARD)
      };
    }
  | { type: 'ping' };

declare global {
  // eslint-disable-next-line no-var
  var __luckyBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__luckyBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(0);
    globalThis.__luckyBus = bus;
  }
  return globalThis.__luckyBus;
}

export function emitEvent(ev: BusEvent) {
  getBus().emit('event', ev);
  if (ev.type === 'notification') getBus().emit(`user:${ev.userId}`, ev);
}

export function subscribe(handler: (ev: BusEvent) => void, opts: { userId?: number } = {}): () => void {
  const bus = getBus();
  const all = (ev: BusEvent) => handler(ev);
  bus.on('event', all);
  let userOnly: ((ev: BusEvent) => void) | null = null;
  if (opts.userId != null) {
    userOnly = (ev: BusEvent) => handler(ev);
    bus.on(`user:${opts.userId}`, userOnly);
  }
  return () => {
    bus.off('event', all);
    if (userOnly && opts.userId != null) bus.off(`user:${opts.userId}`, userOnly);
  };
}
