// crt.sh Certificate Transparency log query — trả list SAN name cho `*.getrewardful.com`.
// Đôi khi rất chậm hoặc trả HTML lỗi → timeout 120s + defensive parse.

import { filterSubdomains, type DiscoveryLog } from './index';

export async function discoverViaCrtSh(log: DiscoveryLog): Promise<string[]> {
  log('info', '  → crt.sh (timeout 120s)…');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch('https://crt.sh/?q=%25.getrewardful.com&output=json', {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 LKCRM-Crawler' },
    });
    const text = await res.text();
    if (text.startsWith('<') || text.startsWith('<!')) {
      log('warning', '  → crt.sh trả HTML (error), skip.');
      return [];
    }
    let entries: Array<{ name_value?: string }>;
    try { entries = JSON.parse(text); } catch {
      log('warning', '  → crt.sh JSON parse fail.');
      return [];
    }
    const subs = filterSubdomains(entries.map((e) => e.name_value || ''));
    log('success', `  → crt.sh: ${subs.length}`);
    return subs;
  } finally {
    clearTimeout(timer);
  }
}
