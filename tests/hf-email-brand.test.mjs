// HF-EMAIL-BRAND · MỘT VỎ THƯ DÙNG CHUNG, ĐÚNG BẢNG MÀU LKCRM (2026-08-17 · D123).
//
// 7 nhóm assertion. Guard đọc SOURCE THẬT (readFileSync + regex), TUYỆT ĐỐI (§0 luật 8c).
// Mỗi nhóm phải ĐỎ ĐƯỢC ít nhất một đột biến (E13).
//
// (a) 🟥 MỘT VỎ:
//     DƯƠNG · emailShell tồn tại + export ở src/lib/email.ts.
//     ÂM · 0 file khác dưới src/ chứa `<!doctype` — email.ts là NGUỒN DUY NHẤT dựng vỏ thư.
// (b) 🟥 BẢNG MÀU KHAI MỘT CHỖ:
//     ÂM · 0 hex rời rạc trong reports.ts / notifications.ts.
//     ÂM · 0 hex trong email.ts nằm NGOÀI khối EMAIL_PALETTE.
// (c) 🟥 NEO VỚI globals.css (E13 · CẤM so 2 hằng viết tay):
//     Đọc globals.css → tập token TIER 1 (--n-*, --accent-*, --bad-*, --good-*, --warn-*, --info-*).
//     Đọc email.ts EMAIL_PALETTE → tập hex email.
//     MỌI hex email ∈ tập token globals.css. Vế "globals.css" luôn đo từ nguồn, không hằng viết tay.
// (d) ÂM · 0 `display:\s*(flex|grid)` trong CHUỖI HTML thư (Outlook Windows render bằng engine Word).
// (e) ÂM · 0 `<style`, 0 `class=` trong chuỗi HTML thư — chỉ style nội tuyến.
// (f) ÂM · 0 tài nguyên ngoài — `src="http`, `@font-face`, `url(http`.
// (g) DƯƠNG · buildOtpEmail/buildInviteEmail/buildAlertEmail vẫn trả bản `text`;
//     `escape(` được gọi trong email.ts (dữ liệu động qua escape).

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

// Bỏ dòng chú thích `//` và block `/* */` — hex trong comment không tính.
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function walkFiles(dir, filter = () => true) {
  const out = [];
  const stack = [R(dir)];
  while (stack.length) {
    const cur = stack.pop();
    if (!existsSync(cur)) continue;
    const st = statSync(cur);
    if (st.isDirectory()) {
      for (const name of readdirSync(cur)) stack.push(resolve(cur, name));
    } else if (st.isFile() && filter(cur)) {
      out.push(cur);
    }
  }
  return out;
}
const norm = (p) => p.replace(/\\/g, '/');

const EMAIL_FILE = 'src/lib/email.ts';
const REPORTS_FILE = 'src/lib/reports.ts';
const NOTIFICATIONS_FILE = 'src/lib/notifications.ts';
const GLOBALS_CSS = 'src/app/globals.css';
const CALLER_FILES = [REPORTS_FILE, NOTIFICATIONS_FILE];

console.log('\n▶ HF-EMAIL-BRAND · Một vỏ thư dùng chung + đúng bảng màu LKCRM · guard 7 nhóm');

// ── ĐỌC NGUỒN ──────────────────────────────────────────────────────────────
const emailSrc = READ(EMAIL_FILE);
const reportsSrc = READ(REPORTS_FILE);
const notifSrc = READ(NOTIFICATIONS_FILE);
const globalsCss = READ(GLOBALS_CSS);

const emailSrcNoComment = stripComments(emailSrc);
const reportsSrcNoComment = stripComments(reportsSrc);
const notifSrcNoComment = stripComments(notifSrc);

// Cắt khối EMAIL_PALETTE (từ `export const EMAIL_PALETTE = {` đến `} as const;`).
function extractEmailPaletteBlock(src) {
  const startMatch = src.match(/export\s+const\s+EMAIL_PALETTE\s*=\s*\{/);
  if (!startMatch) return { block: null, start: -1, end: -1 };
  const start = startMatch.index;
  const openIdx = src.indexOf('{', start);
  let depth = 0;
  let end = -1;
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  if (end < 0) return { block: null, start: -1, end: -1 };
  return { block: src.slice(start, end), start, end };
}

const paletteInfo = extractEmailPaletteBlock(emailSrcNoComment);
if (!paletteInfo.block) {
  badLog('(setup) không tìm thấy khối EMAIL_PALETTE trong email.ts');
} else {
  okLog(`(setup) EMAIL_PALETTE block dài ${paletteInfo.block.length} bytes`);
}

// ── (a) MỘT VỎ ─────────────────────────────────────────────────────────────
console.log('\n(a) 🟥 MỘT VỎ · emailShell là NGUỒN DUY NHẤT');

// (a1) DƯƠNG · emailShell tồn tại + export.
if (/export\s+function\s+emailShell\s*\(/.test(emailSrc)) {
  okLog('(a1) DƯƠNG · export function emailShell tồn tại trong email.ts');
} else {
  badLog('(a1) DƯƠNG · KHÔNG tìm thấy `export function emailShell(` trong email.ts');
}

// (a2) ÂM · 0 file khác dưới src/ có `<!doctype` (email.ts độc quyền dựng vỏ).
const doctypeHits = walkFiles('src', (p) => /\.(ts|tsx|mjs|js)$/.test(p))
  .map(norm)
  .filter((p) => !p.endsWith('/' + EMAIL_FILE))
  .filter((p) => {
    const src = stripComments(readFileSync(p, 'utf8'));
    return /<!doctype/i.test(src);
  });
if (doctypeHits.length === 0) {
  okLog(`(a2) ÂM · 0 file ngoài ${EMAIL_FILE} chứa <!doctype (email.ts độc quyền)`);
} else {
  badLog(`(a2) ÂM · vỏ thứ hai phát hiện ở: ${doctypeHits.slice(0, 5).join(', ')}`);
}

// (a3) DƯƠNG · reports.ts + notifications.ts đều import emailShell.
for (const f of CALLER_FILES) {
  const src = readFileSync(R(f), 'utf8');
  if (/import\s+\{[^}]*emailShell[^}]*\}\s+from\s+['"]\.\/email['"]/.test(src)) {
    okLog(`(a3) DƯƠNG · ${f} import { emailShell } from './email'`);
  } else {
    badLog(`(a3) DƯƠNG · ${f} KHÔNG import emailShell`);
  }
}

// ── (b) BẢNG MÀU KHAI MỘT CHỖ ──────────────────────────────────────────────
console.log('\n(b) 🟥 BẢNG MÀU KHAI MỘT CHỖ · 0 hex rời rạc');

const HEX_RE = /#[0-9a-fA-F]{3,8}\b/g;

// (b1) 0 hex trong reports.ts (đã strip comments).
{
  const hits = reportsSrcNoComment.match(HEX_RE) || [];
  if (hits.length === 0) {
    okLog('(b1) ÂM · reports.ts 0 hex rời rạc');
  } else {
    badLog(`(b1) ÂM · reports.ts có ${hits.length} hex rời rạc: ${hits.slice(0, 5).join(' ')}`);
  }
}

// (b2) 0 hex trong notifications.ts (đã strip comments).
{
  const hits = notifSrcNoComment.match(HEX_RE) || [];
  if (hits.length === 0) {
    okLog('(b2) ÂM · notifications.ts 0 hex rời rạc');
  } else {
    badLog(`(b2) ÂM · notifications.ts có ${hits.length} hex rời rạc: ${hits.slice(0, 5).join(' ')}`);
  }
}

// (b3) 0 hex trong email.ts NGOÀI khối EMAIL_PALETTE.
{
  const outside = emailSrcNoComment.slice(0, paletteInfo.start) + emailSrcNoComment.slice(paletteInfo.end);
  const hits = outside.match(HEX_RE) || [];
  if (hits.length === 0) {
    okLog('(b3) ÂM · email.ts 0 hex ngoài khối EMAIL_PALETTE');
  } else {
    badLog(`(b3) ÂM · email.ts có ${hits.length} hex ngoài EMAIL_PALETTE: ${hits.slice(0, 5).join(' ')}`);
  }
}

// ── (c) 🟥 NEO VỚI globals.css (E13) ──────────────────────────────────────
console.log('\n(c) 🟥 NEO globals.css · mọi hex email ∈ tập token globals.css');

// Trích tập token TIER 1 từ globals.css: --<name>:#hex (bỏ khoảng trắng).
const TOKEN_RE = /--[a-z0-9-]+\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g;
const globalsTokens = new Set();
for (const m of globalsCss.matchAll(TOKEN_RE)) {
  globalsTokens.add(m[1].toLowerCase());
}
if (globalsTokens.size === 0) {
  badLog('(c-setup) 0 token trích được từ globals.css — regex TOKEN_RE hỏng?');
} else {
  okLog(`(c-setup) globals.css: trích ${globalsTokens.size} token TIER 1 (vế NGUỒN, không hằng viết tay)`);
}

// Trích tập hex từ EMAIL_PALETTE.
const emailHexes = new Set();
if (paletteInfo.block) {
  for (const m of paletteInfo.block.matchAll(HEX_RE)) {
    emailHexes.add(m[0].toLowerCase());
  }
}
if (emailHexes.size === 0) {
  badLog('(c-setup) 0 hex trong EMAIL_PALETTE — regex hỏng hay khối rỗng?');
} else {
  okLog(`(c-setup) EMAIL_PALETTE: ${emailHexes.size} hex (vế BẢN CHÉP)`);
}

// (c1) MỌI hex EMAIL_PALETTE phải ∈ tập token globals.css.
const orphans = [...emailHexes].filter((h) => !globalsTokens.has(h));
if (orphans.length === 0) {
  okLog(`(c1) ${emailHexes.size}/${emailHexes.size} hex EMAIL_PALETTE ∈ token globals.css`);
} else {
  badLog(`(c1) 🟥 ${orphans.length} hex email KHÔNG có token tương ứng ở globals.css: ${orphans.join(' ')}`);
}

// ── (d) 0 flex/grid ────────────────────────────────────────────────────────
console.log('\n(d) ÂM · 0 display:flex/grid trong HTML thư (Outlook Windows)');

const FLEX_GRID_RE = /display\s*:\s*(?:flex|grid)\b/g;
for (const [name, src] of [['email.ts', emailSrcNoComment], ['reports.ts', reportsSrcNoComment], ['notifications.ts', notifSrcNoComment]]) {
  const hits = src.match(FLEX_GRID_RE) || [];
  if (hits.length === 0) {
    okLog(`(d) ${name}: 0 display:flex/grid`);
  } else {
    badLog(`(d) ${name}: ${hits.length} display:flex/grid — vỡ Outlook Windows`);
  }
}

// ── (e) 0 <style>, 0 class= ────────────────────────────────────────────────
console.log('\n(e) ÂM · 0 <style, 0 class= trong HTML thư (chỉ style nội tuyến)');

const STYLE_TAG_RE = /<style\b/gi;
const CLASS_ATTR_RE = /\bclass\s*=/g;
for (const [name, src] of [['email.ts', emailSrcNoComment], ['reports.ts', reportsSrcNoComment], ['notifications.ts', notifSrcNoComment]]) {
  const styleHits = src.match(STYLE_TAG_RE) || [];
  const classHits = src.match(CLASS_ATTR_RE) || [];
  if (styleHits.length === 0 && classHits.length === 0) {
    okLog(`(e) ${name}: 0 <style, 0 class=`);
  } else {
    badLog(`(e) ${name}: <style ${styleHits.length} · class= ${classHits.length}`);
  }
}

// ── (f) 0 tài nguyên ngoài ─────────────────────────────────────────────────
console.log('\n(f) ÂM · 0 tài nguyên ngoài (src="http, @font-face, url(http)');

const EXT_RE = /src\s*=\s*["']https?:|@font-face\b|url\(\s*['"]?https?:/gi;
for (const [name, src] of [['email.ts', emailSrcNoComment], ['reports.ts', reportsSrcNoComment], ['notifications.ts', notifSrcNoComment]]) {
  const hits = src.match(EXT_RE) || [];
  if (hits.length === 0) {
    okLog(`(f) ${name}: 0 tài nguyên ngoài`);
  } else {
    badLog(`(f) ${name}: ${hits.length} tài nguyên ngoài: ${hits.slice(0, 3).join(' ')}`);
  }
}

// ── (g) bản text + escape() ────────────────────────────────────────────────
console.log('\n(g) DƯƠNG · mỗi mẫu trả text · escape() được dùng');

// (g1) 3 hàm build*Email đều trả `text:` (đối tượng return có key text).
// Đọc source, tìm mỗi hàm rồi kiểm text được trả trong cùng hàm.
function funcBodyOf(src, name) {
  const re = new RegExp(`export\\s+function\\s+${name}\\s*\\(`);
  const m = src.match(re);
  if (!m) return null;
  const openParen = src.indexOf('(', m.index);
  let depth = 0;
  let i = openParen;
  for (; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')') { depth--; if (depth === 0) { i++; break; } }
  }
  const openBrace = src.indexOf('{', i);
  if (openBrace < 0) return null;
  depth = 0;
  for (let j = openBrace; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') { depth--; if (depth === 0) return src.slice(openBrace, j + 1); }
  }
  return null;
}

for (const fn of ['buildAlertEmail', 'buildInviteEmail', 'buildOtpEmail']) {
  const body = funcBodyOf(emailSrc, fn);
  if (!body) {
    badLog(`(g1) ${fn}: KHÔNG tìm thấy thân hàm`);
    continue;
  }
  if (/return\s*\{[\s\S]*?\btext\s*[,:]/.test(body) || /return\s*\{[\s\S]*?\btext\b/.test(body)) {
    okLog(`(g1) ${fn}: return có key text`);
  } else {
    badLog(`(g1) ${fn}: return KHÔNG có key text`);
  }
}

// (g2) escape( được gọi trong email.ts (dữ liệu động qua escape).
{
  // Đếm số call escape( (loại trừ định nghĩa `function escape(`).
  const calls = (emailSrcNoComment.match(/\bescape\s*\(/g) || []).length;
  const defs = (emailSrcNoComment.match(/function\s+escape\s*\(/g) || []).length;
  const uses = calls - defs;
  if (uses >= 3) {
    okLog(`(g2) escape() call trong email.ts: ${uses} (≥3 đường dữ liệu động)`);
  } else {
    badLog(`(g2) escape() call trong email.ts: ${uses} — quá ít, dữ liệu động có thể bỏ qua escape`);
  }
}

// ── SUMMARY ────────────────────────────────────────────────────────────────
console.log('\n──');
console.log(`HF-EMAIL-BRAND: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
