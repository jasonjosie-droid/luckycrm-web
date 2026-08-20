// K14z-γ-2a · HỢP ĐỒNG 5 CỘT · AUTH FAMILY (D148 §4 · D151 · 14 năng lực public)
//
// Test hành vi trên `src/lib/auth-contract.ts` — 6 mệnh đề độc lập.
// Đọc source thật · parser SHARE ở `scripts/lib/auth-contract-parser.mjs` (RULE-3).
//
// Mệnh đề (§0.2 luật 8f — SÀN, không TRẦN):
//   M1 · AUTH_CONTRACTS.length === 14
//   M2 · mỗi entry đủ 5 cột không rỗng (want/callee/identity/returns/refuses)
//   M3 · callee.ref IMPORT symbol thật (identifier trần, không string)
//   M4 · locks[] ⊆ 6 LockKey hợp lệ
//   M5 · m.server + m.client ∈ {M1, M2, M3}
//   M6 · validator script exit 0
//
// Đột biến (chạy tay 2 chiều · ghi CONFESS):
//   MUT-M1 : xoá 1 entry → 13 !== 14 ĐỎ
//   MUT-M2 : xoá field want → M2 ĐỎ
//   MUT-M3 : ref: undefined thay symbol → M3 ĐỎ
//   MUT-M4 : locks: ['nope'] → M4 ĐỎ
//   MUT-M5 : m.server: 'M4' → M5 ĐỎ
//   MUT-M6 : rename symbol trong auth.ts → M6 ĐỎ

import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {
  loadAuthContractsText,
  parseEntry,
  escapeRe,
} from '../scripts/lib/auth-contract-parser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CONTRACT_PATH = join(ROOT, 'src/lib/auth-contract.ts');
const VALIDATOR = join(ROOT, 'scripts/validate-auth-contract.mjs');

let passCount = 0;
let failCount = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passCount++;
    console.log(`  ok  · ${name}`);
  } catch (e) {
    failCount++;
    failures.push({ name, error: e.message });
    console.log(`  FAIL · ${name}\n         ${e.message}`);
  }
}

const { raw, entries } = loadAuthContractsText(CONTRACT_PATH);

console.log('kt-k14z-gamma2a-auth-contract');

check('M1 · AUTH_CONTRACTS.length === 14', () => {
  assert.equal(entries.length, 14, `parsed ${entries.length} entries`);
});

check('M2 · mỗi entry đủ 5 cột (want/callee/identity/returns/refuses) không rỗng', () => {
  for (let i = 0; i < entries.length; i++) {
    const p = parseEntry(entries[i]);
    assert(p.want, `entry ${i + 1}: want rỗng`);
    assert(p.callee.module && p.callee.symbol && p.callee.signature, `entry ${i + 1}: callee thiếu field`);
    assert(p.identity.server && p.identity.client, `entry ${i + 1}: identity thiếu field`);
    assert(p.returns.type && p.returns.okShape && p.returns.failShape, `entry ${i + 1}: returns thiếu field`);
    assert(p.refuses.length >= 1, `entry ${i + 1}: refuses rỗng (cột 5 D148 §4)`);
    for (const r of p.refuses) {
      assert(r.when && r.error, `entry ${i + 1}: refuses[].when hoặc .error rỗng`);
    }
  }
});

check('M3 · callee.ref IMPORT symbol thật (identifier trần, tsc canh)', () => {
  const importBlock = raw.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"`]\.\/auth['"`]/);
  assert(importBlock, 'không tìm thấy import từ ./auth');
  const imported = importBlock[1]
    .split(',')
    .map((s) => s.trim().replace(/\s+as\s+.+$/, ''))
    .filter(Boolean);
  const expected = [
    'requireSession', 'requireRole', 'checkApiRole', 'checkApiRoleForWorkspace',
    'requireSystem', 'checkSystemApi',
    'getSession', 'getEffectiveRole', 'hasWsRole',
    'hasAtLeast', 'canWrite', 'canManageUsers', 'canViewAudit', 'canBypassWorkspace',
  ];
  for (const sym of expected) {
    assert(imported.includes(sym), `symbol ${sym} không được import từ ./auth`);
  }
  for (let i = 0; i < entries.length; i++) {
    const p = parseEntry(entries[i]);
    const refIdentRe = new RegExp(`\\bref\\s*:\\s*${escapeRe(p.callee.symbol)}\\b`);
    assert(refIdentRe.test(entries[i]), `entry ${i + 1} (${p.callee.symbol}): ref phải là identifier ${p.callee.symbol}`);
  }
});

check('M4 · mỗi locks[] ⊆ {authn, ws, role, runtime, deny, ent}', () => {
  const VALID = new Set(['authn', 'ws', 'role', 'runtime', 'deny', 'ent']);
  for (let i = 0; i < entries.length; i++) {
    const p = parseEntry(entries[i]);
    for (const l of p.locks) {
      assert(VALID.has(l), `entry ${i + 1}: locks có giá trị lạ '${l}'`);
    }
  }
});

check('M5 · mỗi m.server + m.client ∈ {M1, M2, M3}', () => {
  const VALID = new Set(['M1', 'M2', 'M3']);
  for (let i = 0; i < entries.length; i++) {
    const p = parseEntry(entries[i]);
    assert(VALID.has(p.m.server), `entry ${i + 1}: m.server='${p.m.server}' không hợp lệ`);
    assert(VALID.has(p.m.client), `entry ${i + 1}: m.client='${p.m.client}' không hợp lệ`);
  }
});

check('M6 · scripts/validate-auth-contract.mjs exit 0', () => {
  assert(existsSync(VALIDATOR), `validator không tồn tại: ${VALIDATOR}`);
  const res = spawnSync(process.execPath, [VALIDATOR], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(res.status, 0, `validator exit ${res.status} · stderr: ${res.stderr}`);
});

console.log(`\n  ${passCount} pass · ${failCount} fail`);
if (failCount > 0) {
  for (const f of failures) console.error(`  · ${f.name}: ${f.error}`);
  process.exit(1);
}
