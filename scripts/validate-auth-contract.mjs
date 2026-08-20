#!/usr/bin/env node
// K14z-γ-2a · V3 · Validator evidence (§4 · §8.6 evidence phải giải bằng máy).
//
// Đọc AUTH_CONTRACTS (parser share) · mỗi entry: mở file `callee.module`, grep tìm
// export symbol · exit 1 nếu vắng (contract sai · signature dịch không update).
//
// Cách chạy: node scripts/validate-auth-contract.mjs
// Exit:      0 nếu tất cả symbol tồn tại · 1 nếu có symbol thiếu

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { loadAuthContractsText, parseEntry, escapeRe } from './lib/auth-contract-parser.mjs';

const _validateAuthScriptDir = dirname(fileURLToPath(import.meta.url));
const _validateAuthRepoRoot = resolve(_validateAuthScriptDir, '..');
const _validateAuthSourcePath = resolve(_validateAuthRepoRoot, 'src/lib/auth-contract.ts');

let _validateAuthEntries;
try {
  ({ entries: _validateAuthEntries } = loadAuthContractsText(_validateAuthSourcePath));
} catch (e) {
  _validateAuthExitFail(e.message);
}
if (_validateAuthEntries.length !== 14) _validateAuthExitFail(`Expected 14 entries, parsed ${_validateAuthEntries.length}`);

let _validateAuthFailCount = 0;
const _validateAuthResults = [];
for (let i = 0; i < _validateAuthEntries.length; i++) {
  const parsed = parseEntry(_validateAuthEntries[i]);
  const { module: moduleRel, symbol } = parsed.callee;
  if (!moduleRel || !symbol) {
    _validateAuthResults.push({ i: i + 1, ok: false, module: moduleRel, symbol, reason: 'missing module/symbol in entry' });
    _validateAuthFailCount++;
    continue;
  }
  const abs = resolve(_validateAuthRepoRoot, moduleRel);
  if (!existsSync(abs)) {
    _validateAuthResults.push({ i: i + 1, ok: false, module: moduleRel, symbol, reason: `module file not found: ${abs}` });
    _validateAuthFailCount++;
    continue;
  }
  const src = readFileSync(abs, 'utf8');
  const patterns = [
    new RegExp(`^\\s*export\\s+(async\\s+)?function\\s+${escapeRe(symbol)}\\b`, 'm'),
    new RegExp(`^\\s*export\\s+const\\s+${escapeRe(symbol)}\\b`, 'm'),
    new RegExp(`^\\s*export\\s+type\\s+${escapeRe(symbol)}\\b`, 'm'),
    new RegExp(`^\\s*export\\s+\\{[^}]*\\b${escapeRe(symbol)}\\b[^}]*\\}`, 'm'),
  ];
  const found = patterns.some((re) => re.test(src));
  if (!found) {
    _validateAuthResults.push({ i: i + 1, ok: false, module: moduleRel, symbol, reason: `symbol not exported in ${moduleRel}` });
    _validateAuthFailCount++;
  } else {
    _validateAuthResults.push({ i: i + 1, ok: true, module: moduleRel, symbol, reason: 'ok' });
  }
}

for (const r of _validateAuthResults) {
  const flag = r.ok ? 'OK ' : 'FAIL';
  console.log(`[${flag}] #${String(r.i).padStart(2, ' ')} · ${r.module} · ${r.symbol}${r.ok ? '' : ' — ' + r.reason}`);
}

if (_validateAuthFailCount > 0) {
  console.error(`\n[validate-auth-contract] ${_validateAuthFailCount}/${_validateAuthEntries.length} symbol(s) missing.`);
  process.exit(1);
}
console.log(`\n[validate-auth-contract] all ${_validateAuthEntries.length} symbols verified.`);
process.exit(0);

function _validateAuthExitFail(msg) {
  console.error(`[validate-auth-contract] ${msg}`);
  process.exit(1);
}
