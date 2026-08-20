#!/usr/bin/env node
// K14z-γ-2b · V5 · Validator evidence cho MỌI contract source (§4 · §8.6 evidence phải giải bằng máy).
//
// Đọc contract source (parser share) · mỗi entry: mở file `callee.module`, grep tìm
// export symbol · exit 1 nếu vắng (contract sai · signature drift không update).
//
// Cách chạy:
//   node scripts/validate-contract.mjs --source auth
//   node scripts/validate-contract.mjs --source aos-sheet
//   node scripts/validate-contract.mjs --source dashboard
//   node scripts/validate-contract.mjs --all
// Exit: 0 nếu tất cả symbol tồn tại · 1 nếu có symbol thiếu

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  loadContractsText,
  parseEntry,
  escapeRe,
  CONTRACT_SOURCES,
} from './lib/contract-parser.mjs';

const _validateContractScriptDir = dirname(fileURLToPath(import.meta.url));
const _validateContractRepoRoot = resolve(_validateContractScriptDir, '..');

const _validateContractArgv = process.argv.slice(2);
const _validateContractAllFlag = _validateContractArgv.includes('--all');
const _validateContractSourceIdx = _validateContractArgv.indexOf('--source');
const _validateContractSourceArg = _validateContractSourceIdx >= 0 ? _validateContractArgv[_validateContractSourceIdx + 1] : null;

if (!_validateContractAllFlag && !_validateContractSourceArg) {
  console.error('[validate-contract] usage: --source <auth|aos-sheet|dashboard> | --all');
  process.exit(1);
}

const _validateContractTargets = _validateContractAllFlag
  ? Object.keys(CONTRACT_SOURCES)
  : [_validateContractSourceArg];

let _validateContractGlobalFail = 0;
for (const _validateContractKey of _validateContractTargets) {
  const _validateContractDef = CONTRACT_SOURCES[_validateContractKey];
  if (!_validateContractDef) {
    console.error(`[validate-contract] unknown source: ${_validateContractKey}`);
    process.exit(1);
  }
  const _validateContractSourceAbs = resolve(_validateContractRepoRoot, _validateContractDef.sourcePath);
  const { entries: _validateContractEntries } = loadContractsText(_validateContractSourceAbs, _validateContractDef.arrayName);
  if (_validateContractEntries.length !== _validateContractDef.expectedLength) {
    console.error(`[validate-contract] ${_validateContractKey}: expected ${_validateContractDef.expectedLength} entries, parsed ${_validateContractEntries.length}`);
    process.exit(1);
  }
  const _validateContractFail = validateEntries(_validateContractDef, _validateContractEntries);
  _validateContractGlobalFail += _validateContractFail;
}

if (_validateContractGlobalFail > 0) {
  console.error(`\n[validate-contract] ${_validateContractGlobalFail} symbol(s) missing across all sources.`);
  process.exit(1);
}
console.log(`\n[validate-contract] all sources verified.`);
process.exit(0);

function validateEntries(def, entries) {
  let failCount = 0;
  const results = [];
  for (let i = 0; i < entries.length; i++) {
    const parsed = parseEntry(entries[i]);
    const { module: moduleRel, symbol } = parsed.callee;
    if (!moduleRel || !symbol) {
      results.push({ i: i + 1, ok: false, module: moduleRel, symbol, reason: 'missing module/symbol in entry' });
      failCount++;
      continue;
    }
    const abs = resolve(_validateContractRepoRoot, moduleRel);
    if (!existsSync(abs)) {
      results.push({ i: i + 1, ok: false, module: moduleRel, symbol, reason: `module file not found: ${abs}` });
      failCount++;
      continue;
    }
    const src = readFileSync(abs, 'utf8');
    const patterns = [
      new RegExp(`^\\s*export\\s+(async\\s+)?function\\s+${escapeRe(symbol)}\\b`, 'm'),
      new RegExp(`^\\s*export\\s+const\\s+${escapeRe(symbol)}\\b`, 'm'),
      new RegExp(`^\\s*export\\s+type\\s+${escapeRe(symbol)}\\b`, 'm'),
      new RegExp(`^\\s*export\\s+class\\s+${escapeRe(symbol)}\\b`, 'm'),
      new RegExp(`^\\s*export\\s+\\{[^}]*\\b${escapeRe(symbol)}\\b[^}]*\\}`, 'm'),
    ];
    const found = patterns.some((re) => re.test(src));
    if (!found) {
      results.push({ i: i + 1, ok: false, module: moduleRel, symbol, reason: `symbol not exported in ${moduleRel}` });
      failCount++;
    } else {
      results.push({ i: i + 1, ok: true, module: moduleRel, symbol, reason: 'ok' });
    }
  }
  console.log(`\n[${def.key}] · ${entries.length} entries:`);
  for (const r of results) {
    const flag = r.ok ? 'OK ' : 'FAIL';
    console.log(`  [${flag}] #${String(r.i).padStart(2, ' ')} · ${r.module} · ${r.symbol}${r.ok ? '' : ' — ' + r.reason}`);
  }
  return failCount;
}
