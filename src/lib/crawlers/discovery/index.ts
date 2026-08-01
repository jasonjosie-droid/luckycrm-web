// Subdomain discovery merger — cho Rewardful (crt.sh + certspotter + hackertarget seeds).
// Parallel Promise.allSettled → source nào fail cũng không block source khác.
// Filter: chỉ giữ subdomain match `^[a-z0-9]([a-z0-9-]*[a-z0-9])?$`, length ≥ 2, không trong EXCLUDED.

import { discoverViaCrtSh } from './crt-sh';
import { discoverViaCertSpotter } from './certspotter';
import { discoverViaHackerTarget } from './hackertarget';

const EXCLUDED = new Set([
  'getrewardful', 'www', 'app', 'api', 'cdn', 'mail', 'email',
  'staging', 'dev', 'test', 'status', 'docs', 'help', 'blog',
  'marketplace-listing-tool', 'assets', 'static', 'img', 'images',
  'admin', 'dashboard', 'billing', 'support', 'ns1', 'ns2',
]);

export type DiscoveryLog = (level: 'info' | 'warning' | 'success', message: string) => void;

export type DiscoveryResult = {
  subdomains: string[];
  sources: { crt: number; certspotter: number; hackertarget: number };
};

// Filter + dedupe subdomain from raw name strings.
export function filterSubdomains(names: string[], suffix = '.getrewardful.com'): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    for (let name of String(raw).split(/[\n,\s]+/)) {
      name = name.trim().toLowerCase();
      if (name.startsWith('*.')) name = name.slice(2);
      if (!name.endsWith(suffix) || name === suffix.slice(1)) continue;
      const sub = name.slice(0, -suffix.length);
      if (!sub || EXCLUDED.has(sub) || seen.has(sub)) continue;
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(sub)) continue;
      seen.add(sub);
      out.push(sub);
    }
  }
  return out;
}

// Merge 3 source discoveries + seed list.
export async function discoverRewardfulSubdomains(seed: string[], log: DiscoveryLog): Promise<DiscoveryResult> {
  const [crt, cs, ht] = await Promise.allSettled([
    discoverViaCrtSh(log),
    discoverViaCertSpotter(log),
    discoverViaHackerTarget(log),
  ]);
  const merged = new Set<string>(seed);
  const counts = { crt: 0, certspotter: 0, hackertarget: 0 };
  if (crt.status === 'fulfilled') { crt.value.forEach((s) => merged.add(s)); counts.crt = crt.value.length; }
  else log('warning', `crt.sh failed: ${crt.reason?.message || crt.reason}`);
  if (cs.status === 'fulfilled') { cs.value.forEach((s) => merged.add(s)); counts.certspotter = cs.value.length; }
  else log('warning', `certspotter failed: ${cs.reason?.message || cs.reason}`);
  if (ht.status === 'fulfilled') { ht.value.forEach((s) => merged.add(s)); counts.hackertarget = ht.value.length; }
  else log('warning', `hackertarget failed: ${ht.reason?.message || ht.reason}`);
  const subdomains = [...merged]
    .filter((s) => !EXCLUDED.has(s) && s.length > 1 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(s))
    .sort();
  return { subdomains, sources: counts };
}
