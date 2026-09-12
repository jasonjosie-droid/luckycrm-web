// K-TRAFFIC-V2-γ · Fire-and-forget auto-call /api/ads-scanner/scan cho TC1 (D392 · lối B).
// windowDays fixed 45 (D390) · format='TEXT' · timeout 30s hard cap · KHÔNG throw.

export interface AdsScannerCountResult {
  advertisers: number;
  creatives: number;
  error?: string;
}

const HARD_TIMEOUT_MS = 30_000;

export async function callAdsScannerFor(
  domain: string,
  signal?: AbortSignal,
): Promise<AdsScannerCountResult> {
  if (!domain || !domain.trim()) {
    return { advertisers: 0, creatives: 0, error: 'empty-domain' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort('timeout'), HARD_TIMEOUT_MS);
  const externalAbort = () => controller.abort('aborted');
  if (signal) signal.addEventListener('abort', externalAbort, { once: true });

  try {
    const res = await fetch('/api/ads-scanner/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'domain',
        targets: [domain],
        format: 'TEXT',
        windowDays: 45,
      }),
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      return { advertisers: 0, creatives: 0, error: `HTTP ${res.status}` };
    }

    // SSE stream — read events, parse `enriched` payload for advertiser/creative count.
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let advertisers = 0;
    let creatives = 0;
    let sawEnriched = false;

    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const raw of parts) {
        const eventLine = raw.split('\n').find((l) => l.startsWith('event:'));
        const dataLine = raw.split('\n').find((l) => l.startsWith('data:'));
        if (!eventLine || !dataLine) continue;
        const ev = eventLine.slice('event:'.length).trim();
        const dataRaw = dataLine.slice('data:'.length).trim();
        try {
          const data = JSON.parse(dataRaw);
          if (ev === 'enriched') {
            sawEnriched = true;
            advertisers = Number(data?.advertisers ?? data?.advertiserCount ?? 0);
            creatives = Number(data?.creatives ?? data?.creativeCount ?? 0);
          }
          if (ev === 'failed') {
            return { advertisers: 0, creatives: 0, error: String(data?.error ?? 'failed') };
          }
        } catch {
          /* skip malformed */
        }
      }
    }

    if (!sawEnriched) {
      return { advertisers: 0, creatives: 0, error: 'no-enriched-event' };
    }
    return { advertisers, creatives };
  } catch (err) {
    const reason = controller.signal.aborted ? String(controller.signal.reason ?? 'aborted') : (err as Error)?.message ?? 'unknown';
    if (reason === 'timeout') return { advertisers: 0, creatives: 0, error: 'timeout' };
    if (reason === 'aborted') return { advertisers: 0, creatives: 0, error: 'aborted' };
    return { advertisers: 0, creatives: 0, error: reason };
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', externalAbort);
  }
}
