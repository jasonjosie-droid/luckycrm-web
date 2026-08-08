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
//        var(--(n|accent|good|bad|warn|info)-N) ⇒ FAIL với thông điệp
//        "Tier 1 là thang màu, không phải vai trò. Khai vai trò ở Tier 2."
//        KHÔNG CẤM: globals.css (nơi khai báo), tailwind.config.ts (nơi ánh xạ).
//
// v3 body giữ nguyên (N1-N5); v4 thêm block đầu file + patches ở allowlist load,
// contrast pair check, và report.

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
const TIER1_RE = /var\(\s*(--(?:n|accent|good|bad|warn|info)-[0-9]+[a-z0-9-]*)\s*\)/g;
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
console.log(`${TAG} rule §1c: cấm component chạm Tier 1 var(--n|accent|good|bad|warn|info)-N)`);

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

// §1b unused-entry WARN — hit=0 ⇒ entry không chặn FAIL nào, nên gỡ
const unusedEntries = allowlist.filter((e) => e.hits === 0);
if (unusedEntries.length > 0) {
  console.warn(`\n${TAG} WARN · ${unusedEntries.length} allowlist entry KHÔNG có tác dụng (hits=0):`);
  for (const e of unusedEntries) {
    console.warn(`  ${e.file}:${e.line} · snippet ${JSON.stringify(e.snippet)} — entry không chặn FAIL nào, cân nhắc gỡ.`);
  }
}

if (ok) {
  console.log(`\n${TAG} PASS · 0 utility mất · 0 legacy · 0 selector regression · 0 contrast fail · 0 tier1 violation · 0 allowlist mục nát`);
  process.exit(0);
}
process.exit(1);
