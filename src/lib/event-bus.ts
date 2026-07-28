import { EventEmitter } from 'events';

export type BusEvent =
  | { type: 'notification'; userId: number; severity: string; title: string; body?: string; link?: string }
  | { type: 'sync-received'; cid: string | null; deviceId?: string; recordsReceived: number }
  | { type: 'alert-created'; cid: string | null; severity: string; alertId: number; type_: string }
  | { type: 'cycle-progress'; done: number; total: number; currentCid?: string | null }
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
