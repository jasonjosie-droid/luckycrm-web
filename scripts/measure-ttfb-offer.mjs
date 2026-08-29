#!/usr/bin/env node
// K1b · vế ⑥ Response Time · D229 runable command (Lối β · MASTER c6 phán 29/08).
//
// Đo TTFB /affiliate-offers/[id] N lần liên tiếp, output median + p95.
// Jason chạy khi có prod session cookie hoặc tại staging.
//
// Usage:
//   SESSION_COOKIE="<cookie>" OFFER_ID=<id> node scripts/measure-ttfb-offer.mjs [--repeat=5]
//   URL="https://prod.example.com/affiliate-offers/1" SESSION_COOKIE="..." \
//     node scripts/measure-ttfb-offer.mjs --repeat=10
//
// Vì sao script này là "runnable command" theo D229:
//   Worker cook không thể start dev server + Prisma DB + session infra trong
//   worktree. Đo TTFB thật cần env prod/staging + 1 session token thật + 1
//   offer id thật. Script này là "lệnh dán-là-chạy" (memory
//   feedback_prod_measure_runnable_command) — Jason chạy tại droplet prod
//   khi có golive, dán RAW về ship review.
//
// Ghi chú: fetch native của Node ≥18 (không cần dep external).

import { performance } from 'node:perf_hooks';

const args = process.argv.slice(2);
const repeatArg = args.find((a) => a.startsWith('--repeat='));
const repeat = Number(repeatArg?.split('=')[1] ?? 5);

const OFFER_ID = process.env.OFFER_ID ?? '1';
const URL_STR = process.env.URL ?? `http://localhost:3000/affiliate-offers/${OFFER_ID}`;
const COOKIE = process.env.SESSION_COOKIE ?? '';

if (!COOKIE) {
  console.warn('[warn] SESSION_COOKIE trống — request có thể bị redirect /login (khối auth). Đo TTFB /login khác đo TTFB /affiliate-offers/[id].');
}

const url = new URL(URL_STR);
console.log(`Measuring TTFB · ${url.toString()} · repeat=${repeat}`);

const runs = [];
for (let i = 0; i < repeat; i++) {
  const t0 = performance.now();
  let status = 0;
  let err = null;
  try {
    const res = await fetch(url, { headers: COOKIE ? { cookie: COOKIE } : {}, redirect: 'manual' });
    status = res.status;
    await res.text();
  } catch (e) {
    err = e;
  }
  const t1 = performance.now();
  const dur = t1 - t0;
  runs.push(dur);
  const errNote = err ? ` · error: ${err.message}` : '';
  console.log(`run ${i + 1}: ${dur.toFixed(1)}ms · status ${status}${errNote}`);
}

runs.sort((a, b) => a - b);
const median = runs[Math.floor(runs.length / 2)];
const p95Idx = Math.min(runs.length - 1, Math.floor(runs.length * 0.95));
const p95 = runs[p95Idx];
const meanMs = runs.reduce((s, v) => s + v, 0) / runs.length;

console.log(`\nsummary · n=${repeat} · mean=${meanMs.toFixed(1)}ms · median=${median.toFixed(1)}ms · p95=${p95.toFixed(1)}ms · min=${runs[0].toFixed(1)}ms · max=${runs[runs.length - 1].toFixed(1)}ms`);
