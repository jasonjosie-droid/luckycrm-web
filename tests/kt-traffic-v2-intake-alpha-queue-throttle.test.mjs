// K-TRAFFIC-V2-INTAKE-α · fetch-queue behavior (start-to-start · 429/503 · abort · progress).
// AMENDMENT_α §OVERRIDE-E:
//   - Gap = start-to-start (not end-to-start).
//   - 429/503 read Retry-After from RESOLVED Response (not thrown).
//   - Abort: signal propagates into fetcher; queue stops; in-flight aborted call → {ok:false, error:'aborted'}.
//   - Progress: done sequence [1..N] on full run.
//   - rpsCap ≤ 0 throws TypeError synchronously.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchQueue, parseRetryAfter } from '../src/lib/traffic-intake/fetch-queue.mjs';

function makeResponse({ status = 200, headers = {}, body = { ok: true } } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        const key = String(name).toLowerCase();
        for (const k of Object.keys(headers)) {
          if (k.toLowerCase() === key) return headers[k];
        }
        return null;
      },
    },
    async json() {
      return body;
    },
  };
}

test('QT-01 · parseRetryAfter accepts numeric seconds', () => {
  assert.equal(parseRetryAfter('5'), 5);
  assert.equal(parseRetryAfter('0'), 0);
  assert.equal(parseRetryAfter('120'), 120);
});

test('QT-02 · parseRetryAfter returns null for null/empty/junk', () => {
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter(undefined), null);
  assert.equal(parseRetryAfter(''), null);
  assert.equal(parseRetryAfter('not-a-number'), null);
});

test('QT-03 · parseRetryAfter accepts HTTP-date form (RFC 7231)', () => {
  const now = Date.UTC(2026, 8, 12, 0, 0, 0);
  const future = new Date(now + 10_000).toUTCString();
  const secs = parseRetryAfter(future, now);
  assert.ok(secs !== null && secs >= 9 && secs <= 11, `expected ~10s, got ${secs}`);
});

test('QT-04 · rpsCap ≤ 0 throws TypeError synchronously (no silent fallback)', () => {
  assert.throws(() => fetchQueue(['a.com'], async () => makeResponse(), { rpsCap: 0 }), TypeError);
  assert.throws(() => fetchQueue(['a.com'], async () => makeResponse(), { rpsCap: -3 }), TypeError);
  assert.throws(() => fetchQueue(['a.com'], async () => makeResponse(), { rpsCap: Number.NaN }), TypeError);
});

test('QT-05 · undefined rpsCap falls back to default 5 silently', async () => {
  const results = await fetchQueue(['a.com'], async () => makeResponse({ body: { hit: 'a' } }));
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, true);
});

test('QT-06 · start-to-start gap ≥ minGapMs for successive dispatches (rpsCap=100 · 10ms min)', async () => {
  const times = [];
  const fetcher = async () => {
    times.push(Date.now());
    return makeResponse({ body: { ok: true } });
  };
  await fetchQueue(['a.com', 'b.com', 'c.com'], fetcher, { rpsCap: 100 });
  assert.equal(times.length, 3);
  const gap1 = times[1] - times[0];
  const gap2 = times[2] - times[1];
  assert.ok(gap1 >= 9, `expected gap1 ≥ 9ms, got ${gap1}`);
  assert.ok(gap2 >= 9, `expected gap2 ≥ 9ms, got ${gap2}`);
});

test('QT-07 · 429 resolved-Response with Retry-After header waits ≥ retryAfter*1000 before retry', async () => {
  let call = 0;
  const times = [];
  const fetcher = async () => {
    times.push(Date.now());
    call++;
    if (call === 1) return makeResponse({ status: 429, headers: { 'Retry-After': '1' } });
    return makeResponse({ body: { ok: true } });
  };
  await fetchQueue(['a.com'], fetcher, { rpsCap: 100 });
  assert.equal(call, 2, 'fetcher retried once');
  const retryGap = times[1] - times[0];
  assert.ok(retryGap >= 900, `expected retry gap ≥ 900ms, got ${retryGap}`);
});

test('QT-08 · 503 resolved-Response with Retry-After header waits ≥ retryAfter*1000 before retry', async () => {
  let call = 0;
  const times = [];
  const fetcher = async () => {
    times.push(Date.now());
    call++;
    if (call === 1) return makeResponse({ status: 503, headers: { 'Retry-After': '1' } });
    return makeResponse({ body: { served: true } });
  };
  const results = await fetchQueue(['a.com'], fetcher, { rpsCap: 100 });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, true);
  const retryGap = times[1] - times[0];
  assert.ok(retryGap >= 900, `expected retry gap ≥ 900ms, got ${retryGap}`);
});

test('QT-09 · non-2xx non-429/503 status collects as error with status', async () => {
  const fetcher = async () => makeResponse({ status: 500 });
  const results = await fetchQueue(['a.com'], fetcher, { rpsCap: 100 });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, false);
  assert.equal(results[0].error, 'HTTP 500');
  assert.equal(results[0].status, 500);
});

test('QT-10 · onProgress fires with monotonic done sequence [1..N] on full run', async () => {
  const observed = [];
  const fetcher = async () => makeResponse({ body: { ok: true } });
  const domains = ['a.com', 'b.com', 'c.com', 'd.com'];
  await fetchQueue(domains, fetcher, {
    rpsCap: 100,
    onProgress: (done, total) => observed.push({ done, total }),
  });
  assert.deepEqual(observed.map((p) => p.done), [1, 2, 3, 4]);
  assert.ok(observed.every((p) => p.total === 4));
});

test('QT-11 · abort mid-queue stops dispatching (results.length ≤ N; no further fetcher calls)', async () => {
  const ctrl = new AbortController();
  let calls = 0;
  const fetcher = async (domain) => {
    calls++;
    if (calls === 3) queueMicrotask(() => ctrl.abort());
    return makeResponse({ body: { d: domain } });
  };
  const results = await fetchQueue(
    ['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com'],
    fetcher,
    { rpsCap: 100, abortSignal: ctrl.signal },
  );
  assert.ok(results.length <= 6, `expected ≤ 6 results, got ${results.length}`);
  assert.ok(calls <= 4, `expected ≤ 4 fetcher calls after abort at 3rd, got ${calls}`);
  assert.ok(results.length >= 3, `at least the 3 pre-abort dispatches complete`);
});

test('QT-12 · in-flight fetcher throwing AbortError collects as {ok:false, error:"aborted"}', async () => {
  const ctrl = new AbortController();
  const fetcher = async (_domain, opts) => {
    ctrl.abort();
    const err = new Error('aborted by test');
    err.name = 'AbortError';
    // Simulate a real fetch that respects the signal by throwing AbortError.
    if (opts.signal?.aborted) throw err;
    return makeResponse();
  };
  const results = await fetchQueue(['a.com'], fetcher, { rpsCap: 100, abortSignal: ctrl.signal });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, false);
  assert.equal(results[0].error, 'aborted');
});

test('QT-13 · errors thrown by fetcher captured as {ok:false, error}', async () => {
  const fetcher = async () => {
    throw new Error('boom');
  };
  const results = await fetchQueue(['a.com'], fetcher, { rpsCap: 100 });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, false);
  assert.equal(results[0].error, 'boom');
});

test('QT-14 · fetcher receives {signal} in opts (AbortSignal propagated)', async () => {
  let receivedSignal = null;
  const ctrl = new AbortController();
  const fetcher = async (_d, opts) => {
    receivedSignal = opts?.signal ?? null;
    return makeResponse();
  };
  await fetchQueue(['a.com'], fetcher, { rpsCap: 100, abortSignal: ctrl.signal });
  assert.ok(receivedSignal !== null, 'fetcher received signal in opts');
  assert.equal(receivedSignal, ctrl.signal);
});
