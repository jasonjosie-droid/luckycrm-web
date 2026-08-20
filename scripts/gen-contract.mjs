#!/usr/bin/env node
// K14z-γ-2b · V5 · Sinh markdown SINH RA cho MỌI contract source (auth · aos-sheet · dashboard).
//
// D148 §5 · markdown là bản SINH RA (CẤM gõ tay).
// Parser share: scripts/lib/contract-parser.mjs (RULE-3 · 3 consumer: gen · validate · test).
//
// Cách chạy:
//   node scripts/gen-contract.mjs --source auth       → src/lib/auth-contract.generated.md
//   node scripts/gen-contract.mjs --source aos-sheet  → src/lib/aos-sheet/contract.generated.md
//   node scripts/gen-contract.mjs --source dashboard  → src/lib/dashboard-contract.generated.md
//   node scripts/gen-contract.mjs --all               → sinh cả 3

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  loadContractsText,
  parseEntry,
  CONTRACT_SOURCES,
} from './lib/contract-parser.mjs';

const _genContractScriptDir = dirname(fileURLToPath(import.meta.url));
const _genContractRepoRoot = resolve(_genContractScriptDir, '..');

const _genContractArgv = process.argv.slice(2);
const _genContractAllFlag = _genContractArgv.includes('--all');
const _genContractSourceIdx = _genContractArgv.indexOf('--source');
const _genContractSourceArg = _genContractSourceIdx >= 0 ? _genContractArgv[_genContractSourceIdx + 1] : null;

if (!_genContractAllFlag && !_genContractSourceArg) {
  console.error('[gen-contract] usage: --source <auth|aos-sheet|dashboard> | --all');
  process.exit(1);
}

const _genContractTargets = _genContractAllFlag
  ? Object.keys(CONTRACT_SOURCES)
  : [_genContractSourceArg];

for (const _genContractKey of _genContractTargets) {
  const _genContractDef = CONTRACT_SOURCES[_genContractKey];
  if (!_genContractDef) {
    console.error(`[gen-contract] unknown source: ${_genContractKey}`);
    process.exit(1);
  }
  const _genContractSourceAbs = resolve(_genContractRepoRoot, _genContractDef.sourcePath);
  const _genContractOutAbs = resolve(_genContractRepoRoot, _genContractDef.markdownOut);
  const { entries: _genContractEntries } = loadContractsText(_genContractSourceAbs, _genContractDef.arrayName);
  if (_genContractEntries.length !== _genContractDef.expectedLength) {
    console.error(`[gen-contract] ${_genContractKey}: expected ${_genContractDef.expectedLength} entries, parsed ${_genContractEntries.length}`);
    process.exit(1);
  }
  const _genContractRows = _genContractEntries.map((chunk, i) => ({ n: i + 1, ...parseEntry(chunk) }));
  const _genContractMarkdown = renderMarkdown(_genContractRows, _genContractDef);
  writeFileSync(_genContractOutAbs, _genContractMarkdown, 'utf8');
  console.log(`[gen-contract] ${_genContractKey} → ${_genContractOutAbs} · ${_genContractRows.length} entries`);
}

function renderMarkdown(rows, def) {
  const lines = [];
  lines.push(`# ${def.title}`);
  lines.push('');
  lines.push(`> Nguồn: \`${def.sourcePath}\` · Sinh bằng: \`node scripts/gen-contract.mjs --source ${def.key}\``);
  lines.push(`> Cập nhật: chỉnh \`${def.arrayName}\` trong \`.ts\` rồi chạy lại lệnh trên. **CẤM sửa tay file này.**`);
  lines.push('');
  lines.push('## Bảng hợp đồng');
  lines.push('');
  lines.push('| # | Muốn gì | Gọi cái nào | Khai danh tính | Nhận lại | Bị từ chối khi nào | Locks | M (server/client) |');
  lines.push('|---|---------|-------------|----------------|----------|--------------------|-------|-------------------|');
  for (const r of rows) {
    const callee = `\`${r.callee.symbol}${r.callee.signature.replace(/^[^(]*/, '')}\` · \`${r.callee.module}\``;
    const identityCol = `server: ${r.identity.server} · client: ${r.identity.client}`;
    const returnsCol = `${r.returns.type} · ok: ${r.returns.okShape} · fail: ${r.returns.failShape}`;
    const refusesCol = r.refuses.map((x) => `${x.status} · ${x.error} (${x.when})`).join(' · ') || '—';
    const locksCol = r.locks.length ? r.locks.join(', ') : '(pure — no lock)';
    const mCol = `${r.m.server}/${r.m.client}`;
    lines.push(`| ${r.n} | ${cell(r.want)} | ${cell(callee)} | ${cell(identityCol)} | ${cell(returnsCol)} | ${cell(refusesCol)} | ${locksCol} | ${mCol} |`);
  }
  lines.push('');
  lines.push('## Câu THỪA KẾ (D148 §7)');
  lines.push('');
  lines.push('> **Route khác / hàm khác muốn dùng năng lực này thì IMPORT GÌ, TỪ ĐÂU, KHAI DANH TÍNH GÌ, và BỊ TỪ CHỐI KHI NÀO?**');
  lines.push('');
  lines.push('```ts');
  lines.push(def.thuaKeClient);
  lines.push('```');
  lines.push('');
  lines.push('Consumer server-side gọi trực tiếp symbol trong cột "Gọi cái nào":');
  lines.push('```ts');
  lines.push(def.thuaKeServer);
  lines.push('```');
  lines.push('');
  lines.push(def.thuaKeNote);
  lines.push('');
  return lines.join('\n');
}

function cell(s) {
  return String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}
