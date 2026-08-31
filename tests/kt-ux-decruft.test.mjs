#!/usr/bin/env node
// kt-ux-decruft (G-05 · UI_LAW §6 · Wave 6 · K-UX-DECRUFT)
//
// Bảo vệ luật X-11 (UI_LAW §2.3): không rò rác chữ kỹ thuật nội bộ ra DOM.
// Nạp danh sách hoạ tiết cấm dưới đây từ TÊN có ý nghĩa; sau khối này khối UX
// nào bổ sung họ mới thì APPEND vào FORBIDDEN_PATTERNS (không viết bản hai).
//
// FAMILIES canh · CHỈ áp cho bề mặt người dùng đọc được:
//   (a) mã D-record — (D<n>) · (D<n><suffix>)
//   (b) mã khối cook — (K<n>...) · §K<n>
//   (c) ghi chú thiết kế — "4 tầng dọc" · "nhập kiểu sổ" · "GATE §<n>"
//   (d) chữ ký cache / debug — Cached ... cacheKey · tpAGGREGATE
//   (e) ghi chú port — Port LuckyAds · Port từ LuckyAds · *Module
//   (f) hướng dẫn tự sửa query string — "query string" · "Toggle mode qua URL" · "?tp_mode="
//   (g) mã widget nội bộ — Hero (USD · Mode AGGREGATE · Mode DETAIL
//   (g') mã widget hiển thị dạng `<span>W<n></span>` — bổ sung ở K-WT-BADGE-DROP
//        (2026-08-31 · D329). Ca gốc collected: showBadgeWt dev-badge + legacy
//        /campaigns/overview route bị xoá ở HF-TOMBSTONE-SWEEP 6e980cd (Wave 4).
//   (h) trạng thái rỗng nói máy móc (X-07 con)
//       — "rollup cron" · "Crawler chưa phát hiện" · "mixed source"
//
// KHÔNG canh (routed elsewhere hoặc ngoài phạm vi khối):
//   * X-12 raw ISO ra UI — routed to K-UI-BUGFIX (data-render family).
//   * String colour / radius / shadow / layout — routed to K-UI-BUGFIX.
//   * D-record id trong COMMENT source — comment là nhà đúng của nó.
//   * D-record id trong console.* / logger.* — nhật ký vận hành, không phải UI.
//     Cơ chế: `blankOperatorLogs` blank thân call trước khi scan. Miễn trừ này
//     có mục trong `EXEMPTIONS` bên dưới với `verify()` chạy được (D329).
//
// Cưỡng chế cách đọc: chạy stripComments trước, rồi blank thêm console.*/logger.*
// call body. Còn lại là chữ chạm người dùng. Match 1 pattern nào ⇒ FAIL.
//
// Ⓜ chống-luật-mồ-côi (D310 vế ②): mỗi họ trong FORBIDDEN_PATTERNS phải được
// chứng minh RED→GREEN bằng cách chèn vi phạm thật vào một file rồi chạy guard.
// Bằng chứng RAW dán trong ship report SHIP_K-UX-DECRUFT.md §Ⓜ.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/strip-comments.mjs';
import { assertExemptions } from './_lib/exemptions.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const TAG = '[kt-ux-decruft · G-05]';

// EXPORT — future UX-cleanup blocks APPEND to this array (không dựng bản hai).
// Patterns use `\s+` between words so a JSX text broken across lines by the formatter
// (newline → space in the flat view) still fires (MASTER note 31/08).
export const FORBIDDEN_PATTERNS = [
  { id: 'X-11(a) D-record id',           re: /\(D\d+[a-zA-Z]*\)/,                                    hint: 'mã D-record thuộc COMMENT trong source, không thuộc DOM (X-11 a)' },
  { id: 'X-11(b) cook block (K<n>...)',  re: /\(K\d[^)\n]{0,120}\)/,                                 hint: 'mã khối cook (K<n>...) thuộc plans/, không thuộc UI (X-11 b)' },
  { id: 'X-11(b) §K<n> naked',           re: /§K\d[A-Za-z0-9-]*/,                                    hint: 'ký hiệu khối cook §K<n> chỉ dùng trong plans/ (X-11 b)' },
  { id: 'X-11(c) design note phrase',    re: /4\s+tầng\s+dọc|nhập\s+kiểu\s+sổ|GATE\s+§\d/,           hint: 'ghi chú thiết kế — mô tả nội bộ, không cho người dùng đọc (X-11 c)' },
  { id: 'X-11(d) Cached … cacheKey',     re: /Cached\b[^;]{0,200}cacheKey/,                          hint: 'chữ ký cache debug, không thuộc footer sản phẩm (X-11 d)' },
  { id: 'X-11(d) tpAGGREGATE',           re: /tpAGGREGATE/,                                          hint: 'khoá kỹ thuật của top-projects, không thuộc DOM (X-11 d)' },
  { id: 'X-11(e) Port LuckyAds',         re: /Port\s+(LuckyAds|từ\s+LuckyAds)/,                      hint: 'ghi chú port từ dự án khác — nhật ký, không phải nhãn sản phẩm (X-11 e)' },
  { id: 'X-11(e) *Module',               re: /\b(tracker|research|library|affiliate)Module\b/,       hint: 'tên module nội bộ (trackerModule/researchModule/…) không cho người dùng đọc (X-11 e)' },
  { id: 'X-11(f) query-string self-help',re: /query\s+string|Toggle\s+mode\s+qua\s+URL/,             hint: 'hướng dẫn tự gõ query string — dev-note, không thuộc UI (X-11 f)' },
  { id: 'X-11(g) Hero (USD',             re: /Hero\s*\(USD/,                                         hint: 'mã widget nội bộ Hero (USD…) không thuộc nhãn hiển thị (X-11 g)' },
  { id: 'X-11(g) Mode AGGREGATE/DETAIL', re: /Mode\s+(AGGREGATE|DETAIL)/,                            hint: 'nhãn chế độ nội bộ, không thuộc UI (X-11 g)' },
  { id: 'X-11(g\') <span>W<n></span> widget-code label', re: />\s*W\d{1,2}[a-z\d-]*\s*</,             hint: 'mã widget nội bộ dạng <span>W<n></span> — thuộc dev debug, không phải UI người dùng (X-11 g · K-WT-BADGE-DROP D329)' },
  { id: 'X-07 rollup cron in JSX text',  re: /rollup\s+cron|Rollup\s+cron/,                          hint: 'trạng thái rỗng nói máy móc "rollup cron" — thay bằng NGƯỜI DÙNG LÀM GÌ TIẾP (X-07)' },
  { id: 'X-07 crawler in JSX text',      re: /Crawler\s+chưa\s+phát\s+hiện|crawler\s+chưa\s+phát\s+hiện/, hint: 'trạng thái rỗng nói máy móc "crawler" — thay bằng NGƯỜI DÙNG LÀM GÌ TIẾP (X-07)' },
  { id: 'X-07 mixed source in JSX text', re: /mixed\s+source|Mixed\s+source|MIXED\s+source/,         hint: '"mixed source" là từ vựng dev — dịch sang chữ người dùng hiểu (X-07)' },
];

// Blank content inside console.* / logger.* calls so operator-log strings do not trip UI rules.
// Uses the same "preserve line count" strategy as stripComments.
function blankOperatorLogs(src) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  // console.log( ... ) / console.error( ... ) / console.warn( ... ) / console.info( ... ) / console.debug( ... )
  // logger.info( ... ) / logger.warn( ... ) / logger.error( ... ) / logger.debug( ... )
  // Non-greedy across newlines, balanced-paren aware for simple cases (no nested paren).
  const re = /(console|logger)\.(log|info|warn|error|debug)\s*\(([\s\S]*?)\)\s*;?/g;
  return src.replace(re, (match) => blank(match));
}

// Walk .tsx + .ts under src/app + src/components (per prompt §C scope).
const EXTS = new Set(['.tsx', '.ts']);
const ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')];
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (EXTS.has(extname(name))) files.push(p);
  }
}
for (const r of ROOTS) walk(r);

// Multiline-aware scan (MASTER note 31/08): a JSX text or attribute broken across lines
// by the formatter must still fire the pattern. Approach: run each pattern against a
// "flattened" view of the stripped source where newlines are replaced by spaces
// (character positions preserved so line-number lookup stays true). Any pattern that
// depends on `\n` boundaries would silently miss the same shapes we already know exist
// (expenses/page.tsx:260-261 and top-projects/page.tsx:70-71 during BƯỚC 0).
const hits = [];
for (const f of files) {
  const raw = readFileSync(f, 'utf8');
  const commentsStripped = stripComments(raw);
  const scanned = blankOperatorLogs(commentsStripped);
  const flat = scanned.replace(/\n/g, ' '); // same length; \n → space so patterns span lines
  const rawLines = raw.split('\n');
  const seen = new Set(); // dedupe: same pattern + same line only once
  for (const p of FORBIDDEN_PATTERNS) {
    const re = new RegExp(p.re.source, (p.re.flags || '') + (p.re.global ? '' : 'g'));
    let m;
    while ((m = re.exec(flat)) !== null) {
      const before = scanned.slice(0, m.index);
      const lineNum = before.split('\n').length;
      const key = `${p.id}::${lineNum}`;
      if (seen.has(key)) { if (m.index === re.lastIndex) re.lastIndex++; continue; }
      seen.add(key);
      hits.push({
        file: relative(ROOT, f),
        line: lineNum,
        patternId: p.id,
        hint: p.hint,
        snippet: (rawLines[lineNum - 1] || '').trim().slice(0, 200),
      });
      if (m.index === re.lastIndex) re.lastIndex++; // avoid zero-width infinite loop
    }
  }
}

// EXEMPTIONS · SOURCE: D329 · UI_LAW §6 NỢ-02 · shared runner in tests/_lib/exemptions.mjs.
// Every miễn trừ this guard carries lives here with an executable `verify()` so a stale
// deferral turns RED. See tests/_lib/exemptions.mjs for the principle.
export const EXEMPTIONS = [
  {
    id: 'console-logger-bodies-not-user-surface',
    condition:
      'D-record ids and internal tokens inside console.*/logger.* call bodies are operator '
      + 'context (server logs / dev output), not UI. blankOperatorLogs blanks those call bodies '
      + 'before pattern scan so the guard does not flag them. verify() asserts the mechanism '
      + 'is live by scanning a synthetic fixture that would fire (D999) if the blanker were '
      + 'absent; a return of false means the mechanism is broken or missing.',
    verify: () => {
      const fixture = `function f() {\n  console.error('(D999) fake violation for exemption self-check');\n}`;
      const scanned = blankOperatorLogs(stripComments(fixture));
      // Must NOT contain the D-record token after blanking.
      return !/\(D\d+\)/.test(scanned);
    },
  },
];

try {
  assertExemptions(EXEMPTIONS, { label: 'kt-ux-decruft · G-05' });
} catch (err) {
  console.error(`\n${TAG} FAIL · EXEMPTIONS self-check (D329 · UI_LAW §6 NỢ-02):`);
  console.error(`  ${err && err.message ? err.message : err}`);
  process.exit(1);
}

if (hits.length === 0) {
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 vi phạm X-11/X-07 (${FORBIDDEN_PATTERNS.length} pattern gia phả kiểm · ${EXEMPTIONS.length} exemption tự kiểm xanh)`);
  process.exit(0);
}

console.error(`\n${TAG} FAIL · ${hits.length} vi phạm X-11 / X-07 (scanned ${files.length} file):`);
for (const h of hits) {
  console.error(`  ${h.file}:${h.line}  [${h.patternId}]  ${h.snippet}`);
  console.error(`      → ${h.hint}`);
}
console.error(`
${TAG} CẤM trên bề mặt người dùng (UI_LAW §2.3 X-11 + X-07):
  (a) mã D-record: (D119) · (D30b) · (D127b) — thuộc plans/_standing/intent/, không thuộc DOM
  (b) mã khối cook: (K3a-v2) · (K4a-REMIND · GATE §14 G5) · §K1b — thuộc plans/, không thuộc UI
  (c) ghi chú thiết kế: "4 tầng dọc · nhập kiểu sổ" · "GATE §<n>" — nhật ký kiến trúc
  (d) chữ ký cache/debug: Cached … cacheKey · tpAGGREGATE — footer debug, không thuộc UI
  (e) ghi chú port: Port LuckyAds trackerModule · Port từ LuckyAds — nhật ký migration
  (f) hướng dẫn tự sửa query string: "query string" · "Toggle mode qua URL" · "?tp_mode="
  (g) mã widget nội bộ: Hero (USD, aggregate) · Mode AGGREGATE (per-domain)
  (X-07) trạng thái rỗng nói máy móc: rollup cron · crawler · mixed source

${TAG} Cách sửa:
  · Bỏ token nội bộ, giữ chữ có ý nghĩa (D320 · keep-info-drop-referent).
  · Trạng thái rỗng đổi sang NGƯỜI DÙNG LÀM GÌ TIẾP; không nêu tên cron/crawler/module (X-07).
  · Nếu ID kỹ thuật cần lưu, đặt ở COMMENT trong source (không rơi ra DOM).
  · Nếu là error string trong route.ts, viết lại thông điệp không kèm (D<n>) — người dùng đọc nó.
  · CẤM chuyển sang tooltip/dialog/help (D320 GUARD — đó là đổi chỗ rác, không phải dọn rác).

${TAG} Ngoài phạm vi guard này:
  · X-12 raw ISO ra UI — routed to K-UI-BUGFIX (data-render family).
  · Colour · radius · shadow · gradient · a11y — thuộc guard theme-guard §1g và K-UI-BUGFIX.
`);
process.exit(1);
