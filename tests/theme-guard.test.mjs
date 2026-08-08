#!/usr/bin/env node
// theme-guard — chặn tái phát FIX-A1: alpha modifier /N trên token màu
// khai báo dạng chuỗi 'var(...)' thô trong tailwind.config.ts sẽ khiến
// Tailwind XOÁ HẲN utility, build vẫn xanh. Guard đọc chính config thật
// (không mirror danh sách token) để không trôi khi ai đó đổi source.

import fs from 'node:fs';
import path from 'node:path';
import { readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CONFIG_PATH = join(ROOT, 'tailwind.config.ts');
const SRC = join(ROOT, 'src');

const CONFIG = fs.readFileSync(CONFIG_PATH, 'utf8');

// Step 1: parse tailwind.config.ts (text-mode). Extract keys inside colors{}.
// A key is "safe" (m11()-wrapped) or "raw" (string 'var(...)').
const RAW_VAR_RE  = /(?:^|[\s,{])(?:'([\w-]+)'|([a-zA-Z][\w-]*))\s*:\s*['"`]var\(([^)]+)\)['"`]/gm;
const M11_WRAP_RE = /(?:^|[\s,{])(?:'([\w-]+)'|([a-zA-Z][\w-]*))\s*:\s*m11\(/gm;

const rawVarKeys = new Set();
const wrappedKeys = new Set();
let m;
while ((m = RAW_VAR_RE.exec(CONFIG))  !== null) rawVarKeys.add(m[1] || m[2]);
while ((m = M11_WRAP_RE.exec(CONFIG)) !== null) wrappedKeys.add(m[1] || m[2]);

console.log(`[theme-guard] tailwind.config.ts phân loại color keys:`);
console.log(`              - m11()-wrapped : ${wrappedKeys.size}`);
console.log(`              - raw 'var()'   : ${rawVarKeys.size}${rawVarKeys.size ? ' → ' + [...rawVarKeys].join(', ') : ''}`);

// Step 2: walk src collecting .tsx/.ts/.css files.
function walk(dir, exts) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}
const files = walk(SRC, ['.tsx', '.ts', '.css']);

// Step 3: rule A — alpha modifier `/N` on raw-var keys.
const PREFIXES = [
  'bg', 'text', 'border', 'ring', 'divide', 'from', 'to', 'via',
  'fill', 'stroke', 'outline', 'shadow', 'accent', 'caret', 'decoration', 'placeholder',
];
const dangerHits = [];

// Step 4: rule B — legacy `(bg|text|border|ring|divide)-opacity-N`.
const LEGACY_RE = /\b(bg|text|border|ring|divide)-opacity-[0-9]+/g;
const legacyHits = [];

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // rule A
    if (rawVarKeys.size > 0) {
      for (const key of rawVarKeys) {
        for (const prefix of PREFIXES) {
          const re = new RegExp(`\\b${prefix}-${key}\\/(\\[[^\\]]+\\]|[0-9]+)`, 'g');
          let mm;
          while ((mm = re.exec(line)) !== null) {
            dangerHits.push({ file: relative(ROOT, file), line: i + 1, match: mm[0], key });
          }
        }
      }
    }

    // rule B
    let mm2;
    LEGACY_RE.lastIndex = 0;
    while ((mm2 = LEGACY_RE.exec(line)) !== null) {
      legacyHits.push({ file: relative(ROOT, file), line: i + 1, match: mm2[0] });
    }
  }
}

let ok = true;

if (rawVarKeys.size === 0) {
  console.log(`[theme-guard] PASS reason: mọi color key trong colors{} đã bọc bằng color function (m11()) — alpha modifier /N sẽ compile được, không xoá utility im lặng.`);
}

if (dangerHits.length > 0) {
  ok = false;
  console.error(`\n[theme-guard] FAIL · ${dangerHits.length} alpha modifier(s) trên khoá màu 'var(...)' thô:`);
  for (const h of dangerHits) {
    console.error(`  ${h.file}:${h.line}  ${h.match}  (key '${h.key}' đang là 'var(...)' thô trong tailwind.config.ts)`);
  }
  console.error(`
[theme-guard] CẤM: alpha modifier /N trên token màu khai báo dạng chuỗi 'var(...)' thô
              trong tailwind.config.ts — Tailwind XOÁ HẲN utility, build vẫn xanh.
[theme-guard] KHÔNG CẤM: /N trên palette mặc định Tailwind (bg-black/50, bg-red-500/20, text-white/70).
[theme-guard] KHÔNG CẤM: /N trên token --m11-* ĐÃ BỌC bằng m11('--m11-x') — đó chính là cách vá đúng.
[theme-guard] CÁCH SỬA: đổi khoá đó thành \`m11('--m11-x')\` trong tailwind.config.ts.
`);
}

if (legacyHits.length > 0) {
  ok = false;
  console.error(`\n[theme-guard] FAIL · ${legacyHits.length} utility legacy (bg|text|border|ring|divide)-opacity-N:`);
  for (const h of legacyHits) {
    console.error(`  ${h.file}:${h.line}  ${h.match}`);
  }
  console.error(`
[theme-guard] Utility -opacity-N không còn tác dụng trên token --m11-* (sau FIX-A1).
              Dùng alpha modifier /N thay thế (bg-dash-accent/20, không phải bg-dash-accent bg-opacity-20).
`);
}

if (ok) {
  console.log(`[theme-guard] PASS · 0 alpha-modifier misuse · 0 legacy opacity utility`);
  process.exit(0);
}
process.exit(1);
