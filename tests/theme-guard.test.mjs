#!/usr/bin/env node
// theme-guard v2 (2026-08-08) — khẳng định trên CSS OUTPUT, không trên HÌNH THỨC KHAI BÁO.
//
// v1 (c174c7b) đọc source thật nhưng đọc SAI TẦNG: chỉ kiểm tên helper m11() xuất hiện.
// Ai phá thân m11() mà giữ tên → v1 xanh, utility alpha vẫn mất khỏi CSS.
//
// v2:
//   §3.2 FAIL — scan src thu class <prefix>-<key>/<alpha> với key thuộc THEME ĐÃ RESOLVE,
//               assert selector tương ứng có mặt trong CSS output. Thiếu → FAIL.
//   §3.2 FAIL — legacy (bg|text|border|ring|divide)-opacity-N.
//   §3.3 FAIL — diff tập selector với snapshot; MẤT → FAIL; THÊM → WARN.
//   M4   WARN — raw 'var()' key trong colors{} block (không FAIL — chưa gây lỗi).
//   M5   Neo phạm vi extract keys vào block colors{} (brace-balanced) + dùng theme resolved.
//
// Phương án §3.3: SNAPSHOT (không baseline-compile). Lý do:
//   - không phụ thuộc git working (chạy được ở CI/env mất .git)
//   - nhanh: 1 compile thay vì 2
//   - explicit: khi selector đổi có chủ đích, executor phải chủ động update snapshot
//   - debug dễ: file text đọc trực tiếp

import fs from 'node:fs';
import { readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const SNAPSHOT_DIR = join(__dirname, '__snapshots__');
const SNAPSHOT_FILE = join(SNAPSHOT_DIR, 'tailwind-selectors.txt');
const CONFIG_PATH = join(ROOT, 'tailwind.config.ts');

// ─── Load TS config via jiti (Tailwind CLI cũng đi đường này) ───────────
// cache: false — nếu không, jiti nhớ bản đã transform → phá thân m11() rồi
// revert vẫn thấy bản cũ, đột biến-test lộn xộn.
const jiti = require('jiti')(__filename, { interopDefault: true, cache: false, requireCache: false });
const rawConfig = jiti(CONFIG_PATH);
const resolveConfig = require('tailwindcss/resolveConfig');
// Convert path to POSIX slashes — fast-glob (Tailwind content scanner) bỏ
// qua glob có backslash trên Windows, sinh CSS thiếu 200+ utilities silently.
const srcPosix = SRC.replace(/\\/g, '/');
const runtimeConfig = {
  ...rawConfig,
  content: [`${srcPosix}/**/*.{ts,tsx}`, `${srcPosix}/**/*.css`],
};
const resolved = resolveConfig(runtimeConfig);

// ─── Flatten theme.colors → Set of dotted color keys ────────────────────
function flattenKeys(obj, prefix = '') {
  const out = new Set();
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}-${k}` : k;
    if (typeof v === 'function' || typeof v === 'string') out.add(key);
    else if (v && typeof v === 'object') {
      for (const nk of flattenKeys(v, key)) out.add(nk);
    }
  }
  return out;
}
const colorKeys = flattenKeys(resolved.theme.colors || {});

// ─── Compile Tailwind CSS ───────────────────────────────────────────────
const postcss = require('postcss');
const tailwind = require('tailwindcss');
if (process.env.THEME_GUARD_DEBUG) {
  console.error('[debug] runtimeConfig.content:', runtimeConfig.content);
}
const cssRaw = (await postcss([tailwind(runtimeConfig)])
  .process('@tailwind utilities;', { from: undefined })).css;
if (process.env.THEME_GUARD_DEBUG) {
  console.error('[debug] css length:', cssRaw.length);
  console.error('[debug] block count:', [...cssRaw.matchAll(/\{/g)].length);
}

// ─── Extract present selector set + rule body map (PostCSS AST) ─────────
// Regex-based extract vỡ với @media/@supports nested; dùng PostCSS AST
// để walk mọi Rule node (kể cả trong at-rule) — đây là parser thật.
function extractSelectorMap(css) {
  const bodies = new Map(); // escaped selector -> body string (accumulate)
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    const body = rule.nodes
      .filter((n) => n.type === 'decl')
      .map((n) => `${n.prop}:${n.value}`)
      .join(';');
    for (const s of rule.selectors) {
      if (!s.startsWith('.')) continue;
      bodies.set(s, (bodies.get(s) || '') + ';' + body);
    }
  });
  return bodies;
}
const selectorBodies = extractSelectorMap(cssRaw);
const selectorSet = new Set(selectorBodies.keys());
const selectorSetUnescaped = new Set([...selectorSet].map((s) => s.replace(/\\/g, '')));
// Map unescaped selector → body (accumulate nếu escape trùng).
const bodiesUnescaped = new Map();
for (const [sel, body] of selectorBodies) {
  const key = sel.replace(/\\/g, '');
  bodiesUnescaped.set(key, (bodiesUnescaped.get(key) || '') + ';' + body);
}

// ─── Walk src ───────────────────────────────────────────────────────────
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

// ─── §3.2 · scan alpha-modifier classes on theme color keys ─────────────
const PREFIXES = [
  'bg', 'text', 'border', 'ring', 'divide', 'from', 'to', 'via',
  'fill', 'stroke', 'outline', 'shadow', 'accent', 'caret', 'decoration', 'placeholder',
];
const missing = [];
// Match `[variant:]*<prefix>-<key>/<alpha>` — alpha là số hoặc [n] arbitrary.
const CLASS_RE = /(?:^|[\s:'"`{(])((?:[a-z]+:)*(?:[a-z][a-z0-9-]*))\/(\[[^\]]+\]|[0-9]+)/g;

// Lookup: (a) selector tồn tại + (b) declaration body chứa alpha function.
// Đột biến 1 (phá thân m11() giữ tên) sinh ra rule `.bg-dash-accent\/10 {
// background-color: var(--m11-accent) }` — selector CÓ, alpha MẤT.
// Body phải có `color-mix(` HOẶC alpha kênh trong rgb/rgba/hsl/hsla.
const selectorsSortedByLen = [...selectorSetUnescaped].sort((a, b) => b.length - a.length);
function findMatchingSelectorBody(target) {
  // exact
  if (bodiesUnescaped.has(target)) return bodiesUnescaped.get(target);
  // startsWith với ranh giới hợp lệ (pseudo/attribute selector)
  for (const sel of selectorsSortedByLen) {
    if (sel.startsWith(target) && (sel.length === target.length || /^[:\[\s>+~,.]/.test(sel[target.length]))) {
      return bodiesUnescaped.get(sel);
    }
  }
  return null;
}
const ALPHA_RE = /(color-mix\(|rgba?\([^)]*\/|rgba?\([^)]*,[^)]*,[^)]*,\s*\d|hsla?\([^)]*\/|hsla?\([^)]*,[^)]*,[^)]*,\s*\d|--tw-\w+-opacity)/;

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let mm;
    CLASS_RE.lastIndex = 0;
    while ((mm = CLASS_RE.exec(line)) !== null) {
      const withVariant = mm[1];
      const alpha = mm[2];
      const base = withVariant.includes(':')
        ? withVariant.slice(withVariant.lastIndexOf(':') + 1)
        : withVariant;
      const prefix = PREFIXES.find((p) => base === p || base.startsWith(p + '-'));
      if (!prefix) continue;
      const key = base.slice(prefix.length + 1);
      if (!colorKeys.has(key)) continue;                     // không phải theme color của ta
      const target = '.' + withVariant + '/' + alpha;        // unescaped, GIỮ variant prefix
      const body = findMatchingSelectorBody(target);
      if (body === null) {
        missing.push({ file: relative(ROOT, file), line: i + 1, cls: `${withVariant}/${alpha}`, reason: 'KHÔNG sinh ra CSS' });
      } else if (!ALPHA_RE.test(body)) {
        // Selector CÓ nhưng declaration KHÔNG chứa alpha function → mất hiệu ứng /N.
        missing.push({ file: relative(ROOT, file), line: i + 1, cls: `${withVariant}/${alpha}`, reason: `declaration KHÔNG có alpha function (chỉ: ${body.replace(/;+/g, ' | ').trim().slice(0, 80)})` });
      }
    }
  }
}

// ─── §3.2 · legacy -opacity-N ───────────────────────────────────────────
const legacy = [];
const LEGACY_RE = /\b(bg|text|border|ring|divide)-opacity-[0-9]+/g;
for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    let mm;
    LEGACY_RE.lastIndex = 0;
    while ((mm = LEGACY_RE.exec(lines[i])) !== null) {
      legacy.push({ file: relative(ROOT, file), line: i + 1, cls: mm[0] });
    }
  }
}

// ─── §3.3 · snapshot diff ───────────────────────────────────────────────
if (!existsSync(SNAPSHOT_DIR)) mkdirSync(SNAPSHOT_DIR, { recursive: true });
const currentSelectors = [...selectorSet].sort();
let snapshotDiff = null;
if (!existsSync(SNAPSHOT_FILE)) {
  fs.writeFileSync(SNAPSHOT_FILE, currentSelectors.join('\n') + '\n');
  console.log(`[theme-guard] snapshot khởi tạo tại tests/__snapshots__/tailwind-selectors.txt (${currentSelectors.length} selectors)`);
} else {
  const snap = fs.readFileSync(SNAPSHOT_FILE, 'utf8').split('\n').filter(Boolean);
  const snapSet = new Set(snap);
  const curSet = new Set(currentSelectors);
  snapshotDiff = {
    lost: snap.filter((s) => !curSet.has(s)),
    added: currentSelectors.filter((s) => !snapSet.has(s)),
  };
}

// ─── M4 · WARN raw var() keys trong colors{} block ──────────────────────
function extractBlock(txt, startPat) {
  const startIdx = txt.search(startPat);
  if (startIdx < 0) return '';
  const openIdx = txt.indexOf('{', startIdx);
  if (openIdx < 0) return '';
  let depth = 1;
  let i = openIdx + 1;
  while (i < txt.length && depth > 0) {
    if (txt[i] === '{') depth++;
    else if (txt[i] === '}') depth--;
    i++;
  }
  return txt.slice(openIdx + 1, i - 1);
}
const cfgText = fs.readFileSync(CONFIG_PATH, 'utf8');
const colorsBlock = extractBlock(cfgText, /\bcolors\s*:\s*\{/);
const rawVarKeys = new Set();
const wrappedKeys = new Set();
const RAW_VAR_RE  = /(?:^|[\s,])(?:'([\w-]+)'|([a-zA-Z][\w-]*))\s*:\s*['"`]var\(([^)]+)\)['"`]/gm;
const M11_WRAP_RE = /(?:^|[\s,])(?:'([\w-]+)'|([a-zA-Z][\w-]*))\s*:\s*m11\(/gm;
let mm;
while ((mm = RAW_VAR_RE.exec(colorsBlock))  !== null) rawVarKeys.add(mm[1] || mm[2]);
while ((mm = M11_WRAP_RE.exec(colorsBlock)) !== null) wrappedKeys.add(mm[1] || mm[2]);

// ─── Report ─────────────────────────────────────────────────────────────
console.log(`[theme-guard] theme.colors resolved: ${colorKeys.size} keys`);
console.log(`[theme-guard] colors{} block: m11()-wrapped ${wrappedKeys.size} · raw 'var()' ${rawVarKeys.size}`);
console.log(`[theme-guard] compiled CSS selectors: ${selectorSet.size}`);

let ok = true;

if (missing.length > 0) {
  ok = false;
  console.error(`\n[theme-guard] FAIL · ${missing.length} class alpha KHÔNG sinh CSS hoặc MẤT hiệu ứng alpha:`);
  for (const h of missing) console.error(`  ${h.file}:${h.line}  ${h.cls}  → ${h.reason}`);
  console.error(`
[theme-guard] CẤM: class alpha /N trên token màu mà Tailwind KHÔNG sinh ra CSS
              — utility biến mất im lặng, build vẫn xanh.
[theme-guard] KHÔNG CẤM: /N trên palette mặc định (bg-black/50, bg-red-500/20, text-white/70).
[theme-guard] KHÔNG CẤM: /N trên token --m11-* đã bọc m11() — đó là cách dùng đúng.
[theme-guard] KHÔNG CẤM: khoá 'var()' thô chưa có call-site alpha (chỉ WARN, xem M4).
[theme-guard] CÁCH SỬA: bọc khoá đó bằng m11('--m11-x') · hoặc kiểm tra thân m11()
              còn nhánh color-mix (v1 bug: đổi thân hàm mà giữ tên vẫn PASS).
`);
}

if (legacy.length > 0) {
  ok = false;
  console.error(`\n[theme-guard] FAIL · ${legacy.length} utility legacy -opacity-N (không tác dụng trên --m11-*):`);
  for (const h of legacy) console.error(`  ${h.file}:${h.line}  ${h.cls}`);
}

if (snapshotDiff && snapshotDiff.lost.length > 0) {
  ok = false;
  console.error(`\n[theme-guard] FAIL · ${snapshotDiff.lost.length} selector MẤT so với snapshot (hồi quy diện rộng):`);
  for (const s of snapshotDiff.lost.slice(0, 20)) console.error(`  MẤT ${s}`);
  if (snapshotDiff.lost.length > 20) console.error(`  ... và ${snapshotDiff.lost.length - 20} nữa`);
  console.error(`
[theme-guard] Selector biến mất giữa các phiên = hồi quy. Nếu cố ý (utility bỏ):
              rm tests/__snapshots__/tailwind-selectors.txt && npm test   (để tái snapshot).
`);
}

if (snapshotDiff && snapshotDiff.added.length > 0) {
  console.warn(`\n[theme-guard] WARN · ${snapshotDiff.added.length} selector THÊM so với snapshot:`);
  for (const s of snapshotDiff.added.slice(0, 10)) console.warn(`  THÊM ${s}`);
  if (snapshotDiff.added.length > 10) console.warn(`  ... và ${snapshotDiff.added.length - 10} nữa`);
  console.warn(`              Nếu có chủ đích: xoá snapshot + npm test lại để tái snapshot.`);
}

if (rawVarKeys.size > 0) {
  console.warn(`\n[theme-guard] WARN · ${rawVarKeys.size} color key khai báo bằng chuỗi 'var()' thô: ${[...rawVarKeys].join(', ')}`);
  console.warn(`              Chưa gây lỗi vì chưa có call-site alpha /N.`);
  console.warn(`              Bọc m11('--m11-x') để khỏi vỡ khi ai đó dùng alpha sau này (M4).`);
}

if (ok) {
  console.log(`\n[theme-guard] PASS · 0 utility mất · 0 legacy opacity · 0 selector regression`);
  process.exit(0);
}
process.exit(1);
