#!/usr/bin/env node
// theme-guard v3 (FIX-N · 2026-08-08) — kiểm kê KÊNH + guard-hoá ngưỡng contrast.
//
// v1 (c174c7b) đọc source thật nhưng SAI TẦNG (chỉ tên helper).
// v2 (b889f95) khẳng định trên CSS output — nhưng vẫn:
//   - ghi đè `content` bằng hằng số → mù toàn CSS nếu ai đổi content thật (N1)
//   - tự tạo snapshot khi thiếu + hướng dẫn `rm` trong FAIL message → cửa hậu (N2)
//   - dùng ALPHA_RE khớp cú pháp → báo đỏ nhầm `rgb(var(--x) / α)` (N4)
//   - contrast kiểm bằng tay → mỗi vòng sót một kênh (N5)
//
// v3:
//   N1 — chuẩn hoá (POSIX + tuyệt đối theo ROOT) content ĐỌC TỪ config, không đè.
//   N2 — snapshot thiếu → FAIL, không tự tạo. UPDATE_THEME_SNAPSHOT=1 mới tái tạo.
//        In `snapshot: N selectors · mtime` mỗi lần chạy.
//   N4 — so-body: body của `.X/N` == body của `.X` ⇒ alpha bị nuốt ⇒ FAIL.
//        Bỏ ALPHA_RE cú pháp (bug: chặn nhầm form Tailwind rgb(var(--x)/α)).
//   N5 — với mỗi cặp (bg-<key> hoặc from/via/to-<key>, text-<key>) trong className,
//        resolve hex, tính contrast WCAG 2.1, FAIL nếu < 4.5 (trừ allowlist).
//        Gradient: điểm dừng SÁNG NHẤT. Skipped cặp không resolve được → in số.

import fs from 'node:fs';
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, isAbsolute, resolve as pathResolve } from 'node:path';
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
const ALLOWLIST_PATH = join(__dirname, 'theme-allowlist.json');
const GLOBALS_CSS_PATH = join(ROOT, 'src/app/globals.css');

// ─── N1 · Load config + chuẩn hoá content ────────────────────────────────
const jiti = require('jiti')(__filename, { interopDefault: true, cache: false, requireCache: false });
const rawConfig = jiti(CONFIG_PATH);

// N1: normalize content ĐỌC TỪ config (không ghi đè).
// Windows fast-glob bug: backslash trong glob làm sinh CSS thiếu 200+ utilities
// silently → nhưng cách vá không phải là hằng số, mà là **chuẩn hoá** entries có sẵn:
// resolve tương đối theo ROOT (Tailwind CLI cwd) + đổi \ → /.
function normalizeContentEntry(entry, cfgDir) {
  if (typeof entry !== 'string') return entry;                 // { files, extract } object dạng khác
  const abs = isAbsolute(entry) ? entry : pathResolve(cfgDir, entry);
  return abs.replace(/\\/g, '/');
}
const cfgContent = Array.isArray(rawConfig.content)
  ? rawConfig.content
  : (rawConfig.content && rawConfig.content.files) || [];
if (cfgContent.length === 0) {
  console.error('[theme-guard] FATAL · rawConfig.content rỗng — Tailwind sẽ không sinh utility nào. Sửa tailwind.config.ts.');
  process.exit(1);
}
const normalizedContent = cfgContent.map((e) => normalizeContentEntry(e, ROOT));
const runtimeConfig = { ...rawConfig, content: normalizedContent };
const resolveConfig = require('tailwindcss/resolveConfig');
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
const cssRaw = (await postcss([tailwind(runtimeConfig)])
  .process('@tailwind utilities;', { from: undefined })).css;

// ─── Selector map (PostCSS AST — @media/@supports safe) ─────────────────
function extractSelectorMap(css) {
  const bodies = new Map();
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

// ─── N4 · So-body cho class alpha ───────────────────────────────────────
// body(.X/N) == body(.X) → alpha nuốt → FAIL. Không phụ thuộc cú pháp
// (color-mix / rgb var / rgb số / palette default đều pass đúng).
const PREFIXES = [
  'bg', 'text', 'border', 'ring', 'divide', 'from', 'to', 'via',
  'fill', 'stroke', 'outline', 'shadow', 'accent', 'caret', 'decoration', 'placeholder',
];
const CLASS_RE = /(?:^|[\s:'"`{(])((?:[a-z]+:)*(?:[a-z][a-z0-9-]*))\/(\[[^\]]+\]|[0-9]+)/g;
const missing = [];

const selectorsSortedByLen = [...selectorSetUnescaped].sort((a, b) => b.length - a.length);
function findBody(target) {
  if (bodiesUnescaped.has(target)) return bodiesUnescaped.get(target);
  for (const sel of selectorsSortedByLen) {
    if (sel.startsWith(target) && (sel.length === target.length || /^[:\[\s>+~,.]/.test(sel[target.length]))) {
      return bodiesUnescaped.get(sel);
    }
  }
  return null;
}
function baseBody(baseClass) {
  // Tìm body của selector `.baseClass` KHÔNG variant (base để so).
  return bodiesUnescaped.get('.' + baseClass) || null;
}
// N4-fix: khi base không tồn tại (JIT không sinh vì src không dùng), fallback
// dùng "body có chứa alpha fraction N/100" — bằng chứng alpha thực sự hiện thực
// trong CSS output. Bao phủ mọi form: color-mix `calc(0.1 * 100%)`, rgb `/ 0.1`,
// rgba `,0.1)`, hsla `,0.1)`. Form5 (var() không alpha) → body = `var(--m11-x)`
// không chứa fraction → FAIL.
function alphaFraction(alpha) {
  if (alpha.startsWith('[') && alpha.endsWith(']')) return alpha.slice(1, -1);
  const n = Number(alpha);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  // Tailwind normalize `/10` → 0.1 · `/25` → 0.25 · `/5` → 0.05.
  return String(n / 100);
}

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
      if (!colorKeys.has(key)) continue;
      const target = '.' + withVariant + '/' + alpha;
      const body = findBody(target);
      if (body === null) {
        missing.push({ file: relative(ROOT, file), line: i + 1, cls: `${withVariant}/${alpha}`, reason: 'KHÔNG sinh ra CSS' });
        continue;
      }
      // N4: 2-tầng kiểm alpha thật sự tác dụng:
      // Tầng A (so-body): body(.X/N) == body(.X) → alpha nuốt (chỉ áp dụng khi
      //   có base body, tức src có dùng cả .X không alpha).
      // Tầng B (fraction-in-body): body phải chứa fraction N/100 — bằng chứng
      //   alpha thật sự hiện thực. Bao phủ khi JIT không sinh base (src chỉ
      //   dùng alpha versions).
      const baseB = baseBody(base);
      const norm = (s) => s.replace(/^;+/, '').replace(/\s+/g, ' ').trim();
      let alphaFail = null;
      if (baseB && norm(body) === norm(baseB)) {
        alphaFail = `body của .${withVariant}/${alpha} == body của .${base} → alpha bị nuốt (chỉ: ${norm(body).slice(0, 90)})`;
      } else {
        const frac = alphaFraction(alpha);
        if (frac !== null && !body.includes(frac)) {
          alphaFail = `body của .${withVariant}/${alpha} KHÔNG chứa fraction ${frac} (${norm(body).slice(0, 90)})`;
        }
      }
      if (alphaFail) {
        missing.push({ file: relative(ROOT, file), line: i + 1, cls: `${withVariant}/${alpha}`, reason: alphaFail });
      }
    }
  }
}

// ─── Legacy -opacity-N ──────────────────────────────────────────────────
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

// ─── N2 · Snapshot diff (thiếu snapshot → FAIL, không tự tạo) ───────────
const currentSelectors = [...selectorSet].sort();
const UPDATE = process.env.UPDATE_THEME_SNAPSHOT === '1';
let snapshotState = 'ok';
let snapshotDiff = null;
let snapshotMtime = null;
if (!existsSync(SNAPSHOT_FILE)) {
  if (UPDATE) {
    if (!existsSync(SNAPSHOT_DIR)) fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    fs.writeFileSync(SNAPSHOT_FILE, currentSelectors.join('\n') + '\n');
    snapshotMtime = new Date().toISOString();
    snapshotState = 'created';
  } else {
    snapshotState = 'missing';
  }
} else {
  const snap = fs.readFileSync(SNAPSHOT_FILE, 'utf8').split('\n').filter(Boolean);
  const stat = statSync(SNAPSHOT_FILE);
  snapshotMtime = stat.mtime.toISOString();
  const snapSet = new Set(snap);
  const curSet = new Set(currentSelectors);
  const lost = snap.filter((s) => !curSet.has(s));
  const added = currentSelectors.filter((s) => !snapSet.has(s));
  if (UPDATE && (lost.length || added.length)) {
    fs.writeFileSync(SNAPSHOT_FILE, currentSelectors.join('\n') + '\n');
    snapshotMtime = new Date().toISOString();
    snapshotState = 'updated';
  } else {
    snapshotDiff = { lost, added };
  }
}

// ─── N5 · Guard-hoá contrast ────────────────────────────────────────────
// Resolve hex cho token key: theme.colors[key] cho Tailwind (function/string),
// fallback --m11-* trong globals.css cho function output.
// Phase A-R: hệ token 2 tầng. Tier 1 là hex, Tier 2 là var() trỏ Tier 1.
// Đọc MỌI custom property có giá trị hex, và resolve var() lồng nhau tối đa
// 6 tầng — để guard không mù khi ai đó thêm một tầng alias mới.
const globalsCss = fs.readFileSync(GLOBALS_CSS_PATH, 'utf8');
const hexMap = {};   // --x → #hex
const refMap = {};   // --x → --y  (alias)
for (const [, name, hex] of globalsCss.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
  hexMap[name] = hex.toLowerCase();
}
for (const [, name, ref] of globalsCss.matchAll(/(--[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)\s*;/g)) {
  refMap[name] = ref;
}
function deref(varName) {
  let cur = varName;
  for (let i = 0; i < 6; i++) {
    if (hexMap[cur]) return hexMap[cur];
    if (!refMap[cur]) return null;
    cur = refMap[cur];
  }
  return null;
}
function resolveKeyToHex(key) {
  if (key === 'white') return '#ffffff';
  if (key === 'black') return '#000000';
  const val = resolved.theme.colors[key];
  if (typeof val === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(val)) return val.toLowerCase();
  if (typeof val === 'function') {
    const m = String(val()).match(/var\((--[a-z0-9-]+)\)/);
    if (m) return deref(m[1]);
  }
  return null;
}
function contrast(a, b) {
  const hex = (h) => { h = h.replace('#',''); if (h.length===3) h = h.split('').map(x=>x+x).join(''); return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]; };
  const lin = (v) => { const s = v/255; return s <= 0.03928 ? s/12.92 : Math.pow((s+0.055)/1.055, 2.4); };
  const L = (c) => { const [r,g,b] = hex(c); return 0.2126*lin(r) + 0.7152*lin(g) + 0.0722*lin(b); };
  const la = L(a), lb = L(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// Allowlist
let allowlist = [];
if (existsSync(ALLOWLIST_PATH)) {
  const raw = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
  allowlist = Array.isArray(raw.entries) ? raw.entries : [];
  // N5: chống allowlist mục nát — verify file:dòng còn tồn tại + có nội dung.
  for (const entry of allowlist) {
    const ep = join(ROOT, entry.file);
    if (!existsSync(ep)) {
      console.error(`[theme-guard] FAIL · allowlist entry trỏ file không tồn tại: ${entry.file}:${entry.line}`);
      process.exit(1);
    }
    const src = fs.readFileSync(ep, 'utf8').split('\n');
    if (!src[entry.line - 1] || src[entry.line - 1].trim() === '') {
      console.error(`[theme-guard] FAIL · allowlist entry trỏ file:dòng trống: ${entry.file}:${entry.line}`);
      process.exit(1);
    }
  }
}
function inAllowlist(file, line) {
  return allowlist.find((e) => e.file === file && e.line === line);
}

// Contrast pair check
const contrastFail = [];
let contrastSkipped = 0;
let contrastChecked = 0;

const BG_RE = /(?:^|[\s:'"`{(])(?:[a-z]+:)*(bg|from|via|to)-([a-z][a-z0-9-]*)(?![/\w])/g;
const TXT_RE = /(?:^|[\s:'"`{(])(?:[a-z]+:)*text-([a-z][a-z0-9-]*)(?![/\w])/g;

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Chỉ scan trong đoạn className="..." hoặc className={... 'X Y'}
    // Đơn giản: coi cả line — false positive vẫn ít vì cần cả bg + text cùng dòng.
    const bgs = [...line.matchAll(BG_RE)].map((m) => ({ kind: m[1], key: m[2] }));
    const txts = [...line.matchAll(TXT_RE)].map((m) => m[1]);
    if (bgs.length === 0 || txts.length === 0) continue;

    // Kênh gradient: có `from-<k>` hoặc `via-<k>` hoặc `to-<k>` → ca xấu nhất
    // là điểm dừng SÁNG NHẤT. Nếu có `bg-<k>` cùng dòng, cũng tính.
    // Resolve hex cho từng "nền" và từng "chữ"; skipped nếu resolve fail.
    // Fix (2026-08-08): KHÔNG skip cả cặp nếu có non-color mixed (text-xs,
    // text-sm là font-size utility, không phải color). Chỉ loại token
    // không resolve được, tiếp tục check với các token còn lại. `skipped`
    // đếm số line không detect được BẤT KỲ cặp nào.
    const bgHexList = bgs
      .map((b) => ({ ...b, hex: resolveKeyToHex(b.key) }))
      .filter((b) => b.hex !== null);
    const txtHexList = txts
      .map((k) => ({ key: k, hex: resolveKeyToHex(k) }))
      .filter((t) => t.hex !== null);
    if (bgHexList.length === 0 || txtHexList.length === 0) {
      contrastSkipped++;
      continue;
    }

    // Với mỗi text × ca xấu nhất (bg sáng nhất theo luminance)
    // → lấy nền có luminance cao nhất (khó đọc chữ trắng nhất).
    const lin = (v) => { const s = v/255; return s <= 0.03928 ? s/12.92 : Math.pow((s+0.055)/1.055, 2.4); };
    const L = (c) => { const h = c.replace('#',''); const [r,g,b] = [0,2,4].map(i => parseInt(h.slice(i,i+2),16)); return 0.2126*lin(r) + 0.7152*lin(g) + 0.0722*lin(b); };
    const worstBg = bgHexList.reduce((a, b) => L(b.hex) > L(a.hex) ? b : a);

    for (const txt of txtHexList) {
      contrastChecked++;
      const cr = contrast(txt.hex, worstBg.hex);
      const relFile = relative(ROOT, file).replace(/\\/g, '/');
      const allow = inAllowlist(relFile, i + 1);
      const threshold = allow ? allow.threshold : 4.5;
      if (cr < threshold) {
        contrastFail.push({
          file: relFile, line: i + 1,
          bg: `${worstBg.kind}-${worstBg.key} (${worstBg.hex})`,
          fg: `text-${txt.key} (${txt.hex})`,
          ratio: cr.toFixed(2),
          threshold,
        });
      }
    }
  }
}

// ─── Report ─────────────────────────────────────────────────────────────
console.log(`[theme-guard v3] content: ${normalizedContent.length} entries · ${normalizedContent[0]}${normalizedContent.length > 1 ? ' +' + (normalizedContent.length - 1) : ''}`);
console.log(`[theme-guard v3] theme.colors resolved: ${colorKeys.size} keys`);
console.log(`[theme-guard v3] compiled CSS selectors: ${selectorSet.size}`);

// Snapshot state
if (snapshotState === 'missing') {
  console.error(`\n[theme-guard v3] FAIL · snapshot thiếu tại tests/__snapshots__/tailwind-selectors.txt`);
  console.error(`              Tạo lần đầu (có chủ đích): UPDATE_THEME_SNAPSHOT=1 npm test`);
  process.exit(1);
} else if (snapshotState === 'created') {
  console.log(`[theme-guard v3] snapshot CREATED: ${currentSelectors.length} selectors · mtime ${snapshotMtime}`);
} else if (snapshotState === 'updated') {
  console.log(`[theme-guard v3] snapshot UPDATED (UPDATE_THEME_SNAPSHOT=1): ${currentSelectors.length} selectors · mtime ${snapshotMtime}`);
} else {
  console.log(`[theme-guard v3] snapshot: ${currentSelectors.length} selectors · mtime ${snapshotMtime}`);
}

// N5: in allowlist mỗi lần chạy — cửa thoát phải hiện hình
if (allowlist.length > 0) {
  console.log(`\n[theme-guard v3] allowlist (${allowlist.length} entries, contrast rule opt-out):`);
  for (const e of allowlist) {
    console.log(`  ${e.file}:${e.line} · threshold ${e.threshold} · ${e.reason.slice(0, 100)}${e.reason.length > 100 ? '…' : ''}`);
  }
}

// Contrast summary
console.log(`\n[theme-guard v3] contrast rule: checked ${contrastChecked} cặp · skipped ${contrastSkipped} (nền/chữ không resolve được — non-token, arbitrary, inline)`);

let ok = true;

if (missing.length > 0) {
  ok = false;
  console.error(`\n[theme-guard v3] FAIL · ${missing.length} class alpha KHÔNG sinh CSS hoặc MẤT hiệu ứng alpha:`);
  for (const h of missing) console.error(`  ${h.file}:${h.line}  ${h.cls}  → ${h.reason}`);
  console.error(`
[theme-guard v3] CẤM: class alpha /N mà Tailwind KHÔNG sinh CSS hoặc body y hệt bản không alpha.
[theme-guard v3] KHÔNG CẤM: /N trên palette mặc định (bg-black/50, bg-red-500/20, text-white/70).
[theme-guard v3] KHÔNG CẤM: /N trên token --m11-* đã bọc m11() — cách dùng đúng.
[theme-guard v3] CÁCH SỬA: bọc khoá đó bằng m11('--m11-x'), hoặc kiểm tra thân m11() còn nhánh color-mix.
`);
}

if (legacy.length > 0) {
  ok = false;
  console.error(`\n[theme-guard v3] FAIL · ${legacy.length} utility legacy -opacity-N:`);
  for (const h of legacy) console.error(`  ${h.file}:${h.line}  ${h.cls}`);
}

if (snapshotDiff && snapshotDiff.lost.length > 0) {
  ok = false;
  console.error(`\n[theme-guard v3] FAIL · ${snapshotDiff.lost.length} selector MẤT so với snapshot (hồi quy):`);
  for (const s of snapshotDiff.lost.slice(0, 20)) console.error(`  MẤT ${s}`);
  if (snapshotDiff.lost.length > 20) console.error(`  ... và ${snapshotDiff.lost.length - 20} nữa`);
  console.error(`
[theme-guard v3] Nếu selector này bị bỏ có chủ đích, chạy UPDATE_THEME_SNAPSHOT=1 npm test
              và nêu lý do trong commit message.
`);
}

if (snapshotDiff && snapshotDiff.added.length > 0) {
  console.warn(`\n[theme-guard v3] WARN · ${snapshotDiff.added.length} selector THÊM so với snapshot:`);
  for (const s of snapshotDiff.added.slice(0, 10)) console.warn(`  THÊM ${s}`);
  if (snapshotDiff.added.length > 10) console.warn(`  ... và ${snapshotDiff.added.length - 10} nữa`);
  console.warn(`              Nếu có chủ đích: UPDATE_THEME_SNAPSHOT=1 npm test và ghi lý do commit.`);
}

if (contrastFail.length > 0) {
  ok = false;
  console.error(`\n[theme-guard v3] FAIL · ${contrastFail.length} cặp text/bg dưới ngưỡng contrast:`);
  for (const h of contrastFail) {
    console.error(`  ${h.file}:${h.line}  ${h.fg} / ${h.bg} = ${h.ratio}:1 (cần ≥ ${h.threshold})`);
  }
  console.error(`
[theme-guard v3] CẤM: chữ trên nền với contrast < ngưỡng (WCAG 2.1 SC 1.4.3: 4.5 · SC 1.4.11: 3.0 non-text).
              Gradient tính theo điểm dừng SÁNG NHẤT.
[theme-guard v3] Cách sửa: đổi token nền/chữ theo bảng trong PLAN.md §3 (accent-2 cho chữ trắng,
              accent-3 cho chữ trên tint). Nếu là non-text (dot aria-hidden, ring) hoặc
              logotype exempt WCAG 1.4.3 → thêm vào tests/theme-allowlist.json với reason.
`);
}

if (ok) {
  console.log(`\n[theme-guard v3] PASS · 0 utility mất · 0 legacy · 0 selector regression · 0 contrast fail`);
  process.exit(0);
}
process.exit(1);
