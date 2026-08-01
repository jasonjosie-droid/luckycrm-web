// Wise Currency — 154 currency + live mid-market rate (endpoint free, không cần API key).
// Cache 10min RAM per (source, target) pair. Port từ LuckyAds lib/currency-convert.js.

type CachedRate = { value: number; fetchedAt: number };
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, CachedRate>();

export async function fetchWiseRate(source: string, target: string): Promise<{ value: number; cached: boolean } | { error: string }> {
  const src = source.toUpperCase();
  const tgt = target.toUpperCase();
  const key = `${src}::${tgt}`;
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) return { value: cached.value, cached: true };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(`https://wise.com/rates/live?source=${src}&target=${tgt}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 LKCRM', 'Accept': 'application/json' },
    });
    if (!res.ok) return { error: `http-${res.status}` };
    const data = await res.json();
    const value = Number(data?.value ?? data?.rate ?? data?.value?.[0] ?? 0);
    if (!Number.isFinite(value) || value <= 0) return { error: 'invalid-rate' };
    cache.set(key, { value, fetchedAt: now });
    return { value, cached: false };
  } catch (err) {
    return { error: (err as Error).message };
  } finally {
    clearTimeout(timer);
  }
}

// Popular currency codes hiển thị đầu dropdown (VND ưu tiên).
export const POPULAR_CURRENCIES = ['VND', 'USD', 'UAH', 'EUR', 'GBP', 'AUD', 'CAD', 'JPY', 'KRW', 'THB', 'PHP', 'SGD', 'HKD'];
