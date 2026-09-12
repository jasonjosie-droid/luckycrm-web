// K-TRAFFIC-V2-INTAKE-α · D148 nhà chung · client-safe sequential fetch queue.
// AMENDMENT_α §OVERRIDE-E:
//   - Start-to-start rate cap (default 5 RPS · 200ms min gap).
//   - fetch() does NOT throw on 429/503; queue reads Retry-After from resolved Response.
//   - abortSignal propagates into fetcher(domain, {signal}); in-flight abort collects
//     `{ok:false, error:'aborted'}`; queue stops dispatching after abort.
//   - onProgress fires after each result push; `done` is monotonic (1..K).
//   - rpsCap ≤ 0 throws TypeError synchronously (no silent fallback).
// `.mjs` + `.d.mts` sidecar per ARCH §5 8e (testable helper).

const DEFAULT_RPS = 5;

export function parseRetryAfter(header, now = Date.now()) {
  if (header == null) return null;
  const s = String(header).trim();
  if (s.length === 0) return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const asInt = Number(s);
    if (Number.isFinite(asInt) && asInt >= 0) return Math.ceil(asInt);
    return null;
  }
  const asDate = Date.parse(s);
  if (Number.isFinite(asDate)) {
    const delta = Math.ceil((asDate - now) / 1000);
    return delta > 0 ? delta : 0;
  }
  return null;
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(t);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function errMessage(err) {
  if (err && typeof err === 'object') {
    const name = err.name;
    if (name === 'AbortError') return 'aborted';
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

export function fetchQueue(domains, fetcher, opts = {}) {
  if (opts.rpsCap !== undefined && !(typeof opts.rpsCap === 'number' && opts.rpsCap > 0)) {
    throw new TypeError('fetchQueue: rpsCap must be a positive number');
  }
  return _fetchQueueInner(domains, fetcher, opts);
}

async function _fetchQueueInner(domains, fetcher, opts) {
  const rpsCap = opts.rpsCap ?? DEFAULT_RPS;
  const minGapMs = Math.max(1, Math.ceil(1000 / rpsCap));
  const results = [];
  const total = domains.length;
  let lastDispatchAt = 0;

  for (const domain of domains) {
    if (opts.abortSignal?.aborted) break;
    const gap = minGapMs - (Date.now() - lastDispatchAt);
    if (gap > 0) await sleep(gap, opts.abortSignal);
    if (opts.abortSignal?.aborted) break;
    lastDispatchAt = Date.now();

    let entry;
    try {
      let res = await fetcher(domain, { signal: opts.abortSignal });
      if (res.status === 429 || res.status === 503) {
        const retryAfterSecs = parseRetryAfter(res.headers.get('Retry-After')) ?? 0;
        const waitMs = Math.max(retryAfterSecs * 1000, minGapMs);
        await sleep(waitMs, opts.abortSignal);
        if (opts.abortSignal?.aborted) {
          results.push({ domain, ok: false, error: 'aborted', status: res.status });
          opts.onProgress?.(results.length, total);
          break;
        }
        lastDispatchAt = Date.now();
        res = await fetcher(domain, { signal: opts.abortSignal });
      }
      if (res.ok) {
        const data = await res.json();
        entry = { domain, ok: true, data, status: res.status };
      } else {
        entry = { domain, ok: false, error: `HTTP ${res.status}`, status: res.status };
      }
    } catch (err) {
      entry = { domain, ok: false, error: errMessage(err) };
    }
    results.push(entry);
    opts.onProgress?.(results.length, total);
    if (opts.abortSignal?.aborted) break;
  }

  return results;
}
