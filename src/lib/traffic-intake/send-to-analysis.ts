// K-TRAFFIC-V2-INTAKE-β · nhà chung §5 client-safe helper.
// Consumers: Ads Scanner toolbar (β) · Affiliate Offers bulk (future) · manual paste (future).
// Server endpoint /api/traffic-batches POST authors tenant scope from session (γ scope filter).

export type SendSource = 'ads-scanner' | 'affiliate-offers' | 'manual';

export type SendOpts = {
  source: SendSource;
  domains: string[];
  batchNameHint?: string;
  deepLinkCap?: number;
};

export type SendResult =
  | { kind: 'deep-link'; url: string; domains: string[] }
  | { kind: 'batch'; url: string; batchId: string; domains: string[] };

const DEFAULT_CAP = 20;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

export function normalizeDomains(input: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    const d = trimmed.toLowerCase();
    if (!d) continue;
    if (!DOMAIN_RE.test(d)) continue;
    if (seen.has(d)) continue;
    seen.add(d);
    out.push(d);
  }
  return out;
}

function today(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function sendToTrafficAnalysis(opts: SendOpts): Promise<SendResult> {
  const domains = normalizeDomains(opts.domains);
  const cap = opts.deepLinkCap ?? DEFAULT_CAP;

  if (domains.length <= cap) {
    const url = `/traffic-analysis?domains=${encodeURIComponent(domains.join(','))}`;
    return { kind: 'deep-link', url, domains };
  }

  const name = opts.batchNameHint ?? `${opts.source} ${today()}`;
  const res = await fetch('/api/traffic-batches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, domains }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`traffic-intake: POST /api/traffic-batches failed ${res.status} ${text}`);
  }

  const body = (await res.json().catch(() => null)) as { ok?: boolean; batch?: { id: string } } | null;
  if (!body?.ok || !body.batch?.id) {
    throw new Error(`traffic-intake: POST /api/traffic-batches returned unexpected body`);
  }
  const batchId = body.batch.id;
  return { kind: 'batch', url: `/traffic-analysis?batch=${encodeURIComponent(batchId)}`, batchId, domains };
}
