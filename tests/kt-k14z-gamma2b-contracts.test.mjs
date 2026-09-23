// K14z-γ-2b · HỢP ĐỒNG 5 CỘT · 3 CONTRACT SOURCE (auth · aos-sheet · dashboard).
//
// Test hành vi generic: loop qua CONTRACT_SOURCES (auth 14 + aos-sheet 8 + dashboard 1)
// · mỗi source chạy 6 mệnh đề M1-M6 · tổng 18 test cases + 4 source-specific.
// D148 §4 · D151 · RULE-3 (share parser scripts/lib/contract-parser.mjs).
//
// Mệnh đề (§0.2 luật 8f — SÀN, không TRẦN):
//   M1 · <ARRAY>.length === expectedLength
//   M2 · mỗi entry đủ 5 cột không rỗng (want/callee/identity/returns/refuses)
//   M3 · callee.ref hiện diện (không undefined/null) — canh trong source text
//   M4 · locks[] ⊆ 6 LockKey hợp lệ
//   M5 · m.server + m.client ∈ {M1, M2, M3}
//   M6 · validate-contract.mjs --source <key> exit 0
//
// Source-specific (SÀN thêm, không trần):
//   S-auth · 14 symbol expected import từ ./auth
//   S-aos-sheet · 4 client hàm import từ ./client · AOS_SHEET_ENDPOINTS import
//   S-dashboard · fetchDashboardData import từ ./dashboard/fetch-data
//
// Đột biến (chạy tay 2 chiều · ghi CONFESS):
//   MUT-M1  : xoá 1 entry → length !== expected ĐỎ
//   MUT-M2  : xoá field want → M2 ĐỎ
//   MUT-M3  : ref: undefined → M3 ĐỎ
//   MUT-M4  : locks: ['nope'] → M4 ĐỎ
//   MUT-M5  : m.server: 'M4' → M5 ĐỎ
//   MUT-M6  : rename symbol trong callee.module → M6 ĐỎ

import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {
  loadContractsText,
  parseEntry,
  escapeRe,
  CONTRACT_SOURCES,
} from '../scripts/lib/contract-parser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const VALIDATOR = join(ROOT, 'scripts/validate-contract.mjs');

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

console.log('kt-k14z-gamma2b-contracts');

const VALID_LOCKS = new Set(['authn', 'ws', 'role', 'runtime', 'deny', 'ent']);
const VALID_M = new Set(['M1', 'M2', 'M3']);

for (const [key, def] of Object.entries(CONTRACT_SOURCES)) {
  const contractPath = join(ROOT, def.sourcePath);
  const { raw, entries } = loadContractsText(contractPath, def.arrayName);

  check(`[${key}] M1 · ${def.arrayName}.length === ${def.expectedLength}`, () => {
    assert.equal(entries.length, def.expectedLength, `parsed ${entries.length} entries`);
  });

  check(`[${key}] M2 · mỗi entry đủ 5 cột (want/callee/identity/returns/refuses) không rỗng`, () => {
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

  check(`[${key}] M3 · callee.ref hiện diện (identifier hoặc member expression)`, () => {
    for (let i = 0; i < entries.length; i++) {
      // Match `ref: <token>` where <token> is identifier or IDENT.prop (member),
      // followed by whitespace/comma. Reject `ref: undefined`, `ref: null`, missing.
      const refRe = /\bref\s*:\s*([A-Za-z_$][A-Za-z0-9_$.]*)\s*[,}]/;
      const m = entries[i].match(refRe);
      assert(m, `entry ${i + 1}: ref field không tìm thấy identifier/member expression`);
      const refValue = m[1];
      assert(refValue !== 'undefined' && refValue !== 'null', `entry ${i + 1}: ref: ${refValue} không hợp lệ (M3 cần identifier thật)`);
    }
  });

  check(`[${key}] M4 · mỗi locks[] ⊆ {authn, ws, role, runtime, deny, ent}`, () => {
    for (let i = 0; i < entries.length; i++) {
      const p = parseEntry(entries[i]);
      for (const l of p.locks) {
        assert(VALID_LOCKS.has(l), `entry ${i + 1}: locks có giá trị lạ '${l}'`);
      }
    }
  });

  check(`[${key}] M5 · mỗi m.server + m.client ∈ {M1, M2, M3}`, () => {
    for (let i = 0; i < entries.length; i++) {
      const p = parseEntry(entries[i]);
      assert(VALID_M.has(p.m.server), `entry ${i + 1}: m.server='${p.m.server}' không hợp lệ`);
      assert(VALID_M.has(p.m.client), `entry ${i + 1}: m.client='${p.m.client}' không hợp lệ`);
    }
  });

  check(`[${key}] M6 · scripts/validate-contract.mjs --source ${key} exit 0`, () => {
    assert(existsSync(VALIDATOR), `validator không tồn tại: ${VALIDATOR}`);
    const res = spawnSync(process.execPath, [VALIDATOR, '--source', key], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(res.status, 0, `validator exit ${res.status} · stderr: ${res.stderr}`);
  });

  // ─── Source-specific assertions ─────────────────────────────────────────
  if (key === 'auth') {
    check(`[auth] S1 · 13 symbol import từ ./auth`, () => {
      const importBlock = raw.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"`]\.\/auth['"`]/);
      assert(importBlock, 'không tìm thấy import từ ./auth');
      const imported = importBlock[1]
        .split(',')
        .map((s) => s.trim().replace(/\s+as\s+.+$/, ''))
        .filter(Boolean);
      // D464 (Block 2a): canBypassWorkspace REMOVED (14 → 13 symbols).
      const expected = [
        'requireSession', 'requireRole', 'checkApiRole', 'checkApiRoleForWorkspace',
        'requireElevated', 'checkElevatedApi',
        'getSession', 'getEffectiveRole', 'hasWsRole',
        'hasAtLeast', 'canWrite', 'canManageUsers', 'canViewAudit',
      ];
      for (const sym of expected) {
        assert(imported.includes(sym), `symbol ${sym} không được import từ ./auth`);
      }
      // ref: <symbol> phải khớp p.callee.symbol cho AUTH (bare identifier convention)
      for (let i = 0; i < entries.length; i++) {
        const p = parseEntry(entries[i]);
        const refIdentRe = new RegExp(`\\bref\\s*:\\s*${escapeRe(p.callee.symbol)}\\b`);
        assert(refIdentRe.test(entries[i]), `entry ${i + 1} (${p.callee.symbol}): ref phải là identifier ${p.callee.symbol}`);
      }
    });
  } else if (key === 'aos-sheet') {
    check(`[aos-sheet] S1 · 4 client hàm + AOS_SHEET_ENDPOINTS import từ ./client`, () => {
      const importBlock = raw.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"`]\.\/client['"`]/);
      assert(importBlock, 'không tìm thấy import từ ./client');
      const imported = importBlock[1]
        .split(',')
        .map((s) => s.trim().replace(/\s+as\s+.+$/, ''))
        .filter(Boolean);
      const expected = ['previewSheet', 'confirmSheet', 'dismissLinkAlert', 'syncTarget', 'AOS_SHEET_ENDPOINTS'];
      for (const sym of expected) {
        assert(imported.includes(sym), `symbol ${sym} không được import từ ./client`);
      }
      // 4 client entry có ref là bare identifier · 4 server entry có ref là AOS_SHEET_ENDPOINTS.<x>
      const clientSymbols = new Set(['previewSheet', 'confirmSheet', 'dismissLinkAlert', 'syncTarget']);
      for (let i = 0; i < entries.length; i++) {
        const p = parseEntry(entries[i]);
        if (clientSymbols.has(p.callee.symbol)) {
          const refRe = new RegExp(`\\bref\\s*:\\s*${escapeRe(p.callee.symbol)}\\b`);
          assert(refRe.test(entries[i]), `entry ${i + 1} (${p.callee.symbol}): client ref phải là bare identifier`);
        } else {
          // Server endpoint · ref phải là AOS_SHEET_ENDPOINTS.<name>
          const refRe = /\bref\s*:\s*AOS_SHEET_ENDPOINTS\.[A-Za-z]+/;
          assert(refRe.test(entries[i]), `entry ${i + 1} (${p.callee.symbol}): server ref phải là AOS_SHEET_ENDPOINTS.<x>`);
        }
      }
    });
    check(`[aos-sheet] S2 · type-only import SYNC_TARGETS từ ./sync-targets (không kéo Prisma vào bundle client)`, () => {
      const typeImportRe = /import\s+type\s*\{[^}]*\bSYNC_TARGETS\b[^}]*\}\s*from\s*['"`]\.\/sync-targets['"`]/;
      assert(typeImportRe.test(raw), 'CẤM import runtime SYNC_TARGETS (phải là `import type` — runtime-erased)');
    });
  } else if (key === 'dashboard') {
    check(`[dashboard] S1 · fetchDashboardData import runtime từ ./dashboard/fetch-data`, () => {
      const importBlock = raw.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"`]\.\/dashboard\/fetch-data['"`]/);
      assert(importBlock, 'không tìm thấy import từ ./dashboard/fetch-data');
      const imported = importBlock[1]
        .split(',')
        .map((s) => s.trim().replace(/\s+as\s+.+$/, ''))
        .filter(Boolean);
      assert(imported.includes('fetchDashboardData'), 'symbol fetchDashboardData không được import từ ./dashboard/fetch-data');
      // ref: fetchDashboardData bare identifier
      const p = parseEntry(entries[0]);
      const refIdentRe = new RegExp(`\\bref\\s*:\\s*${escapeRe(p.callee.symbol)}\\b`);
      assert(refIdentRe.test(entries[0]), `entry 1 (${p.callee.symbol}): ref phải là bare identifier`);
    });
    check(`[dashboard] S2 · 'server-only' L1 (D148 §4.2 M3 · file kéo Prisma)`, () => {
      const firstLine = raw.split(/\r?\n/)[0].trim();
      assert(firstLine === "import 'server-only';", `dòng đầu phải là 'server-only' · thực: ${firstLine}`);
    });
  }
}

// ─── Cross-source: `contract-types.ts` shared (V1 · RULE-3) ───────────────
check('[shared] contract-types.ts export LockKey · MCode · ContractEntry', () => {
  const src = readFileSync(join(ROOT, 'src/lib/contract-types.ts'), 'utf8');
  assert(/export\s+type\s+LockKey\b/.test(src), 'contract-types.ts thiếu export type LockKey');
  assert(/export\s+type\s+MCode\b/.test(src), 'contract-types.ts thiếu export type MCode');
  assert(/export\s+type\s+ContractEntry\b/.test(src), 'contract-types.ts thiếu export type ContractEntry');
  assert(!/^\s*import\s+['"]server-only['"]/m.test(src), 'contract-types.ts CẤM `import server-only` (client-safe · V1 shared)');
});

console.log(`\n  ${passCount} pass · ${failCount} fail`);
if (failCount > 0) {
  for (const f of failures) console.error(`  · ${f.name}: ${f.error}`);
  process.exit(1);
}
