import { startWebhookListener } from './webhooks';

declare global {
  // eslint-disable-next-line no-var
  var __webhookBooted: boolean | undefined;
}

if (!globalThis.__webhookBooted) {
  startWebhookListener();
  globalThis.__webhookBooted = true;
}
