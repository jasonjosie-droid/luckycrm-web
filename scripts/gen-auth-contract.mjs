#!/usr/bin/env node
// K14z-γ-2a · V2 · Sinh src/lib/auth-contract.generated.md từ AUTH_CONTRACTS.
//
// D148 §5 · markdown là bản SINH RA (CẤM gõ tay).
// Parser share: scripts/lib/auth-contract-parser.mjs (RULE-3 · 3 consumer).
//
// Cách chạy: node scripts/gen-auth-contract.mjs
// Output:    src/lib/auth-contract.generated.md

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { loadAuthContractsText, parseEntry } from './lib/auth-contract-parser.mjs';

const _genAuthScriptDir = dirname(fileURLToPath(import.meta.url));
const _genAuthRepoRoot = resolve(_genAuthScriptDir, '..');
const _genAuthSourcePath = resolve(_genAuthRepoRoot, 'src/lib/auth-contract.ts');
const _genAuthMarkdownOut = resolve(_genAuthRepoRoot, 'src/lib/auth-contract.generated.md');

const { entries: _genAuthEntries } = loadAuthContractsText(_genAuthSourcePath);
if (_genAuthEntries.length !== 14) {
  throw new Error(`Expected 14 entries, parsed ${_genAuthEntries.length}`);
}

const _genAuthContractRows = _genAuthEntries.map((chunk, i) => ({ n: i + 1, ...parseEntry(chunk) }));

const _genAuthMarkdown = renderMarkdown(_genAuthContractRows);
writeFileSync(_genAuthMarkdownOut, _genAuthMarkdown, 'utf8');
console.log(`[gen-auth-contract] wrote ${_genAuthMarkdownOut} · ${_genAuthContractRows.length} entries`);

function renderMarkdown(rows) {
  const lines = [];
  lines.push('# Auth Contract — 14 năng lực public (SINH RA · D148 §5 · CẤM gõ tay)');
  lines.push('');
  lines.push('> Nguồn: `src/lib/auth-contract.ts` · Sinh bằng: `node scripts/gen-auth-contract.mjs`');
  lines.push('> Cập nhật: chỉnh `AUTH_CONTRACTS` trong `.ts` rồi chạy lại lệnh trên. **CẤM sửa tay file này.**');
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
  lines.push('> **Route khác muốn dùng năng lực này thì IMPORT GÌ, TỪ ĐÂU?**');
  lines.push('');
  lines.push('```ts');
  lines.push("import type { ContractEntry, LockKey, MCode } from '@/lib/auth-contract';");
  lines.push('// Runtime: server-only artifact. Client cần KIỂU ⇒ `import type` OK.');
  lines.push('// Client cần GIÁ TRỊ ⇒ đọc BẢN SINH RA (file này), CẤM import auth-contract.ts.');
  lines.push('```');
  lines.push('');
  lines.push('Consumer server-side gọi trực tiếp symbol trong cột "Gọi cái nào":');
  lines.push('```ts');
  lines.push("import { checkApiRole, checkApiRoleForWorkspace, requireSession } from '@/lib/auth';");
  lines.push('```');
  lines.push('');
  return lines.join('\n');
}

function cell(s) {
  return String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}
