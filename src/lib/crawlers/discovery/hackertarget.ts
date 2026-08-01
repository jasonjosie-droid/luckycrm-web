// HackerTarget hostsearch — CSV `host,ip`. Free 100/day, timeout 30s.

import { type DiscoveryLog } from './index';

export async function discoverViaHackerTarget(log: DiscoveryLog): Promise<string[]> {
  log('info', '  → HackerTarget…');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch('https://api.hackertarget.com/hostsearch/?q=getrewardful.com', {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 LKCRM-Crawler' },
    });
    const text = await res.text();
    if (text.includes('error') || text.includes('API count exceeded')) {
      log('warning', '  → HackerTarget limited.');
      return [];
    }
    const subs: string[] = [];
    const seen = new Set<string>();
    for (const line of text.split('\n')) {
      const host = line.split(',')[0]?.trim().toLowerCase();
      if (!host || !host.endsWith('.getrewardful.com')) continue;
      const sub = host.slice(0, -'.getrewardful.com'.length);
      if (sub && !seen.has(sub) && /^[a-z0-9-]+$/.test(sub)) {
        seen.add(sub);
        subs.push(sub);
      }
    }
    log('success', `  → HackerTarget: ${subs.length}`);
    return subs;
  } finally {
    clearTimeout(timer);
  }
}
