#!/usr/bin/env node
// theme-guard v4 (FIX-R2 §1 · 2026-08-08) — vá 3 vùng mù của v3.
//
// v3 (4539a0c) đóng N1-N5 nhưng vẫn:
//   Q2 — rule contrast chỉ scan CÙNG DÒNG. Thật: 129 dòng bg-dash-* trong .tsx,
//        chỉ 51 có text-* cùng dòng ⇒ 78 dòng thoát im lặng, `continue` trước
//        khi tăng skipped ⇒ báo cáo "skipped: 54" không phản ánh vùng mù thật.
//   Q3 — allowlist chỉ kiểm "dòng không rỗng". Entry mục nát (dòng lệch, entry
//        thừa không chặn FAIL nào) đều PASS im lặng.
//   T1 — không rule nào chặn component chạm Tier 1 (var(--n/accent/good/bad/warn/info)-N).
//
// v4:
//   §1a — thêm `skipped-no-text: N` (dòng có nền không có chữ cùng dòng); in ra
//        mỗi lần chạy. Rule mô tả tự nói giới hạn "cùng dòng".
//        Nâng bao phủ: quét cặp cha-con trong cùng file JSX — thẻ có class nền
//        token + thẻ con trong 5 dòng kế tiếp có class chữ token ⇒ cặp. Ca
//        không chắc (var không fallback, arbitrary) ⇒ skipped, KHÔNG FAIL.
//        Trace `${var}` qua same-file `const X = ... ?? 'literal'` pattern.
//   §1b — allowlist entry BẮT BUỘC trường `snippet` (chuỗi con phải có mặt ở
//        dòng đó). Không khớp ⇒ FAIL. Bổ sung hit-tracking: entry không chặn
//        FAIL nào ⇒ WARN "allowlist entry không có tác dụng".
//   §1c — quét src/**/*.tsx và mọi .css NGOÀI globals.css: nếu dùng trực tiếp
//        var(--(n|accent|good|bad|warn|info)-N) hoặc var(--data-cat|seq|div-*) ⇒ FAIL.
//        Component chỉ được dùng vai trò Tier 2 (--surface-*, --text-*, --chart-*, ...).
//        KHÔNG CẤM: globals.css (nơi khai báo), tailwind.config.ts (nơi ánh xạ).
//   §1d — Rule contrast trong CSS files (FIX-R2 §3). Parse postcss AST, với mỗi
//        rule extract background+color same-block. Resolve var()/color-mix()/gradient.
//        FAIL nếu contrast < 4.5. Lượt hai (ĐK-1b): ghép rule chỉ-color với rule
//        chỉ-bg có selector TIỀN TỐ dài nhất khớp (`.gag-drawer` bg ↔ `.gag-drawer-item`
//        color) — semantic parent-child qua naming convention. Ca không chắc ⇒ skipped.
//        In đủ: skipped-only-color · skipped-only-bg · skipped-no-resolve · skipped-color-mix.
//   §1e — Rule contrast trong INLINE JSX style object (FIX-R2 §4). Scan `.tsx`
//        cho `style={{ ... }}` object. Extract background/background-color/color
//        literal string 'X' hoặc "X" (bỏ qua conditional/spread — skipped). Resolve
//        hex hoặc var(Tier 2). Same-object bg+color pair → contrast check.
//        In đủ: skipped-only-color · skipped-only-bg · skipped-no-resolve · skipped-non-literal.
//   §1f — Class Tailwind color-prefix (FIX-R2 §5, 2026-08-08). Scan `.tsx/.ts`
//        cho mọi class có prefix ∈ {bg,text,border,ring,divide,from,to,via,fill,
//        stroke,outline,shadow,accent,caret,decoration,placeholder}. Nếu selector
//        `.class` KHÔNG có trong selectorSetUnescaped (JIT compile output) ⇒ FAIL.
//        Vá bug im lặng `bg-nav-active-bg` (khoá thiếu → utility không sinh →
//        chip không có nền). §1a/§1a-2 filter theo colorKeys.has(key) nên miss.
//
// v3 body giữ nguyên (N1-N5); v4 thêm block đầu file + patches ở allowlist load,
// contrast pair check, và report.

import fs from 'node:fs';
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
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
// fallback var(--*) cho function output.
// FIX-R2 §3 E1: thu thập custom property từ MỌI file CSS được scan (không chỉ
// globals.css) — vì --aw-* khai LOCAL trong .aw-root của aw-overview.css.
// Nếu chỉ đọc globals, guard chỉ chấm 2/18 cặp same-block trong aw-overview,
// che vùng mù bởi skipped-no-resolve. File-local wins nếu trùng tên (namespace
// riêng --aw-*/--m11-*/--th-*/--n-* nên không xung đột thực tế).
const hexMap = {};   // --x → #hex
const refMap = {};   // --x → --y  (alias)
const alphaMap = {}; // --x → {r,g,b,a}  (K-GUARD-ALPHA-RESOLVE · D353)
// K-GUARD-ALPHA-RESOLVE (D353): parse CSS Color 4 alpha syntax so alpha-terminal
// tokens like `--ink-1: rgb(0 0 0 / 0.88)` become first-class map entries.
// Covers all four variants: `rgb(r g b / a)` · `rgb(r,g,b,a)` · `rgba(r,g,b,a)` · `rgb(r g b / N%)`.
const ALPHA_DECL_RE = /(--[a-z0-9-]+)\s*:\s*rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)\s*[,/]\s*(\d+(?:\.\d+)?%?)\s*\)\s*[;}]/g;
for (const cssFile of files.filter(f => f.endsWith('.css'))) {
  const src = fs.readFileSync(cssFile, 'utf8');
  for (const [, name, hex] of src.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*[;}]/g)) {
    hexMap[name] = hex.toLowerCase();
  }
  for (const [, name, ref] of src.matchAll(/(--[a-z0-9-]+)\s*:\s*var\(\s*(--[a-z0-9-]+)\s*\)\s*[;}]/g)) {
    refMap[name] = ref;
  }
  for (const [, name, r, g, b, aStr] of src.matchAll(ALPHA_DECL_RE)) {
    const a = aStr.endsWith('%') ? Number(aStr.slice(0, -1)) / 100 : Number(aStr);
    alphaMap[name] = { r: Number(r), g: Number(g), b: Number(b), a };
  }
}

// K-GUARD-ALPHA-RESOLVE (D353): Porter-Duff source-over composite of an alpha rgb
// over an opaque hex background. Formula per-channel: out = round(bg + (fg - bg) * a).
// Reproduces Worker B_new's Wave-1 hex exactly: --ink-1 (α=0.88) over #fff = #1f1f1f;
// --ink-2 (α=0.65) over #fff = #595959.
function compositeAlphaOverHex(alpha, bgHex) {
  const bg = bgHex.replace('#', '');
  const bgR = parseInt(bg.slice(0, 2), 16);
  const bgG = parseInt(bg.slice(2, 4), 16);
  const bgB = parseInt(bg.slice(4, 6), 16);
  const oR = Math.round(bgR + (alpha.r - bgR) * alpha.a);
  const oG = Math.round(bgG + (alpha.g - bgG) * alpha.a);
  const oB = Math.round(bgB + (alpha.b - bgB) * alpha.a);
  const toHex2 = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex2(oR)}${toHex2(oG)}${toHex2(oB)}`;
}

// K-GUARD-ALPHA-RESOLVE (D353): peek the terminal kind of a var() chain — 'hex',
// 'alpha', or null (dangling / cycle). Callers use this to decide whether to
// pass a partner-hex surface into deref.
function terminalKind(varName) {
  let cur = varName;
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    if (seen.has(cur)) return null;
    seen.add(cur);
    if (hexMap[cur]) return 'hex';
    if (alphaMap[cur]) return 'alpha';
    if (!refMap[cur]) return null;
    cur = refMap[cur];
  }
  return null;
}

// K-GUARD-ALPHA-RESOLVE (D353): deref with optional surfaceHex. When the chain
// terminates in alphaMap, composite the alpha over surfaceHex and return the
// resulting opaque hex. Without a surfaceHex, an alpha terminal returns null
// (backward-compatible UNRESOLVABLE behaviour). Callers that pair two colours
// (§1d same-block, §1d prefix-pair, §1e inline) re-deref with the partner's
// resolved hex as surfaceHex.
function deref(varName, surfaceHex = null) {
  let cur = varName;
  for (let i = 0; i < 6; i++) {
    if (hexMap[cur]) return hexMap[cur];
    if (alphaMap[cur]) return surfaceHex ? compositeAlphaOverHex(alphaMap[cur], surfaceHex) : null;
    if (!refMap[cur]) return null;
    cur = refMap[cur];
  }
  return null;
}

// K-GUARD-ALPHA-RESOLVE (D353): resolveCssColor variant that threads surfaceHex
// into deref for alpha-terminal composite. Used at contrast-check time when
// a rule's bg or color didn't resolve because the token chain ended in an alpha
// primitive, and the partner side is a known opaque hex.
function resolveCssColorOverSurface(value, surfaceHex) {
  const v = value.trim();
  const varMatch = v.match(/var\(\s*(--[a-z0-9-]+)\s*\)/);
  if (varMatch) return deref(varMatch[1], surfaceHex);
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

// ─── §1b · Allowlist load + snippet enforcement + hit tracking ──────────
// v3 chỉ kiểm dòng không rỗng ⇒ entry lệch vẫn PASS im lặng.
// v4a: snippet BẮT BUỘC, khớp đúng entry.line ⇒ OK; lệch ⇒ FAIL.
// v4b (G5): snippet là CHÂN LÝ, entry.line là GỢI Ý.
//   Lý do: khối 2 thêm ~50 dòng thang dữ liệu vào globals.css, khối 3-4 sửa
//   ~600 lượt hex trong .tsx — mọi chèn/xoá dòng ở trên entry sẽ dời line
//   xuống, neo-cứng-line sẽ đỏ liên tục vì lý do vô hại.
//   Sửa:
//     - Tìm mọi dòng có `snippet` trong file. 0 hit ⇒ FAIL (snippet biến mất,
//       entry đã mất neo THẬT).
//     - Nếu 1 trong các hit trùng entry.line ⇒ dùng entry.line, OK.
//     - Nếu không, resolve về hit đầu tiên và in WARN "snippet nay ở dòng N,
//       cập nhật entry.line". Không FAIL — line chỉ để đọc nhanh, không kiểm.
//     - Snippet phải xuất hiện DUY NHẤT trong file (ambiguity ⇒ WARN yêu cầu
//       kéo dài snippet). Vẫn chọn hit đầu để tránh chết cứng.
const allowlistFailures = [];
const allowlistDrifts = [];
let allowlist = [];
if (existsSync(ALLOWLIST_PATH)) {
  const raw = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
  allowlist = Array.isArray(raw.entries) ? raw.entries : [];
  for (const entry of allowlist) {
    entry.hits = 0;
    entry.resolvedLine = entry.line;  // fallback nếu file/snippet không đọc được
    const ep = join(ROOT, entry.file);
    if (!existsSync(ep)) {
      allowlistFailures.push(`entry trỏ file không tồn tại: ${entry.file}:${entry.line}`);
      continue;
    }
    if (typeof entry.snippet !== 'string' || entry.snippet.length === 0) {
      allowlistFailures.push(`entry thiếu trường 'snippet' (bắt buộc từ v4): ${entry.file}:${entry.line}`);
      continue;
    }
    const src = fs.readFileSync(ep, 'utf8').split('\n');
    const matchLines = [];
    for (let i = 0; i < src.length; i++) {
      if (src[i].includes(entry.snippet)) matchLines.push(i + 1);
    }
    if (matchLines.length === 0) {
      allowlistFailures.push(
        `entry ${entry.file}:${entry.line} · snippet BIẾN MẤT khỏi file (entry đã mất neo thật):\n` +
        `        snippet mong đợi: ${JSON.stringify(entry.snippet)}`
      );
      continue;
    }
    if (matchLines.includes(entry.line)) {
      entry.resolvedLine = entry.line;   // đúng như entry ghi
    } else {
      entry.resolvedLine = matchLines[0];  // resolve về hit đầu
      allowlistDrifts.push(
        `entry ${entry.file}:${entry.line} · snippet nay ở dòng ${matchLines.join(', ')} — cập nhật entry.line = ${entry.resolvedLine}. Không FAIL: line chỉ là gợi ý, snippet mới là chân lý.`
      );
    }
    if (matchLines.length > 1) {
      allowlistDrifts.push(
        `entry ${entry.file}:${entry.line} · snippet xuất hiện ${matchLines.length} lần ở dòng [${matchLines.join(', ')}] — kéo dài snippet cho duy nhất, tránh ambiguity.`
      );
    }
  }
}
function inAllowlist(file, line) {
  const entry = allowlist.find((e) => e.file === file && e.resolvedLine === line);
  if (entry) entry.hits++;
  return entry;
}

// ─── §1a · Rule contrast (same-line) — nay đếm 3 loại skipped riêng ─────
// Giới hạn: chỉ tính cặp khi bg và text CÙNG MỘT DÒNG. Cha-con qua dòng khác
// nằm ở scan §1a-2 bên dưới. Ba loại skipped:
//   skipped-no-text   — dòng có nền token nhưng KHÔNG chữ token cùng dòng (78/129
//                       dòng bg-dash-* thoát v3 im lặng). Đây là vùng mù chính.
//   skipped-no-bg     — dòng có chữ token nhưng KHÔNG nền token cùng dòng.
//   skipped-no-resolve — cả 2 có nhưng resolve hex fail (non-token, arbitrary).
const contrastFail = [];
let skippedNoText = 0;
let skippedNoBg = 0;
let skippedNoResolve = 0;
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
    // §1a: đếm skipped chính xác — v3 continue im lặng khi chỉ có bg hoặc chỉ có
    // text. Cần lọc theo colorKeys để loại `text-xs`, `text-sm` (font-size) —
    // chúng không phải color token, không đại diện "chữ tô màu".
    const bgsKnown = bgs.filter((b) => colorKeys.has(b.key));
    const txtsKnown = txts.filter((k) => colorKeys.has(k));
    if (bgsKnown.length > 0 && txtsKnown.length === 0) { skippedNoText++; continue; }
    if (bgsKnown.length === 0 && txtsKnown.length > 0) { skippedNoBg++; continue; }
    if (bgsKnown.length === 0 && txtsKnown.length === 0) continue;

    // Kênh gradient: có `from-<k>` hoặc `via-<k>` hoặc `to-<k>` → ca xấu nhất
    // là điểm dừng SÁNG NHẤT. Nếu có `bg-<k>` cùng dòng, cũng tính.
    // Resolve hex cho từng "nền" và từng "chữ"; skipped-no-resolve nếu resolve
    // fail (token nằm ngoài theme.colors — thường là non-color utility đã lọt).
    const bgHexList = bgsKnown
      .map((b) => ({ ...b, hex: resolveKeyToHex(b.key) }))
      .filter((b) => b.hex !== null);
    const txtHexList = txtsKnown
      .map((k) => ({ key: k, hex: resolveKeyToHex(k) }))
      .filter((t) => t.hex !== null);
    if (bgHexList.length === 0 || txtHexList.length === 0) {
      skippedNoResolve++;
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

// ─── §1a-2 · Parent-child JSX scan (5 dòng, có var-fallback trace) ──────
// Vá vùng mù cha-con của rule same-line: thẻ có class NỀN token + thẻ con
// trong 5 dòng kế tiếp có class CHỮ token ⇒ cặp. FAIL anchor tại DÒNG BG
// (nguồn màu "chính" của cặp) — allowlist neo đúng vào đó.
// Trace `${var}` qua same-file pattern `const X = ... ?? 'literal';`
// (ca dùng biến gán từ status map — CidRiskW12 STATUS_DOT/STATUS_TEXT).
// Ca không chắc (biến không có fallback, arbitrary value) ⇒ skipped, KHÔNG FAIL.
const chaConFail = [];
const chaConDump = [];  // TMP dump khi DUMP_CHA_CON=1
let chaConChecked = 0;
let chaConSkippedVar = 0;

const VAR_FALLBACK_RE = /const\s+(\w+)\s*=\s*[^;]*\?\?\s*['"]([a-z][a-z0-9-]*)['"]\s*;/g;
const TEMPLATE_VAR_RE = /\$\{(\w+)\}/g;

for (const file of files) {
  if (!file.endsWith('.tsx')) continue;
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');

  // Collect var-fallback map for this file
  const varMap = new Map();
  for (const [, name, lit] of src.matchAll(VAR_FALLBACK_RE)) {
    varMap.set(name, lit);
  }

  // Extract per-line bg-keys and text-keys (literal + var-resolved from fallback).
  // G1: cần thêm 2 thuộc tính JSX để rule cha-con không bắt sai:
  //   - selfClosing: thẻ kết thúc bằng '/>' KHÔNG có con, không thể làm cha.
  //   - indent: số cột indent đầu dòng. Con thật của thẻ JSX phải indent SÂU
  //     hơn cha (React formatter); indent(con) <= indent(cha) là ANH EM.
  function extractTokens(line) {
    const bgs = new Set();
    const txts = new Set();
    let hasUnresolvedVar = false;
    for (const [, , key] of line.matchAll(BG_RE)) {
      if (colorKeys.has(key)) bgs.add(key);
    }
    for (const [, key] of line.matchAll(TXT_RE)) {
      if (colorKeys.has(key)) txts.add(key);
    }
    for (const [, name] of line.matchAll(TEMPLATE_VAR_RE)) {
      const lit = varMap.get(name);
      if (!lit) { hasUnresolvedVar = true; continue; }
      const m = lit.match(/^(bg|from|via|to|text)-([a-z][a-z0-9-]*)$/);
      if (!m) continue;
      const [, kind, key] = m;
      if (!colorKeys.has(key)) continue;
      if (kind === 'text') txts.add(key);
      else bgs.add(key);
    }
    const indentMatch = line.match(/^([ \t]*)/);
    const indent = indentMatch ? indentMatch[1].replace(/\t/g, '  ').length : 0;
    return {
      bgs: [...bgs], txts: [...txts], hasUnresolvedVar,
      hasJsx:       /<[A-Za-z]/.test(line),
      selfClosing:  /\/>\s*$/.test(line),        // thẻ tự đóng — không có con
      closingTag:   /^\s*<\/[A-Za-z]/.test(line), // dòng bắt đầu bằng </X (đóng thẻ)
      indent,
    };
  }
  const perLine = lines.map(extractTokens);

  // Cha bg + con text trong 5 dòng: FAIL anchor tại DÒNG BG (cha).
  // G1: 3 điều kiện để loại giả cùng lúc:
  //   (a) cha KHÔNG self-closing (`/>`) — thẻ tự đóng không có con.
  //   (b) indent(con) > indent(cha) — con thật indent SÂU hơn cha (loại anh em).
  //   (c) khi gặp closing tag (`</X>` mở đầu dòng) có indent <= indent(cha),
  //       BREAK — cha đã đóng, nhánh sau là cousin (anh em của cha), không con.
  for (let i = 0; i < lines.length; i++) {
    const cur = perLine[i];
    if (!cur.hasJsx || cur.bgs.length === 0) continue;
    if (cur.selfClosing) continue;   // G1(a): thẻ tự đóng không thể có con
    for (const bgKey of cur.bgs) {
      const bgHex = resolveKeyToHex(bgKey);
      if (bgHex === null) { chaConSkippedVar++; continue; }
      // Tìm text con trong 5 dòng kế tiếp
      const end = Math.min(i + 5, lines.length - 1);
      for (let j = i + 1; j <= end; j++) {
        const child = perLine[j];
        // G1(c): closing tag `</X>` cùng-hoặc-nhạt hơn indent cha ⇒ cha đã đóng,
        //        BREAK. Mọi dòng kế tiếp không còn là con của cha nữa.
        if (child.closingTag && child.indent <= cur.indent) break;
        if (!child.hasJsx || child.txts.length === 0) continue;
        if (child.indent <= cur.indent) continue;   // G1(b): con thật indent SÂU hơn cha
        for (const txtKey of child.txts) {
          const txtHex = resolveKeyToHex(txtKey);
          if (txtHex === null) { chaConSkippedVar++; continue; }
          chaConChecked++;
          const cr = contrast(txtHex, bgHex);
          const relFile = relative(ROOT, file).replace(/\\/g, '/');
          const allow = inAllowlist(relFile, i + 1);   // anchor cha (BG)
          const threshold = allow ? allow.threshold : 4.5;
          if (process.env.DUMP_CHA_CON === '1') {
            chaConDump.push(`${relFile}:${i + 1}→${j + 1}  bg-${bgKey}/text-${txtKey}  ${cr.toFixed(2)}:1`);
          }
          if (cr < threshold) {
            chaConFail.push({
              file: relFile, line: i + 1,
              bg: `bg-${bgKey} @${i + 1} (${bgHex})`,
              fg: `text-${txtKey} @${j + 1} (con) (${txtHex})`,
              ratio: cr.toFixed(2),
              threshold,
            });
          }
        }
      }
    }
  }
}

// ─── §1c · Tier 1 forbidden — component KHÔNG được chạm thang màu ───────
// Component chỉ được dùng Tier 2 (vai trò có hợp đồng). Chạm Tier 1 =
// bypass hệ. globals.css là NƠI KHAI, được phép; tailwind.config.ts là
// NƠI ÁNH XẠ, được phép.
// FIX-R2 §2 + §3 H1: mở rộng để bao gồm --data-cat/seq/heat/div-* + --console-*.
// Component chart chỉ được dùng --chart-* (Tier 2), không chạm thẳng thang dữ liệu.
// H1 (2026-08-08): +heat (10-bậc heatmap), +--console-{bg,fg} (dark UI scale).
const TIER1_RE = /var\(\s*(--(?:n|accent|good|bad|warn|info)-[0-9]+[a-z0-9-]*|--data-(?:cat|seq|heat|div-neg|div-pos|div-neu)[0-9a-z-]*|--console-(?:bg|fg))\s*\)/g;
const tier1Violations = [];
const GLOBALS_REL = relative(ROOT, GLOBALS_CSS_PATH).replace(/\\/g, '/');
const TAILWIND_CFG_REL = relative(ROOT, CONFIG_PATH).replace(/\\/g, '/');

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (!/\.(tsx|css)$/.test(file)) continue;
  if (rel === GLOBALS_REL) continue;             // nơi khai báo
  if (rel === TAILWIND_CFG_REL) continue;        // nơi ánh xạ (thực tế .ts, không match glob)
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    let mm;
    TIER1_RE.lastIndex = 0;
    while ((mm = TIER1_RE.exec(lines[i])) !== null) {
      tier1Violations.push({ file: rel, line: i + 1, token: mm[1], snippet: lines[i].trim().slice(0, 100) });
    }
  }
}

// ─── §1d · Rule contrast trong CSS files (FIX-R2 §3) ────────────────────
// Parse postcss AST. Với mỗi rule: extract background/background-color + color +
// gradient stops. Resolve var()/color-mix()/hex/keyword. FAIL nếu bg+color same-block
// contrast <4.5. Lượt hai (ĐK-1b): ghép rule chỉ-color với rule chỉ-bg có selector
// là TIỀN TỐ dài nhất khớp — semantic parent-child qua naming convention.

const cssContrastFail = [];
let cssSameBlockChecked = 0;
let cssSkippedOnlyColor = 0;
let cssSkippedOnlyBg = 0;
let cssSkippedNoResolve = 0;
let cssSkippedColorMix = 0;
let cssPrefixChecked = 0;
let cssPrefixSkipped = 0;

// Resolve 1 giá trị CSS raw (không phải Tailwind key) → hex.
// Hỗ trợ: #hex, var(--X) (deref sẵn), keywords (white/black/transparent/currentColor).
function resolveCssColor(value) {
  const v = value.trim();
  if (v === 'transparent' || v === 'currentColor' || v === 'inherit' || v === 'unset') return null;
  if (v === 'white') return '#ffffff';
  if (v === 'black') return '#000000';
  const hexMatch = v.match(/#[0-9a-fA-F]{3,8}/);
  if (hexMatch) {
    let h = hexMatch[0].toLowerCase();
    if (h.length === 4) h = '#' + h.slice(1).split('').map(c => c+c).join('');
    return h.slice(0, 7);  // strip alpha nếu #RRGGBBAA
  }
  const varMatch = v.match(/var\(\s*(--[a-z0-9-]+)\s*\)/);
  if (varMatch) return deref(varMatch[1]);
  return null;
}

// color-mix(in srgb, ARG1 [P%], ARG2 [P%]) — lerp sRGB. ĐK-2 + E5 fix.
// Split arg tôn trọng parens lồng — regex `[^,]+` cũ nuốt nhầm khi ARG chứa
// `var(--x)` (parens trong). E5: cấu trúc parse balanced-parens.
function computeColorMix(value) {
  const startIdx = value.indexOf('color-mix(');
  if (startIdx === -1) return null;
  let d = 1, i = startIdx + 'color-mix('.length;
  while (i < value.length && d > 0) {
    if (value[i] === '(') d++;
    else if (value[i] === ')') d--;
    if (d === 0) break;
    i++;
  }
  if (d !== 0) return null;
  const inner = value.slice(startIdx + 'color-mix('.length, i);
  // Split inner theo top-level comma
  const args = [];
  let cur = '', dd = 0;
  for (const c of inner) {
    if (c === '(') dd++;
    else if (c === ')') dd--;
    if (c === ',' && dd === 0) { args.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  if (cur.trim()) args.push(cur.trim());
  if (args.length < 3) return null;   // cần "in srgb", arg1, arg2
  // args[0] phải là "in srgb" hoặc similar color space — chỉ hỗ trợ srgb.
  if (!/^in\s+srgb/i.test(args[0])) return null;
  const parseArg = (raw) => {
    // Format: "COLOR [P%]" hoặc "[P%] COLOR" hoặc chỉ "COLOR" (auto 50%).
    // COLOR: hex / var() / keyword.
    const percMatch = raw.match(/(\d+(?:\.\d+)?)\s*%/);
    const perc = percMatch ? Number(percMatch[1]) / 100 : null;
    const color = raw.replace(/\d+(?:\.\d+)?\s*%/g, '').trim();
    if (color === 'transparent') return { transparent: true, perc };
    const hex = resolveCssColor(color);
    return hex ? { hex, perc } : null;
  };
  const p1 = parseArg(args[1]), p2 = parseArg(args[2]);
  if (!p1 || !p2) return null;
  if (p1.transparent || p2.transparent) return null;   // alpha depends parent, skip
  let w1;
  if (p1.perc !== null && p2.perc !== null) {
    const total = p1.perc + p2.perc;
    w1 = p1.perc / total;
  } else if (p1.perc !== null) w1 = p1.perc;
  else if (p2.perc !== null) w1 = 1 - p2.perc;
  else w1 = 0.5;
  const w2 = 1 - w1;
  const [r1,g1,b1] = [1,3,5].map(i => parseInt(p1.hex.slice(i, i+2), 16));
  const [r2,g2,b2] = [1,3,5].map(i => parseInt(p2.hex.slice(i, i+2), 16));
  const toHex = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return '#' + toHex(r1*w1 + r2*w2) + toHex(g1*w1 + g2*w2) + toHex(b1*w1 + b2*w2);
}

// Extract stops từ gradient(). Return điểm dừng có luminance CAO NHẤT.
function gradientMaxLum(value) {
  const gradMatch = value.match(/(linear|radial|conic)-gradient\((.+)\)$/i);
  if (!gradMatch) return null;
  const inner = gradMatch[2];
  // Split CSV respect nested parens (var(--x), rgb(...), color-mix(...))
  const stops = [];
  let depth = 0, cur = '';
  for (const c of inner) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (c === ',' && depth === 0) { stops.push(cur); cur = ''; }
    else cur += c;
  }
  if (cur) stops.push(cur);
  let maxL = null;
  for (const stop of stops) {
    const s = stop.trim();
    // Skip direction (e.g. "135deg", "to right")
    if (/^\d/.test(s) && /(deg|rad|turn|%|px)$/.test(s)) continue;
    if (/^to\s+/i.test(s)) continue;
    // Extract first color-like token in stop
    const colorMatch = s.match(/#[0-9a-fA-F]{3,8}|var\(\s*--[a-z0-9-]+\s*\)|color-mix\([^)]+\)|[a-zA-Z]+/);
    if (!colorMatch) continue;
    let hex = null;
    if (colorMatch[0].startsWith('color-mix')) hex = computeColorMix(colorMatch[0]);
    else hex = resolveCssColor(colorMatch[0]);
    if (!hex) continue;
    const lum = ((h) => { const [r,g,b] = [1,3,5].map(i => parseInt(h.slice(i,i+2),16)/255).map(s => s<=0.03928?s/12.92:Math.pow((s+0.055)/1.055,2.4)); return 0.2126*r+0.7152*g+0.0722*b; })(hex);
    if (maxL === null || lum > maxL.lum) maxL = { hex, lum };
  }
  return maxL ? maxL.hex : null;
}

// Walk mọi .css file — bao gồm globals.css (khối 3 target 3 file có .gag/.lp/.aw/.m11).
const cssPerFile = {};   // DEBUG per-file counters
const cssFiles = files.filter(f => f.endsWith('.css'));
for (const file of cssFiles) {
  const rules = [];
  const perFile = { sameBlock: 0, onlyColor: 0, onlyBg: 0, noResolve: 0, colorMix: 0, prefix: 0, prefixSkip: 0 };
  cssPerFile[relative(ROOT, file).replace(/\\/g, '/')] = perFile;
  const root = postcss.parse(fs.readFileSync(file, 'utf8'));
  const relFile = relative(ROOT, file).replace(/\\/g, '/');
  root.walkRules((rule) => {
    let bgHex = null, colorHex = null, isGradient = false, localCM = 0, localNR = 0;
    // D353: keep raw values so §1d contrast-check can re-deref alpha-terminal
    // sides against the partner's opaque hex (bg/color composite).
    let bgVal = null, colorVal = null;
    for (const decl of rule.nodes.filter(n => n.type === 'decl')) {
      const prop = decl.prop, val = decl.value;
      if (prop === 'background' || prop === 'background-color') {
        bgVal = val;
        if (/gradient\(/.test(val)) {
          const gm = gradientMaxLum(val);
          if (gm) { bgHex = gm; isGradient = true; }
          else localNR++;
        } else if (val.includes('color-mix')) {
          const cm = computeColorMix(val);
          if (cm) bgHex = cm; else localCM++;
        } else {
          const hex = resolveCssColor(val);
          if (hex) bgHex = hex;
          else if (val.trim() !== 'transparent' && val.trim() !== 'none' && val.trim() !== 'inherit') localNR++;
        }
      } else if (prop === 'color') {
        colorVal = val;
        if (val.includes('color-mix')) {
          const cm = computeColorMix(val);
          if (cm) colorHex = cm; else localCM++;
        } else {
          const hex = resolveCssColor(val);
          if (hex) colorHex = hex;
          else if (val.trim() !== 'inherit' && val.trim() !== 'currentColor') localNR++;
        }
      }
    }
    cssSkippedColorMix += localCM;
    cssSkippedNoResolve += localNR;
    perFile.colorMix += localCM;
    perFile.noResolve += localNR;
    if (bgHex !== null || colorHex !== null || bgVal !== null || colorVal !== null) {
      for (const sel of rule.selectors) {
        rules.push({ file: relFile, sel: sel.trim(), bgHex, colorHex, bgVal, colorVal, isGradient, line: rule.source.start.line });
      }
    }
  });

  // D353: Alpha rescue pass — for rules where one side is null and the other
  // opaque, re-deref the null side against the opaque partner's hex. This is
  // exactly the pairing the D352 mechanism 2 allowlist hand-seeded; the resolver
  // upgrade generalises it to any alpha-terminal token against any opaque partner.
  for (const r of rules) {
    if (r.bgHex !== null && r.colorHex === null && r.colorVal) {
      const rescued = resolveCssColorOverSurface(r.colorVal, r.bgHex);
      if (rescued) r.colorHex = rescued;
    } else if (r.colorHex !== null && r.bgHex === null && r.bgVal) {
      const rescued = resolveCssColorOverSurface(r.bgVal, r.colorHex);
      if (rescued) r.bgHex = rescued;
    }
  }

  // Pass 1: same-block
  for (const r of rules) {
    if (r.bgHex !== null && r.colorHex !== null) {
      cssSameBlockChecked++; perFile.sameBlock++;
      const cr = contrast(r.colorHex, r.bgHex);
      const allow = inAllowlist(r.file, r.line);
      const threshold = allow ? allow.threshold : 4.5;
      if (cr < threshold) {
        cssContrastFail.push({
          file: r.file, line: r.line, sel: r.sel,
          bg: r.isGradient ? `${r.bgHex} (gradient max-lum stop)` : r.bgHex,
          color: r.colorHex, ratio: cr.toFixed(2), threshold, rule: '§1d same-block',
        });
      }
    } else if (r.bgHex === null && r.colorHex !== null) {
      cssSkippedOnlyColor++; perFile.onlyColor++;
    } else if (r.bgHex !== null && r.colorHex === null) {
      cssSkippedOnlyBg++; perFile.onlyBg++;
    }
  }

  // Pass 2 (ĐK-1b): prefix pairing.
  // Rule chỉ-color: tìm rule chỉ-bg có selector TIỀN TỐ dài nhất, next char ∈ {-, ., :, ' '}.
  // D353: include alpha-terminal color rules (colorHex null despite colorVal set)
  // so they pair with the prefix parent bg — the alpha composites against the
  // parent's opaque hex.
  const onlyBg = rules.filter(r => r.bgHex !== null && r.colorHex === null);
  const onlyColor = rules.filter(r => r.bgHex === null && (r.colorHex !== null || r.colorVal !== null));
  for (const cr of onlyColor) {
    const candidates = onlyBg.filter(br => {
      if (br.sel === cr.sel) return false;
      if (!cr.sel.startsWith(br.sel)) return false;
      const nextChar = cr.sel[br.sel.length];
      return nextChar === '-' || nextChar === '.' || nextChar === ':' || nextChar === ' ' || nextChar === '>';
    });
    if (candidates.length === 0) { cssPrefixSkipped++; perFile.prefixSkip++; continue; }
    candidates.sort((a, b) => b.sel.length - a.sel.length);
    const parent = candidates[0];
    // D353: rescue alpha-terminal color against parent bg. If cr.colorHex is
    // null (alpha) and rescue fails, skip — no defined composite surface.
    let effColor = cr.colorHex;
    if (effColor === null && cr.colorVal) {
      effColor = resolveCssColorOverSurface(cr.colorVal, parent.bgHex);
    }
    if (effColor === null) { cssPrefixSkipped++; perFile.prefixSkip++; continue; }
    cssPrefixChecked++; perFile.prefix++;
    const ratio = contrast(effColor, parent.bgHex);
    const allow = inAllowlist(cr.file, cr.line);
    const threshold = allow ? allow.threshold : 4.5;
    if (ratio < threshold) {
      cssContrastFail.push({
        file: cr.file, line: cr.line,
        sel: `${cr.sel} (color) đè ${parent.sel} (bg @${parent.line})`,
        bg: parent.bgHex, color: effColor,
        ratio: ratio.toFixed(2), threshold, rule: '§1d prefix-pair',
      });
    }
  }
}

// ─── §1e · Rule contrast trong INLINE JSX style object (FIX-R2 §4) ──────
// Scan .tsx: `style={{ ... }}` inline objects. Extract literal string values
// cho background/background-color/color/fill/borderColor. Resolve hex/var(Tier2).
// Same-object bg+color pair → contrast check ≥4.5.
// Non-literal (conditional, spread, template với ${var}) ⇒ skipped-non-literal.
// Chỉ 1 side (only bg hoặc only color) ⇒ skipped-only-*.

const inlineStyleFail = [];
let inlineChecked = 0;
let inlineSkippedOnlyColor = 0;
let inlineSkippedOnlyBg = 0;
let inlineSkippedNoResolve = 0;
let inlineSkippedNonLiteral = 0;

// Extract style={{...}} objects with balanced-braces (respect {} nested).
function extractStyleObjects(src) {
  const out = [];
  const re = /style\s*=\s*\{\{/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const start = m.index + m[0].length;
    let depth = 2;   // just entered {{ so we're at depth 2 relative to style=
    let i = start;
    while (i < src.length && depth > 0) {
      const c = src[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      if (depth === 0) break;
      i++;
    }
    if (depth === 0) {
      // src[start..i-1] is inner between {{ and }}
      // Determine line number of match
      const before = src.slice(0, m.index);
      const line = before.split('\n').length;
      out.push({ inner: src.slice(start, i - 1), line });
    }
  }
  return out;
}

// Parse key: value pairs in style object. Chỉ chấp nhận LITERAL string value.
// Return { bgHex, colorHex, hasNonLiteral, hasUnresolved }.
function parseStyleObj(inner) {
  const result = { bgHex: null, colorHex: null, hasNonLiteral: false, hasUnresolved: false };
  // Match: KEY: 'literal' or KEY: "literal"
  // Keys: background, backgroundColor, color, fill, borderColor
  // Value: 'string' or "string" — allow only quoted literal.
  const KEY_VAL_RE = /(background(?:Color)?|color|fill|borderColor)\s*:\s*(?:'([^']*)'|"([^"]*)")/g;
  let m;
  while ((m = KEY_VAL_RE.exec(inner)) !== null) {
    const key = m[1];
    const val = (m[2] ?? m[3]).trim();
    let hex = null;
    if (val === 'transparent' || val === 'inherit' || val === 'currentColor' || val === 'none' || val === 'unset') continue;
    if (/^var\(\s*--[a-z0-9-]+\s*\)/.test(val)) {
      const nm = val.match(/var\(\s*(--[a-z0-9-]+)\s*\)/);
      if (nm) hex = deref(nm[1]);
      if (!hex) result.hasUnresolved = true;
    } else if (/^#[0-9a-fA-F]{3,8}$/.test(val)) {
      let h = val.toLowerCase();
      if (h.length === 4) h = '#' + h.slice(1).split('').map(c => c+c).join('');
      hex = h.slice(0, 7);
    } else if (val === 'white') hex = '#ffffff';
    else if (val === 'black') hex = '#000000';
    else {
      // rgba(), keyword unknown, linear-gradient(), etc — non-literal for our purposes
      result.hasUnresolved = true;
      continue;
    }
    if (!hex) continue;
    if (key === 'background' || key === 'backgroundColor') result.bgHex = hex;
    else if (key === 'color' || key === 'fill') result.colorHex = hex;
    // borderColor not counted as fg (border is decorative)
  }
  // Detect non-literal (conditional ? :, spread ..., template ${})
  if (/\?\s*['"]/.test(inner) || /\.\.\./.test(inner) || /\$\{/.test(inner)) {
    result.hasNonLiteral = true;
  }
  return result;
}

for (const file of files.filter(f => f.endsWith('.tsx'))) {
  const src = fs.readFileSync(file, 'utf8');
  const relFile = relative(ROOT, file).replace(/\\/g, '/');
  const objects = extractStyleObjects(src);
  for (const { inner, line } of objects) {
    const p = parseStyleObj(inner);
    if (p.bgHex && p.colorHex) {
      inlineChecked++;
      const cr = contrast(p.colorHex, p.bgHex);
      const allow = inAllowlist(relFile, line);
      const threshold = allow ? allow.threshold : 4.5;
      if (cr < threshold) {
        inlineStyleFail.push({
          file: relFile, line,
          bg: p.bgHex, color: p.colorHex,
          ratio: cr.toFixed(2), threshold, rule: '§1e inline-style',
        });
      }
    } else if (p.bgHex && !p.colorHex) {
      inlineSkippedOnlyBg++;
    } else if (!p.bgHex && p.colorHex) {
      inlineSkippedOnlyColor++;
    } else if (p.hasNonLiteral) {
      inlineSkippedNonLiteral++;
    } else if (p.hasUnresolved) {
      inlineSkippedNoResolve++;
    }
  }
}

// ─── §1f · Class Tailwind color-prefix dùng nhưng CHƯA compile ⇒ FAIL ────
// (FIX-R2 §5 · 2026-08-08). Bug đẻ ra rule: `bg-nav-active-bg` không có key
// `nav-active-bg` trong theme.colors ⇒ JIT không sinh utility ⇒ chip không có
// nền ⇒ bug im lặng vì §1a/§1a-2 filter theo colorKeys.has(key) → key không
// tồn tại thì skip, không FAIL. §1f không filter, check trực tiếp: class body
// (bỏ variant) có compile ra CSS không.
//
// SCOPE:
//  - CHỈ `.tsx` (attribute className). `.ts` (email/reports) chứa CSS property
//    names dạng chuỗi trong template literal, không phải class → false-positive.
//  - Prefix color-relevant (đã liệt trong PREFIXES).
//  - Class arbitrary (`bg-[#123]`, `text-[10px]`) hoặc template `${var}` bị
//    regex bỏ qua tự nhiên.
//  - Variant prefix (`hover:`, `focus-visible:`, `sm:`, ...): strip khỏi cả
//    class-typed và selector-generated, so class body. Vì Tailwind gen
//    `.focus-visible\:X:focus-visible` — pseudo suffix + variant prefix — cần
//    normalize hai chiều.
//
// Nghiệm thu:
//  - Thêm `bg-khong-ton-tai` vào 1 file .tsx ⇒ FAIL (key không có → utility
//    không compile → class body không có trong generatedClassBodies).
//  - `bg-surface-raised` (utility Tier 2 đã có key surface-raised) ⇒ PASS.

// Chuỗi pseudo-classes bám đuôi selector; danh sách bao phủ CSS3 + Tailwind gen.
const PSEUDO_TAIL_RE = /(?::hover|:focus|:focus-visible|:focus-within|:active|:disabled|:checked|:placeholder-shown|:target|:first-child|:last-child|:only-child|:first-of-type|:last-of-type|:only-of-type|:nth-child\([^)]*\)|:nth-of-type\([^)]*\)|:nth-last-child\([^)]*\)|:nth-last-of-type\([^)]*\)|:not\([^)]*\)|:is\([^)]*\)|:where\([^)]*\)|:has\([^)]*\)|:empty|:before|:after|:required|:optional|:read-only|:read-write|:enabled|:default|:in-range|:out-of-range|:valid|:invalid|:link|:visited|:any-link)+$/;
const VARIANT_LEAD_RE = /^(?:[a-z][a-z0-9-]*:)+/;

function stripToClassBody(rawSelector) {
  if (!rawSelector.startsWith('.')) return null;
  let s = rawSelector.slice(1);
  s = s.replace(PSEUDO_TAIL_RE, '');   // strip trailing pseudo
  s = s.replace(VARIANT_LEAD_RE, '');  // strip leading variants
  return s;
}
const generatedClassBodies = new Set();
for (const sel of selectorSetUnescaped) {
  // Handle compound selectors (space-separated for dark: prefix `.dark .dark:X`).
  for (const part of sel.split(/\s+/)) {
    const body = stripToClassBody(part);
    if (body) generatedClassBodies.add(body);
  }
}

const missingClassSelectors = [];
const CLASS_F_RE = /(?:^|[\s'"`{(])((?:[a-z][a-z0-9-]*:)*(bg|text|border|ring|divide|from|to|via|fill|stroke|outline|shadow|accent|caret|decoration|placeholder)-[a-z][a-z0-9-]*(?:\/(?:\d+|\[[^\]]+\]))?)(?![\w[])/g;
// CSS property names that COLLIDE with Tailwind color-prefix regex but are NOT className candidates
// (appear inside inline-style CSS-value strings like `transition: 'border-color 0.18s ease'`).
// Author's heuristic (line 1077): "Không dùng AST vì tốn; heuristic đủ với convention repo" —
// this blacklist extends the heuristic. Adding a new colliding CSS property name here is legal;
// removing one requires verifying no false-negative (a real Tailwind utility with same body).
const CSS_PROP_NAMES_COLLIDING_TW_CLASSES = new Set([
  // border-* CSS shorthand + longhand properties (border prefix collision)
  'border-color', 'border-style', 'border-width', 'border-radius',
  'border-block', 'border-inline', 'border-image', 'border-collapse',
  'border-spacing', 'border-source', 'border-slice',
  // text-* CSS properties (text prefix collision)
  'text-align', 'text-decoration', 'text-transform', 'text-indent',
  'text-overflow', 'text-shadow', 'text-rendering', 'text-orientation',
  'text-emphasis', 'text-justify', 'text-underline-offset', 'text-anchor',
  // outline-* CSS properties (outline prefix collision)
  'outline-color', 'outline-style', 'outline-width', 'outline-offset',
]);
for (const file of files) {
  if (!file.endsWith('.tsx')) continue;   // scope: JSX className only
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Bỏ qua line-comment / block-comment nội dung — nơi hay có SVG attribute
    // name (`stroke-width`, `stroke-dasharray`) match regex nhưng KHÔNG phải
    // class name. Không dùng AST vì tốn; heuristic đủ với convention repo.
    if (inBlockComment) {
      if (line.includes('*/')) inBlockComment = false;
      continue;
    }
    const trimmed = line.trim();
    if (trimmed.startsWith('//')) continue;
    if (trimmed.startsWith('*')) continue;
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }
    let mm;
    CLASS_F_RE.lastIndex = 0;
    while ((mm = CLASS_F_RE.exec(line)) !== null) {
      const fullClass = mm[1];   // ví dụ: focus-visible:ring-dash-accent
      const bodyOnly = fullClass.replace(VARIANT_LEAD_RE, '');
      // Skip CSS property names that collide with Tailwind color-prefix regex when
      // they appear inside inline-style CSS-value strings (e.g. transition: 'border-color 0.18s').
      if (CSS_PROP_NAMES_COLLIDING_TW_CLASSES.has(bodyOnly)) continue;
      if (!generatedClassBodies.has(bodyOnly)) {
        missingClassSelectors.push({
          file: relative(ROOT, file).replace(/\\/g, '/'),
          line: i + 1,
          cls: fullClass,
        });
      }
    }
  }
}

// ─── §1g · V5b HARD invariant — arbitrary hex Tailwind bracket + literal hex ban ────
// (K5b close deliverable · K5a §DEFERRED handoff · MASTER Ⓜmaster K5a Ⓜ3 spec).
// Bans (in .tsx/.ts source):
//   - `bg-[#hex]` / `text-[#hex]` / `border-[#hex]` / any color-prefix arbitrary hex bracket
//   - `bg-[rgb(...)] / text-[rgba(...)] / border-[hsl(...)] / -[oklch(...)]` arbitrary color fn
//   - literal `#[0-9a-fA-F]{3,8}` in `.tsx/.ts` source
// Allowlist:
//   - `src/app/globals.css` (Tier 1 palette source · legal home for hex definitions)
//   - `src/lib/email.ts` (D123 hf-email-brand palette-mirror · required for email rendering off-app)
// Nghiệm thu:
//   - Thêm `bg-[#123456]` vào 1 file .tsx ⇒ FAIL
//   - Thêm `color: '#dc2626'` vào 1 file .tsx ⇒ FAIL
//   - Sửa `#dc2626` trong globals.css palette definition ⇒ PASS (allowlisted)
const V5B_ARBITRARY_HEX_BRACKET_RE = /\b(?:bg|text|border|ring|divide|from|to|via|fill|stroke|outline|shadow|accent|caret|decoration|placeholder)-\[#[0-9a-fA-F]+\]/;
const V5B_ARBITRARY_COLOR_FN_RE   = /\b(?:bg|text|border|ring|fill|stroke)-\[(?:rgb|rgba|hsl|hsla|oklch|oklab)\(/;
const V5B_LITERAL_HEX_RE          = /#[0-9a-fA-F]{3,8}\b/;
const V5B_ALLOWLIST_PATHS = new Set([
  'src/app/globals.css',
  'src/lib/email.ts',
]);
const v5bViolations = [];
for (const file of files) {
  if (!/\.(?:tsx?)$/.test(file)) continue;
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (V5B_ALLOWLIST_PATHS.has(rel)) continue;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (inBlockComment) {
      if (line.includes('*/')) inBlockComment = false;
      continue;
    }
    const trimmed = line.trim();
    if (trimmed.startsWith('//')) continue;
    if (trimmed.startsWith('*')) continue;
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }
    if (V5B_ARBITRARY_HEX_BRACKET_RE.test(line)) {
      v5bViolations.push({ file: rel, line: i + 1, kind: 'arbitrary-hex-bracket', snippet: line.trim().slice(0, 120) });
    }
    if (V5B_ARBITRARY_COLOR_FN_RE.test(line)) {
      v5bViolations.push({ file: rel, line: i + 1, kind: 'arbitrary-color-fn', snippet: line.trim().slice(0, 120) });
    }
    if (V5B_LITERAL_HEX_RE.test(line)) {
      v5bViolations.push({ file: rel, line: i + 1, kind: 'literal-hex', snippet: line.trim().slice(0, 120) });
    }
  }
}

// ─── Report ─────────────────────────────────────────────────────────────
const TAG = '[theme-guard v4]';
console.log(`${TAG} content: ${normalizedContent.length} entries · ${normalizedContent[0]}${normalizedContent.length > 1 ? ' +' + (normalizedContent.length - 1) : ''}`);
console.log(`${TAG} theme.colors resolved: ${colorKeys.size} keys`);
console.log(`${TAG} compiled CSS selectors: ${selectorSet.size}`);

// Snapshot state
if (snapshotState === 'missing') {
  console.error(`\n${TAG} FAIL · snapshot thiếu tại tests/__snapshots__/tailwind-selectors.txt`);
  console.error(`              Tạo lần đầu (có chủ đích): UPDATE_THEME_SNAPSHOT=1 npm test`);
  process.exit(1);
} else if (snapshotState === 'created') {
  console.log(`${TAG} snapshot CREATED: ${currentSelectors.length} selectors · mtime ${snapshotMtime}`);
} else if (snapshotState === 'updated') {
  console.log(`${TAG} snapshot UPDATED (UPDATE_THEME_SNAPSHOT=1): ${currentSelectors.length} selectors · mtime ${snapshotMtime}`);
} else {
  console.log(`${TAG} snapshot: ${currentSelectors.length} selectors · mtime ${snapshotMtime}`);
}

// §1b: in allowlist mỗi lần chạy — cửa thoát phải hiện hình
if (allowlist.length > 0) {
  console.log(`\n${TAG} allowlist (${allowlist.length} entries, contrast rule opt-out):`);
  for (const e of allowlist) {
    console.log(`  ${e.file}:${e.line} · threshold ${e.threshold} · snippet ${JSON.stringify(e.snippet ?? '')} · ${e.reason.slice(0, 90)}${(e.reason || '').length > 90 ? '…' : ''}`);
  }
}

// §1a rule mô tả — nói thẳng giới hạn để không tuyên bố bao phủ toàn diện
console.log(`\n${TAG} rule contrast (§1a-1 same-line): kiểm cặp bg-<k>/text-<k> CÙNG MỘT DÒNG.`);
console.log(`${TAG}   checked ${contrastChecked} cặp · skipped-no-text ${skippedNoText} · skipped-no-bg ${skippedNoBg} · skipped-no-resolve ${skippedNoResolve}`);
console.log(`${TAG} rule contrast (§1a-2 cha-con JSX 5 dòng): cha bg-token + con text-token, có var-fallback trace.`);
console.log(`${TAG}   checked ${chaConChecked} cặp · skipped-var-unresolvable ${chaConSkippedVar} (ca không chắc — KHÔNG FAIL)`);
if (process.env.DUMP_CHA_CON === '1') {
  console.log(`\n${TAG} DUMP cha-con pairs (${chaConDump.length}):`);
  for (const s of chaConDump) console.log(`  ${s}`);
}
console.log(`${TAG} rule §1c: cấm component chạm Tier 1 var(--n|accent|good|bad|warn|info)-N | --data-cat|seq|heat|div-* | --console-bg|fg)`);
console.log(`${TAG} rule contrast (§1d CSS): kiểm cặp bg+color CÙNG MỘT BLOCK trong .css. Lượt hai theo TIỀN TỐ selector.`);
console.log(`${TAG}   same-block:  checked ${cssSameBlockChecked} · skipped-only-color ${cssSkippedOnlyColor} · skipped-only-bg ${cssSkippedOnlyBg}`);
console.log(`${TAG}   prefix-pair: checked ${cssPrefixChecked} · skipped-no-prefix ${cssPrefixSkipped}`);
console.log(`${TAG}   skipped-no-resolve ${cssSkippedNoResolve} · skipped-color-mix ${cssSkippedColorMix} (compute-fail)`);
console.log(`${TAG} rule contrast (§1e inline JSX style): kiểm cặp bg+color trong CÙNG MỘT style={{...}} object literal.`);
console.log(`${TAG}   checked ${inlineChecked} · skipped-only-color ${inlineSkippedOnlyColor} · skipped-only-bg ${inlineSkippedOnlyBg} · skipped-no-resolve ${inlineSkippedNoResolve} · skipped-non-literal ${inlineSkippedNonLiteral}`);
console.log(`${TAG} rule §1f: class Tailwind color-prefix (bg/text/border/ring/from/to/via/fill/stroke/outline/shadow/accent/caret/decoration/placeholder) dùng nhưng KHÔNG có selector compile ⇒ FAIL (bug im lặng: khoá sai tên → JIT không sinh utility).`);
console.log(`${TAG} rule §1g (V5b HARD · K5b close): cấm arbitrary-hex Tailwind bracket (bg-[#x] · text-[#x] · border-[#x]) + arbitrary color-fn (bg-[rgb(...)] · text-[hsl(...)] · text-[oklch(...)]) + literal #hex trong .tsx/.ts. Allow: src/app/globals.css + src/lib/email.ts (D123).`);
for (const [f, p] of Object.entries(cssPerFile)) {
  console.log(`${TAG}   ${f.padEnd(50)} same=${p.sameBlock} onlyC=${p.onlyColor} onlyB=${p.onlyBg} prefix=${p.prefix} pfSkip=${p.prefixSkip} nRes=${p.noResolve} cMix=${p.colorMix}`);
}

let ok = true;

// §1b FAIL — allowlist entry mất neo thật (snippet biến mất khỏi file)
if (allowlistFailures.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${allowlistFailures.length} allowlist entry MẤT NEO (snippet không còn trong file):`);
  for (const msg of allowlistFailures) console.error(`  ${msg}`);
  console.error(`\n${TAG} Sửa: xác định lại 'snippet' (chuỗi con thực sự có trong file) hoặc gỡ entry nếu không còn cần.`);
}

// §1b WARN — drift: snippet còn ở file nhưng KHÔNG ở entry.line (line-only gợi ý, snippet là chân lý)
if (allowlistDrifts.length > 0) {
  console.warn(`\n${TAG} WARN · ${allowlistDrifts.length} allowlist entry drift (line lệch, snippet còn):`);
  for (const msg of allowlistDrifts) console.warn(`  ${msg}`);
}

if (missing.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${missing.length} class alpha KHÔNG sinh CSS hoặc MẤT hiệu ứng alpha:`);
  for (const h of missing) console.error(`  ${h.file}:${h.line}  ${h.cls}  → ${h.reason}`);
  console.error(`
${TAG} CẤM: class alpha /N mà Tailwind KHÔNG sinh CSS hoặc body y hệt bản không alpha.
${TAG} KHÔNG CẤM: /N trên palette mặc định (bg-black/50, bg-red-500/20, text-white/70).
${TAG} KHÔNG CẤM: /N trên token đã bọc m11() — cách dùng đúng.
${TAG} CÁCH SỬA: bọc khoá đó bằng m11('--x'), hoặc kiểm tra thân m11() còn nhánh color-mix.
`);
}

if (legacy.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${legacy.length} utility legacy -opacity-N:`);
  for (const h of legacy) console.error(`  ${h.file}:${h.line}  ${h.cls}`);
}

if (snapshotDiff && snapshotDiff.lost.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${snapshotDiff.lost.length} selector MẤT so với snapshot (hồi quy):`);
  for (const s of snapshotDiff.lost.slice(0, 20)) console.error(`  MẤT ${s}`);
  if (snapshotDiff.lost.length > 20) console.error(`  ... và ${snapshotDiff.lost.length - 20} nữa`);
  console.error(`
${TAG} Nếu selector này bị bỏ có chủ đích, chạy UPDATE_THEME_SNAPSHOT=1 npm test
              và nêu lý do trong commit message.
`);
}

if (snapshotDiff && snapshotDiff.added.length > 0) {
  console.warn(`\n${TAG} WARN · ${snapshotDiff.added.length} selector THÊM so với snapshot:`);
  for (const s of snapshotDiff.added.slice(0, 10)) console.warn(`  THÊM ${s}`);
  if (snapshotDiff.added.length > 10) console.warn(`  ... và ${snapshotDiff.added.length - 10} nữa`);
  console.warn(`              Nếu có chủ đích: UPDATE_THEME_SNAPSHOT=1 npm test và ghi lý do commit.`);
}

if (contrastFail.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${contrastFail.length} cặp text/bg (§1a-1 same-line) dưới ngưỡng contrast:`);
  for (const h of contrastFail) {
    console.error(`  ${h.file}:${h.line}  ${h.fg} / ${h.bg} = ${h.ratio}:1 (cần ≥ ${h.threshold})`);
  }
  console.error(`
${TAG} CẤM: chữ trên nền với contrast < ngưỡng (WCAG 2.1 SC 1.4.3: 4.5 · SC 1.4.11: 3.0 non-text).
              Gradient tính theo điểm dừng SÁNG NHẤT.
${TAG} Cách sửa: đổi token nền/chữ về bậc solid (700+). Nếu là non-text (dot aria-hidden, ring)
              hoặc logotype exempt WCAG 1.4.3 → thêm vào tests/theme-allowlist.json với 'snippet' + 'reason'.
`);
}

if (chaConFail.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${chaConFail.length} cặp text/bg (§1a-2 cha-con JSX) dưới ngưỡng contrast:`);
  for (const h of chaConFail) {
    console.error(`  ${h.file}:${h.line}  ${h.fg} / ${h.bg} = ${h.ratio}:1 (cần ≥ ${h.threshold})`);
  }
  console.error(`
${TAG} CẤM: cha (bg-token, KHÔNG self-closing, KHÔNG đã đóng) + con thật (indent SÂU
              hơn, trong 5 dòng kế tiếp, có text-token) với contrast < ngưỡng. Text con
              đè bg cha (JSX nesting).
${TAG} Cách sửa: nâng bậc cha/con về solid (700+).
${TAG} Ca FALSE POSITIVE (rule bắt sai vì lý do JSX structure — cha self-closing bị coi
              có con, anh em bị coi là con, hoặc cousin sau closing-tag bị coi là con)
              ⇒ BÁO CÁO để THU HẸP RULE, KHÔNG cho vào allowlist.
              Guard không được dạy cách vượt qua chính nó khi nó sai.
`);
}

if (tier1Violations.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${tier1Violations.length} lượt component chạm Tier 1 (§1c):`);
  for (const h of tier1Violations) console.error(`  ${h.file}:${h.line}  var(${h.token})  → ${h.snippet}`);
  console.error(`
${TAG} Tier 1 là thang màu, không phải vai trò. Khai một vai trò ở Tier 2 (globals.css :root)
              rồi dùng vai trò đó. Nơi khai (globals.css) và nơi ánh xạ (tailwind.config.ts) được phép.
`);
}

if (cssContrastFail.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${cssContrastFail.length} cặp bg+color trong CSS (§1d) dưới ngưỡng contrast:`);
  for (const h of cssContrastFail) {
    console.error(`  ${h.file}:${h.line}  [${h.rule}]  ${h.sel}`);
    console.error(`    bg ${h.bg} / color ${h.color} = ${h.ratio}:1 (cần ≥ ${h.threshold})`);
  }
  console.error(`
${TAG} CẤM: rule CSS có cặp bg+color same-block, hoặc cha (bg) + con-theo-tiền-tố (color)
              với contrast < 4.5. Gradient tính theo điểm dừng SÁNG NHẤT.
${TAG} Ca FALSE POSITIVE (prefix-pair semantic sai, cha con thật không dùng cùng nhau)
              ⇒ BÁO CÁO để thu hẹp rule, KHÔNG cho vào allowlist.
`);
}

if (inlineStyleFail.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${inlineStyleFail.length} cặp bg+color trong INLINE JSX style (§1e) dưới ngưỡng contrast:`);
  for (const h of inlineStyleFail) {
    console.error(`  ${h.file}:${h.line}  bg ${h.bg} / color ${h.color} = ${h.ratio}:1 (cần ≥ ${h.threshold})`);
  }
  console.error(`
${TAG} CẤM: style={{ background: 'X', color: 'Y' }} với contrast < 4.5. Ca FALSE POSITIVE
              (bg và color không thực sự đè nhau — ví dụ bg là swatch nhỏ) ⇒ BÁO CÁO để
              thu hẹp rule, KHÔNG cho vào allowlist.
`);
}

if (missingClassSelectors.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${missingClassSelectors.length} class Tailwind color-prefix (§1f) KHÔNG được JIT compile:`);
  for (const h of missingClassSelectors) console.error(`  ${h.file}:${h.line}  ${h.cls}  → selector .${h.cls} không có trong CSS output`);
  console.error(`
${TAG} CẤM: gõ class như \`bg-nav-active-bg\` khi theme.colors KHÔNG có khoá \`nav-active-bg\`
              (đúng khoá là \`nav-active\`). JIT không sinh utility → element không có nền
              → bug im lặng. §1a/§1a-2 filter theo colorKeys.has(key) nên miss ca này.
${TAG} Cách sửa: đổi tên class về khoá đúng đã khai trong tailwind.config.ts theme.colors,
              HOẶC khai vai trò mới ở Tier 2 (globals.css) + expose Tailwind key.
`);
}

// §1g FAIL — arbitrary-hex Tailwind bracket + literal hex outside allowlist
if (v5bViolations.length > 0) {
  ok = false;
  console.error(`\n${TAG} FAIL · ${v5bViolations.length} vi phạm §1g (V5b HARD · K5b close · arbitrary-hex/literal-hex outside palette source):`);
  for (const h of v5bViolations) {
    console.error(`  ${h.file}:${h.line}  [${h.kind}]  ${h.snippet}`);
  }
  console.error(`
${TAG} CẤM: (a) bg-[#hex] · text-[#hex] · border-[#hex] Tailwind arbitrary hex bracket
              (b) bg-[rgb(...)] · text-[hsl(...)] · text-[oklch(...)] arbitrary color-fn
              (c) literal #[0-9a-fA-F]{3,8} trong .tsx/.ts
${TAG} Allow: src/app/globals.css (palette source) · src/lib/email.ts (D123 palette-mirror).
${TAG} Cách sửa: đổi sang Tailwind class có key theme (bg-status-good-bg, text-primary, ...)
              hoặc inline CSS var (var(--data-neg), var(--text-secondary), ...).
              Nếu thực sự cần hex mới (rare · new palette anchor) → khai vào globals.css :root Tier 1
              rồi expose Tier 2 alias, KHÔNG dán trực tiếp vào component.
`);
}

// §1b unused-entry WARN — hit=0 ⇒ entry không chặn FAIL nào, nên gỡ
const unusedEntries = allowlist.filter((e) => e.hits === 0);
if (unusedEntries.length > 0) {
  console.warn(`\n${TAG} WARN · ${unusedEntries.length} allowlist entry KHÔNG có tác dụng (hits=0):`);
  for (const e of unusedEntries) {
    console.warn(`  ${e.file}:${e.line} · snippet ${JSON.stringify(e.snippet)} — entry không chặn FAIL nào, cân nhắc gỡ.`);
  }
}

if (ok) {
  console.log(`\n${TAG} PASS · 0 utility mất · 0 legacy · 0 selector regression · 0 contrast fail · 0 tier1 violation · 0 allowlist mục nát · 0 css contrast fail · 0 inline-style fail · 0 missing-class-selector · 0 §1g arbitrary-hex/literal-hex violation`);
  process.exit(0);
}
process.exit(1);
