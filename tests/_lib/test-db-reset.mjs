#!/usr/bin/env node
// SHARED · sanctioned reset+seed path · K-DS-GUARD LÔ 0 · 0.a · MASTER B+ correction 4.
//
// The only sanctioned way for the render harness (or any future test that provisions
// a test database) to run `prisma db push --force-reset && prisma db seed`. It:
//   1) Loads the safety rail from test-db-safety.mjs and REFUSES (exit 2) unless
//      DATABASE_URL_TEST is set, differs from DATABASE_URL, and its db name ends `_test`.
//   2) Spawns `npm run reset` with `DATABASE_URL` set to the value of
//      DATABASE_URL_TEST — so the destructive prisma operation cannot land on the
//      wrong database even if the operator forgot to unset DATABASE_URL.
//   3) Propagates the subprocess exit code so CI/foreground callers can gate on it.
//
// L-02: this is the single sanctioned path. Do NOT copy `npm run reset` inline or
// wire DATABASE_URL by hand — import/invoke this script.
//
// Usage:
//   DATABASE_URL_TEST=postgresql://user:pw@host:port/<name>_test node tests/_lib/test-db-reset.mjs

import { spawnSync } from 'node:child_process';
import { assertSafeTestDatabaseUrl } from './test-db-safety.mjs';

const TAG = '[test-db-reset]';
const url = assertSafeTestDatabaseUrl(process.env, TAG);
console.log(`${TAG} rail PASS · resetting ${url.replace(/\/\/[^@]*@/, '//***@')}`);

const isWin = process.platform === 'win32';
const cmd = isWin ? 'npm.cmd' : 'npm';
const result = spawnSync(
  cmd,
  ['run', 'reset'],
  {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
    shell: isWin,
  },
);
if (result.error) {
  console.error(`${TAG} FAIL · could not spawn npm: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
