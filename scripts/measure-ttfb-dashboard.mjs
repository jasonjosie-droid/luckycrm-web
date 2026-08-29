#!/usr/bin/env node
// K2b-v2-FIX · vế ⑥ Response Time · D229 runable command (khuôn K1b
// scripts/measure-ttfb-offer.mjs adapt URL /dashboard).
//
// Đo TTFB /dashboard N lần liên tiếp, output median + p95.
// Jason chạy khi có prod session cookie hoặc tại staging để verify K2b-v2-FIX
// KHÔNG regress performance (2 dòng client-side coerce là 0 server-side impact,
// TTFB trước-sau kỳ vọng ±5%).
//
// Usage:
//   SESSION_COOKIE="<cookie>" node scripts/measure-ttfb-dashboard.mjs [--repeat=5]
//   URL="https://prod.example.com/dashboard" SESSION_COOKIE="..." \
//     node scripts/measure-ttfb-dashboard.mjs --repeat=10
//
// Docker exec Jason prod (dán-là-chạy · memory feedback_prod_measure_runnable_command):
//   docker exec luckycrm_app node -e "(async () => {
//     const {performance} = require('node:perf_hooks');
//     for (let i=0;i<3;i++){
//       const t0=performance.now();
//       const r=await fetch('http://localhost:3000/dashboard',{headers:{cookie:process.env.JASON_SESSION_COOKIE||''}});
//       await r.text();
//       console.log('run '+(i+1)+': '+(performance.now()-t0).toFixed(1)+'ms · '+r.status);
//     }
//   })()"
//
// Vì sao script này là "runnable command" theo D229:
//   Worker cook không thể start dev server + Prisma DB + session infra trong
//   worktree. Đo TTFB thật cần env prod/staging + 1 session token Jason.
//   Script "dán-là-chạy" — Jason chạy tại droplet prod, dán RAW về ship review
//   để verify K2b-v2-FIX 2 dòng client-side KHÔNG regress TTFB server-side.
//
// Ghi chú: fetch native của Node ≥18 (không cần dep external).

import { performance } from 'node:perf_hooks';

const args = process.argv.slice(2);
const repeatArg = args.find((a) => a.startsWith('--repeat='));
const repeat = Number(repeatArg?.split('=')[1] ?? 5);

const URL_STR = process.env.URL ?? 'http://localhost:3000/dashboard';
const COOKIE = process.env.SESSION_COOKIE ?? '';

if (!COOKIE) {
  console.warn('[warn] SESSION_COOKIE trống — request có thể bị redirect /login (requireSession page.tsx:35). Đo TTFB /login khác đo TTFB /dashboard.');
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
