#!/usr/bin/env node
// M5.1 · money-backlog (2026-08-07)
// Chạy tuần tự mọi bộ tests/*.test.mjs, in kết quả, exit 1 nếu có bộ đỏ.
// Không chạy song song — log lẫn khó đọc.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const testsDir = join(__dirname, '..', 'tests');
const GLOB_SUFFIX = '.test.mjs';

const files = readdirSync(testsDir)
  .filter((f) => f.endsWith(GLOB_SUFFIX))
  .sort();

if (files.length === 0) {
  console.error(`[run-tests] no *${GLOB_SUFFIX} in ${testsDir}`);
  process.exit(1);
}

let pass = 0;
let fail = 0;
const failed = [];

for (const file of files) {
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [join(testsDir, file)], {
    stdio: 'inherit',
    env: process.env,
  });
  const ms = Date.now() - t0;
  const ok = res.status === 0;
  if (ok) {
    pass++;
    console.log(`[PASS] ${file}  (${ms}ms)`);
  } else {
    fail++;
    failed.push(file);
    console.log(`[FAIL] ${file}  (${ms}ms, exit=${res.status})`);
  }
}

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass / ${fail} fail  (of ${files.length})`);
if (fail > 0) {
  console.log(`  failed:`);
  for (const f of failed) console.log(`    - ${f}`);
}
console.log(`==================================`);

process.exit(fail > 0 ? 1 : 0);
