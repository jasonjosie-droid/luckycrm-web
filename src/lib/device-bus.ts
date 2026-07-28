import { EventEmitter } from 'events';

export type DeviceCommandEvent = {
  type: 'command';
  id: number;
  kind: string;
  payload: Record<string, unknown> | null;
  issuedAt: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __luckyDeviceBus: EventEmitter | undefined;
}

function bus(): EventEmitter {
  if (!globalThis.__luckyDeviceBus) {
    const b = new EventEmitter();
    b.setMaxListeners(0);
    globalThis.__luckyDeviceBus = b;
  }
  return globalThis.__luckyDeviceBus;
}

export function emitDeviceCommand(deviceId: string, ev: DeviceCommandEvent) {
  bus().emit(`device:${deviceId}`, ev);
}

export function subscribeDevice(deviceId: string, handler: (ev: DeviceCommandEvent) => void): () => void {
  const key = `device:${deviceId}`;
  bus().on(key, handler);
  return () => { bus().off(key, handler); };
}
