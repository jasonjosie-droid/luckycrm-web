// CertSpotter CT log API — rate limit 100/day free tier. Timeout 30s.

import { filterSubdomains, type DiscoveryLog } from './index';

export async function discoverViaCertSpotter(log: DiscoveryLog): Promise<string[]> {
  log('info', '  → CertSpotter…');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(
      'https://api.certspotter.com/v1/issuances?domain=getrewardful.com&include_subdomains=true&expand=dns_names',
      { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 LKCRM-Crawler' } },
    );
    if (res.status === 429) {
      log('warning', '  → CertSpotter rate limited.');
      return [];
    }
    const entries: Array<{ dns_names?: string[] }> = await res.json();
    const allNames: string[] = [];
    for (const e of entries) if (e.dns_names) allNames.push(...e.dns_names);
    const subs = filterSubdomains(allNames);
    log('success', `  → CertSpotter: ${subs.length}`);
    return subs;
  } finally {
    clearTimeout(timer);
  }
}
