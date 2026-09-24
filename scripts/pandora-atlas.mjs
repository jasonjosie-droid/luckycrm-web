// PANDORA · Atlas generator (L-1 P1)
// Đọc source, sinh src/lib/pandora/atlas.generated.json.
// R1: script ở scripts/, KHÔNG đặt .mjs cạnh next.config.mjs.
// Rule 12: KHÔNG ghi vào public/ — public/ serve tĩnh không auth. Ghi vào
//   src/lib/pandora/ để webpack bundle vào build (standalone chắc chắn có, không
//   có URL tĩnh nào chạm tới). Route/page `import` như JSON module.
// Rule 13: KHÔNG hook vào `prebuild`. docker-compose.yml đặt context: ./lucky-crm
//   → trong container không có ../lucky-player-ext, ../docs/. Script chạy trong
//   Docker build sẽ ghi đè atlas tốt bằng bản rỗng. Sinh THỦ CÔNG (npm run
//   pandora:atlas) hoặc trong CI runner (có đủ repo), commit, build chỉ đọc.
//   Fail-loud khi thiếu source dir (trừ khi có --allow-missing).
// R2: không dùng @mdx-js/react, chỉ đọc file text.
//
// Chạy: npm run pandora:atlas

import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

const ROOT = process.cwd(); // lucky-crm/
// LPP_ROOT env override: CI checks out lucky-player-ext to a sibling dir; local
// dev has it at ../lucky-player-ext. Prod build doesn't touch this — atlas is
// only regenerated on dev/CI.
const LPP_ROOT = process.env.LPP_ROOT
  ? (process.env.LPP_ROOT.startsWith('/') || /^[a-zA-Z]:/.test(process.env.LPP_ROOT)
      ? process.env.LPP_ROOT
      : join(ROOT, process.env.LPP_ROOT))
  : join(ROOT, '..', 'lucky-player-ext');
// Rule 13: card sống TRONG lucky-crm/ (không ở gốc repo — gốc ngoài Docker context).
const DOCS_DIR = join(ROOT, 'docs', 'pandora');
// Rule 12: BẮT BUỘC ghi vào src/lib/pandora/ (bundle qua webpack), KHÔNG vào public/.
// PANDORA_ATLAS_OUT env: cho phép ghi vào đường khác (dùng bởi
// `tests/pandora-atlas-fresh.test.mjs` — sinh vào tmp để so, KHÔNG ghi đè file
// commit khi guard chạy).
const OUT = process.env.PANDORA_ATLAS_OUT
  ? (process.env.PANDORA_ATLAS_OUT.startsWith('/') || /^[a-zA-Z]:/.test(process.env.PANDORA_ATLAS_OUT)
      ? process.env.PANDORA_ATLAS_OUT
      : join(ROOT, process.env.PANDORA_ATLAS_OUT))
  : join(ROOT, 'src', 'lib', 'pandora', 'atlas.generated.json');

const ALLOW_MISSING = process.argv.includes('--allow-missing');

// K14-s3 (D153): PUBLIC_PAGES allowlist — trục CHÍNH SÁCH, tách khỏi trục LOCKS.
// Không bump LOCK_VALUES lên 7 (§2.3 giữ 6). Guard hạ nguồn dùng
// `publicPolicy:'allowlisted'` để lọc ứng viên LẬU khỏi kênh 🟥 (kênh chết lần
// thứ hai nếu 50 route none dưới path PRIVATE đổ hết vào).
//
// Vị trí: `lucky-crm/plans/_playbook/PUBLIC_PAGES.json` — trong git repo LKCRM
// để CI checkout thấy được (Test workflow chỉ checkout `lucky-crm/`, không
// checkout workspace-root `../plans/`). Prompt K14-s3 nói `plans/_playbook/` —
// nghĩa CHÍNH của cụm đó = "cạnh CONTRACT", CONTRACT của LKCRM sống trong repo
// LKCRM nên convention giữ nguyên ở tầng repo, không ép cross-repo.
const PUBLIC_PAGES_FILE = join(ROOT, 'plans', '_playbook', 'PUBLIC_PAGES.json');

// K14-s3-FIX-1 (D154): 2 thư mục `plans/_playbook/` phân vai — workspace-root =
// tài liệu người (CONTRACT.md · BRAINSTORM.md); in-repo = cấu hình máy (PUBLIC_PAGES).
// Guard chống drift: nếu ai lỡ tạo cùng basename ở cả hai chỗ, 2 nguồn sự thật
// đẻ ra ngay và LUẬT MẸ đã cấm. Scanner đo giao theo basename → output field
// `playbookBasenameConflict` để guard hạ nguồn kiểm tra = 0.
const PLAYBOOK_HUMAN_DIR = join(ROOT, '..', 'plans', '_playbook');
const PLAYBOOK_MACHINE_DIR = join(ROOT, 'plans', '_playbook');
function scanPlaybookBasenameConflict() {
  if (!existsSync(PLAYBOOK_HUMAN_DIR) || !existsSync(PLAYBOOK_MACHINE_DIR)) return [];
  const human = new Set(readdirSync(PLAYBOOK_HUMAN_DIR).filter((f) => !f.startsWith('.')));
  const machine = new Set(readdirSync(PLAYBOOK_MACHINE_DIR).filter((f) => !f.startsWith('.')));
  const overlap = [...human].filter((f) => machine.has(f));
  return overlap.sort();
}
function loadPublicPagesAllowlist() {
  if (!existsSync(PUBLIC_PAGES_FILE)) {
    noteUnreadable(PUBLIC_PAGES_FILE, 'PUBLIC_PAGES_MISSING');
    return new Set();
  }
  try {
    const raw = JSON.parse(readSafe(PUBLIC_PAGES_FILE));
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.map((r) => r.route).filter((s) => typeof s === 'string'));
  } catch (e) {
    noteUnreadable(PUBLIC_PAGES_FILE, `PUBLIC_PAGES_PARSE:${e.code || 'ERR'}`);
    return new Set();
  }
}

// ---------------- helpers ----------------
function sha8(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 8);
}
function toPosix(p) { return p.split(sep).join('/'); }

// K14-s1 V5b#1 (D153): readSafe used to swallow errors as '' — file-not-found and
// legit-empty-file became indistinguishable, and the errored file still counted as
// "scanned" (via sha8('')). Fix: track unreadable in UNREADABLE_SET; return '' still,
// so existing callers stay intact (V6: no shape change). A file that appears in
// UNREADABLE_SET was NOT read; a file that returned '' cleanly (real empty) does not.
const UNREADABLE_SET = new Set(); // stores POSIX repo-relative paths (or ROOT-anchored)
function noteUnreadable(f, reason) {
  UNREADABLE_SET.add(`${toPosix(f)}${reason ? ` (${reason})` : ''}`);
}
function readSafe(f) {
  try { return readFileSync(f, 'utf8'); }
  catch (e) { noteUnreadable(f, e && e.code ? e.code : 'READ_FAIL'); return ''; }
}
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) {
      // skip node_modules / .next / build outputs
      if (name === 'node_modules' || name === '.next' || name === 'dist' || name === 'build') continue;
      walk(p, out);
    } else {
      out.push(p);
    }
  }
  return out;
}
function gitSha() {
  try { return execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore','pipe','ignore'] }).toString().trim(); }
  catch { return 'nogit'; }
}
// Deterministic timestamp: last commit time of this file's own path (falls back
// to gitSha commit time). Static across runs on the same commit → CI freshness
// check `git diff --exit-code` remains meaningful. Ephemeral wall-clock timestamps
// would false-positive on every rerun.
function commitTime() {
  try {
    return execSync('git log -1 --format=%cI HEAD', { cwd: ROOT, stdio: ['ignore','pipe','ignore'] }).toString().trim();
  } catch { return ''; }
}

// ---------------- pages ----------------
function scanPages() {
  const dir = join(ROOT, 'src', 'app');
  const files = walk(dir).filter((f) => f.endsWith('page.tsx'));
  return files.map((f) => {
    const rel = toPosix(relative(ROOT, f));
    // href from path under src/app: strip src/app, strip route groups (…), strip /page.tsx
    let href = '/' + rel.replace(/^src\/app\//, '').replace(/\/page\.tsx$/, '');
    href = href.replace(/\/\([^)]+\)/g, '');
    if (href === '') href = '/';
    return { href, file: rel, hash: sha8(readSafe(f)) };
  }).sort((a, b) => a.href.localeCompare(b.href));
}

// ---------------- api routes ----------------
function scanApiRoutes() {
  const dir = join(ROOT, 'src', 'app', 'api');
  const files = walk(dir).filter((f) => f.endsWith('route.ts'));
  return files.map((f) => {
    const rel = toPosix(relative(ROOT, f));
    let path = '/' + rel.replace(/^src\/app\//, '').replace(/\/route\.ts$/, '');
    path = path.replace(/\/\([^)]+\)/g, '');
    const body = readSafe(f);
    const methods = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS']
      .filter((m) => new RegExp(`export\\s+(async\\s+)?function\\s+${m}\\b`).test(body));
    return { path, file: rel, hash: sha8(body), methods };
  }).sort((a, b) => a.path.localeCompare(b.path));
}

// ---------------- models ----------------
function scanModels() {
  const schemaPath = join(ROOT, 'prisma', 'schema.prisma');
  const text = readSafe(schemaPath);
  const models = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^model\s+(\w+)\s*\{/.exec(lines[i]);
    if (!m) continue;
    const name = m[1];
    const line = i + 1;
    let fields = 0;
    for (let j = i + 1; j < lines.length; j++) {
      const s = lines[j].trim();
      if (s === '}') break;
      if (!s || s.startsWith('//') || s.startsWith('@@')) continue;
      // field starts with identifier + whitespace
      if (/^[A-Za-z_][A-Za-z0-9_]*\s/.test(s)) fields++;
    }
    models.push({ name, fields, line });
  }
  return models.sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------- nav items ----------------
function scanNav() {
  const path = join(ROOT, 'src', 'components', 'shell', 'nav-data.ts');
  const src = readSafe(path);
  const items = [];
  let currentSection = 'unknown';
  const lines = src.split(/\r?\n/);
  for (const raw of lines) {
    const s = raw.trim();
    const secMatch = /^key:\s*'([^']+)'/.exec(s);
    if (secMatch) currentSection = secMatch[1];
    const itemMatch = /^\{\s*href:\s*'([^']+)'\s*,\s*label:\s*'([^']*)'([^}]*)\}/.exec(s);
    if (itemMatch) {
      const href = itemMatch[1];
      const label = itemMatch[2];
      const rest = itemMatch[3];
      items.push({
        href, label, section: currentSection,
        elevatedOnly: /elevatedOnly\s*:\s*true/.test(rest),
        leaderOnly: /leaderOnly\s*:\s*true/.test(rest),
      });
    }
  }
  return items;
}

// ---------------- libs ----------------
function scanLibs() {
  const dir = join(ROOT, 'src', 'lib');
  const files = walk(dir).filter((f) => /\.(ts|tsx)$/.test(f));
  return files.map((f) => {
    const rel = toPosix(relative(ROOT, f));
    const body = readSafe(f);
    const loc = body ? body.split(/\r?\n/).length : 0;
    return { path: rel, loc, hash: sha8(body) };
  }).sort((a, b) => a.path.localeCompare(b.path));
}

// ---------------- LPP files ----------------
function scanLpp() {
  const dir = join(LPP_ROOT, 'src');
  if (!existsSync(dir)) {
    // K14-s1 V5b#2 (D153): silent `return []` here hid the fact the scanner never
    // looked. Now surfaces via unreadable[] so counts.unreadable > 0 signals it.
    noteUnreadable(dir, 'LPP_ROOT_MISSING');
    return { files: [], bg: 0, libs: 0, parsers: 0 };
  }
  const files = walk(dir).filter((f) => /\.(js|mjs|ts)$/.test(f));
  const list = files.map((f) => {
    const rel = toPosix(relative(LPP_ROOT, f));
    const body = readSafe(f);
    const loc = body ? body.split(/\r?\n/).length : 0;
    return { path: rel, loc, hash: sha8(body) };
  }).sort((a, b) => a.path.localeCompare(b.path));
  const bg = list.filter((x) => x.path.startsWith('src/background/')).length;
  const libs = list.filter((x) => x.path.startsWith('src/lib/')).length;
  const parsers = list.filter((x) => x.path.startsWith('src/lib/parsers/') || x.path.startsWith('src/parsers/')).length;
  return { files: list, bg, libs, parsers };
}

// ---------------- LPP columns (accounts-ui.js) ----------------
function scanLppColumns() {
  const path = join(LPP_ROOT, 'src', 'options', 'accounts-ui.js');
  // K14-s1 V5b#3 (D153): readSafe now records missing files in UNREADABLE_SET, so
  // when `src` is empty because the file was absent, unreadable[] will carry the
  // signal. When `src` is empty because the file was a legit 0-byte file (rare),
  // returning [] is correct. Distinguishing here would double-count.
  const src = readSafe(path);
  if (!src) return [];

  // Extract COL registry block: `const COL = { … };`
  const colStart = src.indexOf('const COL = {');
  if (colStart < 0) return [];
  const colEnd = src.indexOf('\n};', colStart);
  const colBlock = src.slice(colStart, colEnd);

  // Match each entry: `<key>: { t: 'Title', ... },`
  // Only capture top-level keys (avoid nested render function props).
  const cols = [];
  const lineRe = /^\s{2}(\w+)\s*:\s*\{[^}]*?t:\s*'([^']+)'/gm;
  let m;
  while ((m = lineRe.exec(colBlock)) !== null) {
    cols.push({ key: m[1], title: m[2] });
  }

  // Extract arrays
  function arr(name) {
    const re = new RegExp(`const ${name}\\s*=\\s*\\[([\\s\\S]*?)\\];`);
    const mm = re.exec(src);
    if (!mm) return [];
    return [...mm[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  }
  const std = new Set(arr('COLS_STANDARD_BASE'));
  const exp = new Set(arr('COLS_EXPERT_BASE'));

  // Conditional cols: keys appended dynamically in currentCols() (e.g. `bill`
  // gated by `hasLppToken`). Detect `[...base, 'key']` pattern to avoid
  // reporting them as ORPHAN_COLUMN when the guard is off.
  const conditional = new Set(
    [...src.matchAll(/\[\.\.\.\s*base\s*,\s*'(\w+)'\s*\]/g)].map((m) => m[1])
  );

  return cols.map((c) => ({
    key: c.key,
    title: c.title,
    inStandard: std.has(c.key),
    inExpert: exp.has(c.key),
    conditional: conditional.has(c.key),
  }));
}

// ---------------- cards ----------------
function parseFrontmatter(text) {
  const m = /^---\s*\n([\s\S]*?)\n---\s*\n?/.exec(text);
  if (!m) return null;
  const raw = m[1];
  const out = {};
  const lines = raw.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) { i++; continue; }
    const key = kv[1];
    let val = kv[2].trim();
    // Inline array: [a, b]
    if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      out[key] = inner ? inner.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : [];
      i++; continue;
    }
    // Block list
    if (val === '') {
      const list = [];
      let j = i + 1;
      while (j < lines.length && /^\s+-\s+/.test(lines[j])) {
        list.push(lines[j].replace(/^\s+-\s+/, '').trim().replace(/^['"]|['"]$/g, ''));
        j++;
      }
      if (list.length) { out[key] = list; i = j; continue; }
    }
    // Booleans / plain strings
    if (val === 'true') out[key] = true;
    else if (val === 'false') out[key] = false;
    else out[key] = val.replace(/^['"]|['"]$/g, '');
    i++;
  }
  const bodyStart = m[0].length;
  return { fm: out, body: text.slice(bodyStart) };
}

function scanCards() {
  if (!existsSync(DOCS_DIR)) return [];
  const files = readdirSync(DOCS_DIR).filter((f) => f.endsWith('.md'));
  const out = [];
  for (const name of files) {
    const p = join(DOCS_DIR, name);
    const text = readSafe(p);
    const parsed = parseFrontmatter(text);
    if (!parsed) continue;
    const fm = parsed.fm;
    const id = fm.id || name.replace(/\.md$/, '');
    const sealed = fm.sealed === true;
    // P2 FIX-1: non-sealed card lưu thêm nguyên văn body (phần sau frontmatter).
    // Client dùng làm seed cho editor khi user muốn sửa card đã commit.
    // 🟥 sealed=true → body=null, bodyHash=null (PLAN §7 R6 — atlas KHÔNG BAO GIỜ đọc sealed body).
    const bodyHash = sealed ? null : sha8(parsed.body);
    const body = sealed ? null : parsed.body;
    // §ATLAS-PATH FIX-1 PHA B · D284 (2026-08-27) — CẤM đọc statSync().mtime.
    // mtime bị CI checkout reset → drift. bodyHash cạnh trên đủ tín hiệu STALE_CARD.
    const updatedAt = null;
    out.push({
      id,
      file: toPosix(relative(ROOT, p)), // D283 · neo ROOT (khuôn 11 anh em); tránh embed basename thư mục cha (bản cũ `join(ROOT,'..')` outlier, làm CI drift giữa `lucky-crm/` local vs `luckycrm-web/` CI).
      mechanism: fm.mechanism || null,
      layer: Array.isArray(fm.layer) ? fm.layer : (fm.layer ? [fm.layer] : []),
      sealed,
      ownsRoutes: Array.isArray(fm.owns_routes) ? fm.owns_routes : [],
      ownsFiles: Array.isArray(fm.owns_files) ? fm.owns_files : [],
      invariants: Array.isArray(fm.invariants) ? fm.invariants : [],
      related: Array.isArray(fm.related) ? fm.related : [],
      title: fm.title || id,
      updatedAt,
      bodyHash,
      body,
    });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------- drift detector ----------------
function detectDrift({ pages, apiRoutes, navItems, cards, lppColumns }) {
  const drift = [];
  const pageSet = new Set(pages.map((p) => p.href));

  // DEAD_LINK: nav href không có page tương ứng (strip trailing slash, ignore exact-root)
  for (const it of navItems) {
    if (!pageSet.has(it.href)) {
      drift.push({
        type: 'DEAD_LINK', severity: 'red',
        subject: it.href,
        detail: `nav-data.ts (section=${it.section}) trỏ tới route không có page.tsx`,
      });
    }
  }

  // MISSING_CARD: page/api route có trong Atlas nhưng không card nào owns
  const ownedRoutes = new Set();
  for (const c of cards) for (const r of (c.ownsRoutes || [])) ownedRoutes.add(r);
  for (const p of pages) {
    if (!ownedRoutes.has(p.href)) {
      drift.push({
        type: 'MISSING_CARD', severity: 'red',
        subject: p.href,
        detail: `route có trong Atlas, không card nào owns_routes cover`,
      });
    }
  }
  for (const r of apiRoutes) {
    if (!ownedRoutes.has(r.path)) {
      drift.push({
        type: 'MISSING_CARD', severity: 'red',
        subject: r.path,
        detail: `api route có trong Atlas, không card nào owns_routes cover`,
      });
    }
  }

  // ORPHAN_CARD: card owns route đã xoá
  const apiSet = new Set(apiRoutes.map((r) => r.path));
  for (const c of cards) {
    for (const r of (c.ownsRoutes || [])) {
      if (!pageSet.has(r) && !apiSet.has(r)) {
        drift.push({
          type: 'ORPHAN_CARD', severity: 'red',
          subject: c.id,
          detail: `card trỏ route ${r} không còn tồn tại`,
        });
      }
    }
  }

  // STALE_DRAFT / PENDING_DRAFT: P1 chưa có PandoraDraft, để rỗng (P2 sẽ thêm).

  // STALE_CARD: file nguồn hash đổi sau card.updatedAt > 60 ngày — P1 skip (chưa có dữ liệu ownsFiles cross-check meaningful).

  // ORPHAN_COLUMN: cột LPP có trong COL registry nhưng không nằm trong Standard/Expert view
  // Bỏ qua cột `conditional` (VD 'bill' — append động theo guard hasLppToken).
  for (const c of lppColumns) {
    if (!c.inStandard && !c.inExpert && !c.conditional) {
      drift.push({
        type: 'ORPHAN_COLUMN', severity: 'yellow',
        subject: c.key,
        detail: `LPP COL '${c.key}' (${c.title}) không nằm trong Standard/Expert view`,
      });
    }
  }

  return drift;
}

// ================================================================
// K14-s1 (D153) — ĐỒ THỊ CẠNH + CỬA + MAPPING RULE-ID + NDJSON
// ================================================================
// Vocabulary (locked · ARCHITECTURE_CONTRACT §2 · CLOSED WHITELIST):
//   EDGE_KINDS  = 5 values (import · http · db · event · boundary)
//   LOCK_VALUES = 5 values (ws · role · runtime · deny · ent)
//   GATE_STYLES = 3 values (helper · inline-nghi · none)
//   NODE_TYPES  = 9 values (lib · page · api · component · model · lpp-file ·
//                           lpp-field · middleware · script)  -- middleware & script
//                added on top of §2.1's 7; declared in ship report (D148f "khai
//                bổ sung, đừng bịa cũng đừng bỏ").
//   MAP_RULES   = 7 values (R1..R7 below; CLOSED — no fallback)
//
// scanGates records what it SEES, never what "should be there" (D152d · F6).
// gateStyle describes the SCANNER'S SIGHT, not the truth of the gate:
//   `none` = "machine did not see a helper", NOT "gate is missing".
// Only human owners of a node declare 🟥 LẬU (D152d · §3.2 CONTRACT).
const EDGE_KINDS = ['import', 'http', 'db', 'event', 'boundary'];
// FIX-2 (D153): whitelist 5 → 6. `authn` (authentication = đã đăng nhập) tách
// khỏi `role` (authorization tier). ARCHITECTURE_CONTRACT §2.3 đã thêm khoá này
// (MASTER ban hành sau khi phát hiện requireSession bị đành ép về locks:[]
// và resolveLppToken bị lấp về ['role'] — cả hai đều thổi phồng gate).
const LOCK_VALUES = ['ws', 'role', 'runtime', 'deny', 'ent', 'authn'];
const GATE_STYLES = ['helper', 'inline-nghi', 'none'];
// FIX-1 (D153) V2: event edges carry a trigger (who fires this endpoint from
// outside). Self-loop as node structure stays; adding `trigger` restores the
// security-relevant distinction between internal cron (docker-compose sidecar
// with CRON_TOKEN) vs public webhook (external HTTP callers) vs SSE (browser
// subscriber). CLOSED whitelist — CẤM giá trị nào khác.
const EVENT_TRIGGERS = ['cron', 'webhook', 'sse'];
const MAP_RULE_IDS = [
  'R1_APP_PAGE_FILE',       // src/app/(...)/**/page.tsx
  'R2_APP_LAYOUT_FILE',     // src/app/(...)/**/layout.tsx (maps to nearest page href)
  'R3_APP_CHILD_FILE',      // any other file under src/app/ (not api/), maps to nearest page.tsx ancestor
  'R4_LIB_FILE',            // file under src/lib/
  'R5_COMPONENT_FILE',      // file under src/components/
  'R6_MIDDLEWARE_FILE',     // exactly src/middleware.ts
  'R7_SCRIPT_FILE',         // file under scripts/
];

// Helper → locks: each helper enforces some subset of the 6 formal locks (§2.3
// after FIX-2: `ws · role · runtime · deny · ent · authn`).
// FIX-2 (D153): re-derived by READING each helper's source (CẤM chép neo). Two
// questions per helper:
//   (i) Does it REFUSE, and refuse based on what?
//   (ii) Are its return values CALLER-SUPPLIED? — if so, that's not a lock (§2.3 luật âm).
// Every entry here MUST include ≥1 lock (guard ÂM); a helper with locks:[] is
// not a gate and must be REMOVED from this list, not padded.
const HELPER_LOCKS = {
  // auth.ts:97-101 · redirect('/login') if !getSession() → authenticated-only,
  // does NOT check role tier. Pre-FIX-2 this was locks:[] because 'session-only'
  // wasn't in the 5-lock set — that ambiguity is the exact bug FIX-2 vá.
  requireSession: ['authn'],

  // auth.ts:103-107 · requireSession() (authn) + hasWsRole(min) → redirect('/dashboard')
  // ⇒ enforces authn AND role tier.
  requireRole: ['authn', 'role'],

  // auth.ts:109-122 · getSession() null→401 (authn) · hasWsRole(min) false→403 (role)
  checkApiRole: ['authn', 'role'],

  // founder-powers-server.ts:37-51 · requireSession (authn) + wsRole==='FOUNDER'
  // (role) + FounderPowerGrant lookup by (wsId, powerKey) (ent — mặc định OFF).
  // §2.3 `ent = entitlement/feature flag`, matches FounderPowerGrant exactly.
  requireFounderPower: ['authn', 'role', 'ent'],

  // lpp-auth.ts:13-25 · extractBearerToken null → deny · DB lookup by tokenHash
  // → deny · revokedAt → deny · Membership(userId, workspaceId-FROM-TOKEN) → deny.
  // The `workspaceId` compared is READ FROM THE TOKEN row, not from any caller
  // parameter (§2.3 luật âm: caller-supplied identity is a leak, not a lock).
  // ⇒ authn (token verify) + ws (membership scope enforced against token-carried ws).
  resolveLppToken: ['authn', 'ws'],

  // effective-workspace-lookup.ts:39-65 · resolves {wsId, wsRole} from session
  // memberships; on failure returns {wsId:null,...} which callers convert to -1
  // (block-all Tier-A fail-safe, ws-scope.ts:33/48). Does NOT authenticate the
  // session itself. Pure ws-scope resolver.
  resolveEffectiveWorkspaceId: ['ws'],

  // ws-scope.ts:23-34 · wraps handler with runWithWorkspace(wsId ?? -1) — fail
  // safe -1 blocks all Tier-A. Enforces ws scope; no authn.
  withWorkspaceScope: ['ws'],

  // ws-scope.ts:48-56 · returns wsId ?? -1 for explicit where-clause scoping.
  // Enforces ws scope via -1 fail-safe; no authn.
  scopeWorkspaceId: ['ws'],

  // K14z-α (D158 · 19/08): 5 helpers below promoted from "nợ scanner" (70/76
  // helper-under-labeled per D156b). Each entry read from source at HEAD; two
  // questions per §2.3 comment above (refuse based on what? caller-supplied?).

  // auth.ts · getSession() null OR !isElevated → 403 forbidden (Block 3 · D465/D471
  // de-opaqued from the former 404). `label` param is for logging only, not a check.
  // isElevated is the elevated-mode CAPABILITY (D470), gated as a role/admin surface
  // — there is no tier above FOUNDER (D458).
  // ⇒ authn (session verify) + role (elevated capability gate).
  checkElevatedApi: ['authn', 'role'],

  // api-auth.ts · Bearer parse → findKeyByToken → status ACTIVE → not
  // expired → hasScope(required) → workspaceId READ FROM ApiKey.workspaceId
  // (NOT from caller param — §2.3 luật âm). Every key is workspace-scoped; no
  // cross-tenant bypass (D464). `scope` is the entitlement dimension.
  // ⇒ authn (bearer + key state) + ent (scope) + ws (from key metadata).
  requireApiKey: ['authn', 'ent', 'ws'],

  // entitlements.ts · getSession() null → 404 · session.isElevated bypass ·
  // else workspaceHasFeature(wsId, featureKey) → 404 (product-entitlement gate
  // KEEPS 404 · D471, not a stealth tell). `wsId` resolved from
  // getEffectiveRole(session) on the server (not caller). isElevated is a
  // capability bypass, NOT a role-tier check.
  // ⇒ authn (session verify) + ent (feature flag lookup).
  checkFeatureApi: ['authn', 'ent'],

  // access/crawler-gate.ts:18-32 · !session → 401 · action==='view' passes any
  // authenticated session · action==='trigger' && !hasWsRole(session,'LEADER')
  // → 403. hasWsRole reads Membership.role of the effective workspace (not
  // the global User.role JWT claim — deprecated per RBAC R-D3, header comment).
  // ⇒ authn (session verify) + role (tier gate on trigger action).
  checkCrawlApiRole: ['authn', 'role'],

  // cron/secret.ts:6-23 (read via git show HEAD — deny-list on directory, D158)
  // env CRON_TOKEN missing + NODE_ENV==='production' → 500 · env missing +
  // non-production → skip check (dev DX null return) · env present + header
  // Authorization !== `Bearer <token>` → 401. Verify by BEARER-vs-ENV; no
  // session/ws/role/ent involved — matches INLINE_SIGNAL_PATTERNS
  // `secret-header-check` shape (env-based secret compare).
  // ⇒ authn (env-secret verify).
  checkCronToken: ['authn'],

  // K14z-γ-1b (D168 · 20/08) · auth.ts · nhà chung URL-scoped cho
  // /api/workspaces/[id]/*: getSession null → 401 · else Membership(session.sub,
  // wsIdFromUrl) findUnique → !m → 404 (cross-tenant isolation · D465) ·
  // !hasAtLeast(role, min) → 403 (D472). wsIdFromUrl là caller-supplied nhưng
  // min là role FLOOR + Membership lookup neo (session.sub, wsIdFromUrl) — vẫn là
  // ws-scope enforced (không phải role STRING caller đưa vào). ⇒ authn (session
  // verify) + role (tier gate) + ws (membership at URL-scoped ws).
  checkApiRoleForWorkspace: ['authn', 'role', 'ws'],

  // K6-α (D168b lối a MỞ NỢ · 21/08) · rbac-gate.ts:44-59 · D92a sàn LEADER+
  // ghi treasury (fund · topup). V2 refactor predicate → Response — thân helper:
  // evaluateWsRole(session, 'LEADER') → false ⇒ 403 opaque `{error:'forbidden',
  // need:'LEADER', reason:'D92a'}`. `min` là hằng module scope (TREASURY_WRITE_MIN),
  // KHÔNG caller-supplied. ⇒ authn (session verify qua getEffectiveRole) + role
  // (tier gate 'LEADER'). Cùng khuôn checkApiRole (auth.ts:128).
  requireTreasuryWrite: ['authn', 'role'],

  // K6-α (D168b lối a MỞ NỢ · 21/08) · rbac-gate.ts:72-87 · D118 sàn LEADER+
  // đọc sổ quỹ (6 GET treasury: fund · topup · expense · summary · assignments ·
  // cards). V2 refactor: evaluateWsRole(session, 'LEADER') → false ⇒ 403 opaque
  // `{reason:'D118'}`. `min` = hằng module scope (TREASURY_READ_MIN). ⇒ authn +
  // role (tier gate 'LEADER').
  requireTreasuryRead: ['authn', 'role'],

  // K6-α (D168b lối a MỞ NỢ · 21/08) · rbac-gate.ts:93-107 · D40 sàn FOUNDER+
  // NHẬP CustodyBalanceSnapshot (định giá số dư ba nơi giữ · phương trình 8 số
  // hạng §K.2). V2 refactor: evaluateWsRole(session, 'FOUNDER') → false ⇒ 403
  // opaque `{reason:'D40'}`. `min` = hằng CUSTODY_WRITE_MIN. ⇒ authn + role
  // (tier gate 'FOUNDER' — cao hơn treasury 'LEADER').
  requireCustodyWrite: ['authn', 'role'],

  // K3c-ACT-UI (2026-08-29 · D297·D301·D307·D067·D226 · rbac-gate.ts:145+
  // requireActivityLogRead) · 2-lớp gate FOUNDER-or-(LEADER+permKey activity_log).
  // evaluateWsRole(session,'FOUNDER') → allowed pass ELSE evaluateWsRole(session,
  // 'LEADER') && hasPermission(session,'activity_log') pass ELSE 403 opaque
  // `{reason:'D297'}`. ⇒ authn (session verify) + role (tier gate) + ent (permKey).
  requireActivityLogRead: ['authn', 'role', 'ent'],

  // K3c-ACT-UI (2026-08-29 · D297·D307 · rbac-gate.ts:172+ requireActivityDigestEdit)
  // · FOUNDER only edit digest config. evaluateWsRole(session,'FOUNDER') → false
  // ⇒ 403 opaque `{reason:'D297'}`. `min` = ACTIVITY_DIGEST_EDIT_MIN hằng module scope.
  // ⇒ authn + role.
  requireActivityDigestEdit: ['authn', 'role'],
};

// FIX-4 (D153 · luật 8g): ONE signal list, one meaning. Gỡ hẳn `session` and
// `workspaceId` bare identifiers — MASTER đo 170/197 = 86% cửa có `workspaceId`
// trần, gồm cả cửa KHÔNG gác. Sự có mặt của `workspaceId` là bằng chứng RỦI RO
// (chạm bảng có scope), không phải bằng chứng GÁC — hai trục, gộp một trường
// là hỏng cả hai.
//
// K14-s3 (D153): WHITELIST nới 5 → 7 (V1). Hai mẫu mới:
//   (a) `secret-header-check` — env-based secret comparison (CRON_SECRET/CRON_TOKEN
//       trong process.env, header x-cron-secret · x-vercel-cron, Bearer với env
//       secret). Đặt ĐẦU mảng: tín hiệu ĐẶC HIỆU hơn (env-compare-for-auth) thắng
//       tín hiệu chung (chỉ có mặt hằng CRON_TOKEN).
//   (b) `page-redirect-gate` — chỉ page/layout (applyToNodeTypes), yêu cầu body
//       cũng có session probe (requiresBody). Chặn false-positive trên redirect
//       không liên quan auth (form success, marketing).
// Pattern shape mở rộng: `re` (line match) · `applyToNodeTypes?` (Set, filter theo
// nodeType) · `requiresBody?` (RegExp, filter theo cả body). CẤM nới sang phán đoán
// helper — inlineSignals CHỈ là bằng chứng thô, không tự thăng cấp thành locks
// (D152d · [[project-kt-k14s1-shipped]] landmine ②).
const INLINE_SIGNAL_PATTERNS = [
  {
    key: 'secret-header-check',
    re: /x-cron-secret|x-vercel-cron|process\.env\.CRON_(?:SECRET|TOKEN)|Bearer\s+[^\s'"`]*(?:CRON_SECRET|CRON_TOKEN|API_KEY)/i,
  },
  {
    key: 'page-redirect-gate',
    re: /\b(?:redirect|notFound)\s*\(/,
    requiresBody: /\b(?:getSession|requireSession|getEffectiveRole)\s*\(/,
    applyToNodeTypes: new Set(['page', 'layout']),
  },
  { key: 'getSession', re: /\bgetSession\s*\(/ },
  { key: 'getEffectiveRole', re: /\bgetEffectiveRole\s*\(/ },
  { key: 'CRON_TOKEN', re: /\bCRON_TOKEN\b/ },
  { key: 'authorization', re: /['"`]authorization['"`]|req\.headers\.get\(\s*['"`]authorization/i },
  { key: 'x-api-key', re: /['"`]x-api-key['"`]/i },
];
const INLINE_SIGNAL_KEYS = new Set(INLINE_SIGNAL_PATTERNS.map((p) => p.key));

// ---------------- V3: mapping file → nearest node above (rule-id CLOSED) ----------
// Scope: src/app/** (except api/), src/lib/**, src/components/**, scripts/,
// src/middleware.ts. Every file MUST map to exactly one rule; anything else
// goes to unmappedSources[] (DoD: length === 0). CẤM fallback rule.
function mapFileToNode(relPosix, pageHrefByFile) {
  // R6 exact match first (highest specificity)
  if (relPosix === 'src/middleware.ts') {
    return { rule: 'R6_MIDDLEWARE_FILE', node: 'src/middleware.ts', nodeType: 'middleware' };
  }
  // R7 scripts/
  if (relPosix.startsWith('scripts/')) {
    return { rule: 'R7_SCRIPT_FILE', node: relPosix, nodeType: 'script' };
  }
  // R5 components/
  if (relPosix.startsWith('src/components/')) {
    return { rule: 'R5_COMPONENT_FILE', node: relPosix, nodeType: 'component' };
  }
  // R4 lib/
  if (relPosix.startsWith('src/lib/')) {
    return { rule: 'R4_LIB_FILE', node: relPosix, nodeType: 'lib' };
  }
  // R1/R2/R3 under src/app/, but api/ is out of V3 scope (api routes are atomic nodes)
  if (relPosix.startsWith('src/app/') && !relPosix.startsWith('src/app/api/')) {
    if (relPosix.endsWith('/page.tsx')) {
      const href = pageHrefByFile.get(relPosix);
      if (href) return { rule: 'R1_APP_PAGE_FILE', node: href, nodeType: 'page' };
      return null;
    }
    if (relPosix.endsWith('/layout.tsx')) {
      const dir = relPosix.slice(0, -'/layout.tsx'.length);
      const href = nearestPageHrefFor(dir + '/page.tsx', pageHrefByFile);
      if (href) return { rule: 'R2_APP_LAYOUT_FILE', node: href, nodeType: 'page' };
      return null;
    }
    // R3 child file → nearest ancestor page.tsx
    const href = nearestPageHrefFor(relPosix, pageHrefByFile);
    if (href) return { rule: 'R3_APP_CHILD_FILE', node: href, nodeType: 'page' };
    return null;
  }
  return null;
}

function nearestPageHrefFor(relPosix, pageHrefByFile) {
  // walk upward through segments looking for a sibling/ancestor page.tsx
  let parts = relPosix.split('/');
  // start from the file's own dir; go up until src/app or root
  while (parts.length > 2) {
    parts = parts.slice(0, -1);
    const candidate = parts.join('/') + '/page.tsx';
    const href = pageHrefByFile.get(candidate);
    if (href) return href;
    if (parts[parts.length - 1] === 'app' && parts[parts.length - 2] === 'src') return '/';
  }
  return null;
}

// ---------------- V2: scanGates (api + page + layout + middleware + server action) ---
// FIX-3 (D153): scan helpers AND inline signals INDEPENDENTLY. `gateStyle` still
// uses precedence (helper > inline-nghi > none) but ONLY as a summary label.
// `locks` still derives ONLY from canonical helpers (never from inline signals —
// D152d cấm phán). `inlineSignals[]` is the raw evidence field, populated for
// EVERY gate regardless of gateStyle — this stops the "34 cửa bị nuốt" pattern
// where a gate with both a helper AND inline signals dropped the inline half.
function detectGateFromBody(body, nodeType = null) {
  const lines = body.split(/\r?\n/);

  // Pass 1: helpers (word-boundary call site to avoid substring false-positive)
  const foundHelpers = new Map(); // name → 1-indexed line
  for (let i = 0; i < lines.length; i++) {
    for (const name of Object.keys(HELPER_LOCKS)) {
      if (foundHelpers.has(name)) continue;
      const re = new RegExp(`\\b${name}\\s*[(<]|\\b${name}\\b\\s*from\\s*['\"]`);
      if (re.test(lines[i])) foundHelpers.set(name, i + 1);
    }
  }

  // Pass 2: inline signals — ALWAYS scan, regardless of pass 1 outcome. One
  // signal per line to avoid spam; cap at 20 to keep NDJSON bounded.
  // K14-s3 V1: pattern shape extended — `applyToNodeTypes` (skip pattern for
  // wrong node types) + `requiresBody` (skip pattern unless body has the
  // required companion regex somewhere). Body-level test cached per pattern
  // to avoid re-testing on every line.
  const inlineSignals = [];
  const bodyReqCache = new Map(); // pattern.key → boolean
  function bodyPasses(p) {
    if (!p.requiresBody) return true;
    if (!bodyReqCache.has(p.key)) bodyReqCache.set(p.key, p.requiresBody.test(body));
    return bodyReqCache.get(p.key);
  }
  for (let i = 0; i < lines.length; i++) {
    for (const p of INLINE_SIGNAL_PATTERNS) {
      if (p.applyToNodeTypes && !p.applyToNodeTypes.has(nodeType)) continue;
      if (!bodyPasses(p)) continue;
      if (p.re.test(lines[i])) {
        inlineSignals.push({ signal: p.key, line: i + 1 });
        break;
      }
    }
    if (inlineSignals.length >= 20) break;
  }

  // gateStyle + locks — precedence uses THE SAME single INLINE_SIGNAL_PATTERNS
  // list (no second-tier constant). FIX-4: gateStyle=inline-nghi decided by the
  // 5 call-site signals directly. Since expanding vs shrinking the signal set
  // now MUST move gateStyle counts (luật 8g), 122/16/59 → 122/44/31.
  let gateStyle, locks, evidence;
  if (foundHelpers.size > 0) {
    const lockSet = new Set();
    for (const name of foundHelpers.keys()) {
      for (const k of HELPER_LOCKS[name] || []) lockSet.add(k);
    }
    gateStyle = 'helper';
    locks = [...lockSet].sort();
    evidence = [];
    for (const [name, line] of foundHelpers) evidence.push(`helper:${name}@${line}`);
  } else if (inlineSignals.length > 0) {
    gateStyle = 'inline-nghi';
    locks = [];
    evidence = inlineSignals.map((s) => `inline:${s.signal}@${s.line}`);
  } else {
    gateStyle = 'none';
    locks = [];
    evidence = [];
  }
  return { gateStyle, locks, evidence, inlineSignals };
}

function scanGates() {
  const gates = [];
  // K14-s3 V2: load public-page allowlist ONCE per scan (small file, hot loop).
  const publicSet = loadPublicPagesAllowlist();
  function publicPolicyFor(node) {
    return publicSet.has(node) ? 'allowlisted' : null;
  }
  // (a) api routes
  const apiDir = join(ROOT, 'src', 'app', 'api');
  for (const f of walk(apiDir).filter((f) => f.endsWith('route.ts'))) {
    const rel = toPosix(relative(ROOT, f));
    let apiPath = '/' + rel.replace(/^src\/app\//, '').replace(/\/route\.ts$/, '');
    apiPath = apiPath.replace(/\/\([^)]+\)/g, '');
    const body = readSafe(f);
    if (!body) continue; // readSafe already noted unreadable
    gates.push({ node: apiPath, nodeType: 'api', file: rel, publicPolicy: publicPolicyFor(apiPath), ...detectGateFromBody(body, 'api') });
  }
  // (b) pages
  const appDir = join(ROOT, 'src', 'app');
  for (const f of walk(appDir).filter((f) => f.endsWith('page.tsx'))) {
    const rel = toPosix(relative(ROOT, f));
    let href = '/' + rel.replace(/^src\/app\//, '').replace(/\/page\.tsx$/, '');
    href = href.replace(/\/\([^)]+\)/g, '');
    if (href === '') href = '/';
    const body = readSafe(f);
    if (!body) continue;
    gates.push({ node: href, nodeType: 'page', file: rel, publicPolicy: publicPolicyFor(href), ...detectGateFromBody(body, 'page') });
  }
  // (c) layouts — treat as gate on the segment's page (segment layout gates all children)
  for (const f of walk(appDir).filter((f) => f.endsWith('layout.tsx'))) {
    const rel = toPosix(relative(ROOT, f));
    let href = '/' + rel.replace(/^src\/app\//, '').replace(/\/layout\.tsx$/, '');
    href = href.replace(/\/\([^)]+\)/g, '');
    if (href === '') href = '/';
    const body = readSafe(f);
    if (!body) continue;
    gates.push({ node: href, nodeType: 'layout', file: rel, publicPolicy: publicPolicyFor(href), ...detectGateFromBody(body, 'layout') });
  }
  // (d) middleware — parse matcher from `export const config = { matcher: [...] }`
  const mwPath = join(ROOT, 'src', 'middleware.ts');
  if (existsSync(mwPath)) {
    const body = readSafe(mwPath);
    if (body) {
      const matchers = [];
      const configMatch = /matcher\s*:\s*\[([^\]]+)\]/.exec(body);
      if (configMatch) {
        const inner = configMatch[1];
        for (const m of inner.matchAll(/['"]([^'"]+)['"]/g)) matchers.push(m[1]);
      }
      gates.push({
        node: 'src/middleware.ts', nodeType: 'middleware', file: 'src/middleware.ts',
        publicPolicy: null,
        matchers, ...detectGateFromBody(body, 'middleware'),
      });
    }
  }
  // (e) server actions — files with 'use server' directive at top
  // (repo currently has 0; scan anyway so future actions get picked up automatically)
  const srcDir = join(ROOT, 'src');
  for (const f of walk(srcDir).filter((f) => /\.(ts|tsx)$/.test(f))) {
    const body = readSafe(f);
    if (!body) continue;
    // 'use server' must be the FIRST directive of the file (top-of-file semantics)
    const firstNonEmpty = body.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
    if (/^['"]use server['"]/.test(firstNonEmpty.trim())) {
      const rel = toPosix(relative(ROOT, f));
      gates.push({ node: rel, nodeType: 'server-action', file: rel, publicPolicy: null, ...detectGateFromBody(body, 'server-action') });
    }
  }
  // K14-s1-hotfix2: deterministic sort (cross-platform walk order fix).
  gates.sort((a, b) => {
    const ka = `${a.nodeType}|${a.node}|${a.file}`;
    const kb = `${b.nodeType}|${b.node}|${b.file}`;
    return ka.localeCompare(kb);
  });
  return gates;
}

// ---------------- V1: scanEdges (import · http · db · event · boundary) ------------
// import: static `import ... from '...'` resolved to a file inside src/ or scripts/
// http:   literal '/api/...' in fetch/URL/string (LKCRM tự-reference).
//         K14-s3-FIX-1: KHÔNG upgrade '/api/lpp/*' thành boundary khi fromType
//         là LKCRM (script/lib/component/page/api) — đó là tự-reference, không
//         phải xuyên hệ. Boundary CHỈ được phát bởi scanLppBoundaryEdges.
// db:     `prisma.<modelCamelCase>.<method>` where model matches scanModels()
// event:  self-loop on cron routes (path startsWith src/app/api/cron/),
//         SSE routes (body has 'text/event-stream'), and webhook routes
//         (path startsWith src/app/api/webhooks/). External scheduler /
//         browser EventSource / external webhook-sender are OUT of the atlas
//         graph (§2.1 has no 'external' nodeType), so self-loop marks the
//         endpoint as an event receiver without inventing new node types.
// boundary: xuyên hệ LKCRM ↔ LPP; K14-s3-FIX-1 (D153): CHỈ phát bởi
//         scanLppBoundaryEdges (fromType='lpp-file'). Cạnh /api/lpp/* xuất phát
//         từ LKCRM src là tự-reference nội bộ (config, comment), giữ nhãn http.
function scanEdges(pages, apiRoutes, models) {
  const edges = [];
  const modelCamel = new Map(); // camelCase → PascalCase model name
  for (const m of models) modelCamel.set(m.name[0].toLowerCase() + m.name.slice(1), m.name);
  const apiPathSet = new Set(apiRoutes.map((r) => r.path));
  const cronPrefix = 'src/app/api/cron/';
  const webhookPrefix = 'src/app/api/webhooks/';

  const srcRoot = join(ROOT, 'src');
  const scriptsRoot = join(ROOT, 'scripts');
  const allSrcFiles = walk(srcRoot).filter((f) => /\.(ts|tsx|mjs|mts|js)$/.test(f));
  const allScriptFiles = walk(scriptsRoot).filter((f) => /\.(mjs|ts|js)$/.test(f));
  const files = [...allSrcFiles, ...allScriptFiles];

  // Build file-existence lookup for import resolution
  const existsCache = new Map();
  function fileExists(p) {
    if (existsCache.has(p)) return existsCache.get(p);
    const ok = existsSync(p);
    existsCache.set(p, ok);
    return ok;
  }
  function resolveImport(fromFile, spec) {
    // Skip bare imports (node_modules)
    if (!spec.startsWith('.') && !spec.startsWith('@/')) return null;
    let absBase;
    if (spec.startsWith('@/')) absBase = join(ROOT, 'src', spec.slice(2));
    else absBase = join(fromFile, '..', spec);
    const exts = ['.ts', '.tsx', '.mjs', '.mts', '.js', '.d.ts', '.d.mts'];
    for (const e of exts) if (fileExists(absBase + e)) return absBase + e;
    for (const e of exts) if (fileExists(join(absBase, 'index' + e))) return join(absBase, 'index' + e);
    return null;
  }

  const importRe = /^\s*import\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/;
  const importTypeRe = /^\s*import\s+type\b/;
  const httpRe = /['"`](\/api\/[a-zA-Z0-9_\-\/\[\]$]+)['"`]/g;
  const prismaRe = /prisma\.([a-z][a-zA-Z0-9_]*)\.([a-zA-Z]+)/g;

  const fromRelSrc = (abs) => toPosix(relative(ROOT, abs));

  for (const f of files) {
    const body = readSafe(f);
    if (!body) continue;
    const fromFileRel = fromRelSrc(f);
    const fromMapping = mapFileToNodeQuick(fromFileRel);
    if (!fromMapping) continue; // out of V3 scope — don't emit edges from it
    const { node: fromNode, nodeType: fromType } = fromMapping;

    // --- imports ---
    const lines = body.split(/\r?\n/);
    for (const line of lines) {
      const im = importRe.exec(line);
      if (!im) continue;
      const spec = im[1];
      const resolved = resolveImport(f, spec);
      if (!resolved) continue;
      const toRel = fromRelSrc(resolved);
      const toMapping = mapFileToNodeQuick(toRel);
      if (!toMapping) continue;
      const typeOnly = importTypeRe.test(line);
      const edge = {
        from: fromNode, fromType,
        to: toMapping.node, toType: toMapping.nodeType,
        kind: 'import',
      };
      if (typeOnly) edge.typeOnly = true;
      edges.push(edge);
    }

    // --- http (LKCRM→LKCRM) ---
    // K14-s3-FIX-1 (D153): cạnh có `fromType ∈ {script, lib, component, page, api}`
    // là LKCRM tự-reference (helper gọi endpoint nội bộ, config string, comment
    // giải thích) — KHÔNG được upgrade thành `boundary` khi target trùng
    // `/api/lpp/*`. `boundary` = **thực sự** xuyên hệ LKCRM↔LPP, và chỉ được phát
    // bởi `scanLppBoundaryEdges()` (fromType='lpp-file'). Hai ca giả sửa xong:
    //   · scripts/pandora-atlas.mjs → /api/lpp/       (comment scanner: nhãn đúng = http)
    //   · src/lib/sync-upsert.ts    → /api/lpp/sync   (config endpoint: nhãn đúng = http)
    // Hai ca đó vẫn hiển diện trong `edges` nhưng với `kind:'http'`, không bị mất.
    for (const m of body.matchAll(httpRe)) {
      const rawPath = m[1].replace(/\[([^\]]+)\]/g, '[$1]'); // keep dynamic segments literal
      // Match against known api routes; if not exact, match by dynamic pattern
      let matched = null;
      if (apiPathSet.has(rawPath)) matched = rawPath;
      else {
        // relaxed match: strip trailing slash and replace concrete param with [param]
        const stripped = rawPath.replace(/\/$/, '');
        if (apiPathSet.has(stripped)) matched = stripped;
      }
      edges.push({
        from: fromNode, fromType,
        to: matched || rawPath, toType: 'api',
        kind: 'http',
      });
    }

    // --- db (Prisma) ---
    for (const m of body.matchAll(prismaRe)) {
      const modelName = modelCamel.get(m[1]);
      if (!modelName) continue;
      edges.push({
        from: fromNode, fromType,
        to: modelName, toType: 'model',
        kind: 'db',
      });
    }
  }

  // --- boundary edges LPP → LKCRM (K14-s3 V3) ---
  // Emit AFTER regular edges, BEFORE dedup so the same tuple from both sides
  // collapses (safe because dedup key includes from|fromType which differs).
  for (const be of scanLppBoundaryEdges(apiPathSet)) edges.push(be);

  // --- event self-loops on cron / SSE / webhook route files ---
  // "event phải cài thật (grep điểm đăng ký cron/webhook/SSE/queue)" — proven
  // registration: ../docker-compose.yml sidecar hits /api/cron/reports and
  // /api/cron/anomaly-scan (measured). Full endpoint list per prefix + SSE
  // content-type detection. Emit as self-loop because external sender is not
  // an atlas node type (§2.1).
  // FIX-1 V2: carry `trigger` so "who kích hoạt" survives (cron ≠ webhook ≠ SSE
  // — different threat models). Precedence: cron (path) > webhook (path) > sse
  // (content-type). A route matched by two categories takes the first — this is
  // stable because path-prefix and content-type rarely overlap in this repo.
  for (const r of apiRoutes) {
    const rel = r.file;
    const isCron = rel.startsWith(cronPrefix);
    const isWebhook = rel.startsWith(webhookPrefix);
    const body = readSafe(join(ROOT, rel));
    const isSse = !!body && /text\/event-stream/.test(body);
    if (!isCron && !isWebhook && !isSse) continue;
    const trigger = isCron ? 'cron' : (isWebhook ? 'webhook' : 'sse');
    edges.push({ from: r.path, fromType: 'api', to: r.path, toType: 'api', kind: 'event', trigger });
  }

  // Deduplicate — the same import/http/db call may be counted twice if the
  // regex fires on the same line + a stray occurrence. Dedup on the tuple.
  // FIX-1 V2: include `trigger` in the dedup key so a single api path serving
  // both cron AND sse (unlikely but possible) yields two distinct event edges
  // rather than collapsing them.
  const seen = new Set();
  const out = [];
  for (const e of edges) {
    const k = `${e.from}|${e.fromType}|${e.to}|${e.toType}|${e.kind}|${e.typeOnly ? 1 : 0}|${e.trigger || ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  // K14-s1-hotfix2: deterministic sort so Windows walk order and Linux walk
  // order produce identical JSON.stringify (was: CI PARTIAL diff even after
  // stripping unreadable — walk order leak).
  out.sort((a, b) => {
    const ka = `${a.kind}|${a.from}|${a.fromType}|${a.to}|${a.toType}|${a.trigger || ''}|${a.typeOnly ? 1 : 0}`;
    const kb = `${b.kind}|${b.from}|${b.fromType}|${b.to}|${b.toType}|${b.trigger || ''}|${b.typeOnly ? 1 : 0}`;
    return ka.localeCompare(kb);
  });
  return out;
}

// K14-s3 V3 (D153): trace `boundary` chiều LPP→LKCRM. `scanEdges` chỉ trace
// chiều LKCRM→LPP (LKCRM src gọi '/api/lpp/*'); chiều ngược — extension gọi
// endpoint LKCRM — trước s3 KHÔNG scan ⇒ đồ thị boundary MÙ MỘT CHIỀU.
// Ranh giới nghiệp vụ quan trọng nhất giữa hai hệ mà máy chỉ nhìn được nửa.
//
// Deny-list RULE-1 (từ chối MỞ): `account-list.js` · `rpc-client.js` ·
// `direct-rpc.js` · `accounts-ui.js`. Grep basename để tránh chạm.
// Emit shape: cạnh `boundary` với `fromType: 'lpp-file'`, tách rõ với cạnh
// LKCRM→LPP hiện có (fromType lib/component/page/api). Dedup và sort chung
// với edges chính ở `scanEdges` cuối cùng.
const LPP_DENY_BASENAMES = new Set([
  'account-list.js', 'rpc-client.js', 'direct-rpc.js', 'accounts-ui.js',
]);
// Regex mở rộng: fetch('/api/lpp...' · fetch("/api/lpp..." · fetch(`/api/lpp...`
// XMLHttpRequest xhr.open(..., '/api/lpp...' · chrome.runtime.sendMessage với
// target hàng chứa 'lpp' (chỉ signal — grep string, không parse AST).
const LPP_API_STRING_RE = /['"`](\/api\/lpp\/[a-zA-Z0-9_\-\/\[\]$?=&.]+)['"`]/g;
const LPP_XHR_OPEN_RE = /xhr\.open\s*\([^)]*['"`](\/api\/lpp\/[a-zA-Z0-9_\-\/\[\]$?=&.]+)['"`]/g;
function scanLppBoundaryEdges(apiPathSet) {
  const dir = join(LPP_ROOT, 'src');
  if (!existsSync(dir)) return []; // scanLpp() already noted unreadable
  const files = walk(dir).filter((f) => /\.(js|mjs|ts)$/.test(f));
  const out = [];
  for (const f of files) {
    const rel = toPosix(relative(LPP_ROOT, f));
    const base = rel.slice(rel.lastIndexOf('/') + 1);
    if (LPP_DENY_BASENAMES.has(base)) continue; // deny-list: CẤM MỞ
    const body = readSafe(f);
    if (!body) continue;
    const seenPaths = new Set(); // per-file dedup: same endpoint mentioned twice
    // Strip trailing '?...' from matched paths so query variants collapse to
    // the same edge (endpoint identity is path, not query).
    function emit(pathRaw) {
      const path = pathRaw.replace(/\?.*$/, '');
      if (seenPaths.has(path)) return;
      seenPaths.add(path);
      // Prefer canonical registered endpoint when the raw matches; else keep raw
      // (an unregistered target is a signal on its own — leaves it for auditors).
      const to = apiPathSet.has(path) ? path : path;
      out.push({
        from: rel, fromType: 'lpp-file',
        to, toType: 'api',
        kind: 'boundary',
      });
    }
    for (const m of body.matchAll(LPP_API_STRING_RE)) emit(m[1]);
    for (const m of body.matchAll(LPP_XHR_OPEN_RE)) emit(m[1]);
  }
  return out;
}

// K14-s3 V4 (D153 · §T): totalLoad = Σ(cạnh × W) + Σ(cửa × G).
// Trọng số theo §T (bảng đóng, khai TẠI ĐÂY — cấm rải hằng lẻ):
//   Cửa: helper=1 · inline-nghi=2 · none=3
//   Cạnh: import cùng miền=1 · khác miền=2 (+1 nếu đích không có index.ts/client.ts)
//         db=3 · http=2 · event=1 · boundary=5
// Guard công thức=tổng recompute Σ ĐỘC LẬP trong test (không đọc atlas.totalLoad)
// và assert bằng — bệnh MASTER §T (report tách khỏi công thức, 1788 vs 3333) không
// được phép quay lại lần thứ hai.
const GATE_WEIGHTS = { helper: 1, 'inline-nghi': 2, none: 3 };
const EDGE_WEIGHTS_STATIC = { db: 3, http: 2, event: 1, boundary: 5 };

function domainOf(id, type) {
  // "cùng miền" cho imports: 3 tầng nhà chung của §5 CONTRACT (src/lib/<miền>/,
  // src/components/<miền>/, src/app/**). Chuẩn hoá theo THƯ MỤC (không nodeType)
  // để cạnh page→page cùng route group, lib→lib cùng miền, được nhận diện.
  if (type === 'lib' || type === 'component') {
    const parts = id.split('/');
    return parts.length >= 3 ? parts.slice(0, 3).join('/') : `unknown:${id}`;
  }
  if (type === 'page') {
    const segs = id.split('/').filter(Boolean);
    return `page:${segs[0] || '__root__'}`;
  }
  if (type === 'api') {
    const segs = id.split('/').filter(Boolean);
    if (segs[0] === 'api') return `api:${segs[1] || '__root__'}`;
    return `api:${segs[0] || '__root__'}`;
  }
  return `${type}:${id}`;
}

const _domainEntryCache = new Map();
function hasDomainEntry(target, targetType) {
  // "+1 nếu đích không có index.ts/client.ts" — chỉ áp cho lib/component
  // (miền có nhà chung khai được cửa vào); các nodeType khác coi như có.
  if (targetType !== 'lib' && targetType !== 'component') return true;
  const parts = target.split('/');
  if (parts.length < 3) return true;
  const dir = parts.slice(0, 3).join('/');
  if (_domainEntryCache.has(dir)) return _domainEntryCache.get(dir);
  const has = existsSync(join(ROOT, dir, 'index.ts'))
    || existsSync(join(ROOT, dir, 'index.tsx'))
    || existsSync(join(ROOT, dir, 'client.ts'))
    || existsSync(join(ROOT, dir, 'client.tsx'));
  _domainEntryCache.set(dir, has);
  return has;
}

function edgeWeight(e) {
  if (e.kind === 'import') {
    const same = domainOf(e.from, e.fromType) === domainOf(e.to, e.toType);
    if (same) return 1;
    return hasDomainEntry(e.to, e.toType) ? 2 : 3;
  }
  return EDGE_WEIGHTS_STATIC[e.kind] || 0;
}

function computeTotalLoad(edges, gates) {
  let edge = 0, gate = 0;
  for (const e of edges) edge += edgeWeight(e);
  for (const g of gates) gate += GATE_WEIGHTS[g.gateStyle] || 0;
  return { edge, gate, total: edge + gate };
}

// Quick mapping used by scanEdges — needs pageHrefByFile from scanPages.
// Built lazily in main() and shared with scanExtraMapping.
let __pageHrefByFile = null;
function mapFileToNodeQuick(relPosix) {
  return mapFileToNode(relPosix, __pageHrefByFile || new Map());
}

// ---------------- V3: enumerate every extra file + apply rule → mapping[] ---------
function scanExtraMapping() {
  const results = [];
  const unmapped = [];
  const scope = [];
  // src/app/** (except api/)
  const appDir = join(ROOT, 'src', 'app');
  for (const f of walk(appDir).filter((f) => /\.(ts|tsx|mjs|mts)$/.test(f))) {
    const rel = toPosix(relative(ROOT, f));
    if (rel.startsWith('src/app/api/')) continue;
    scope.push(rel);
  }
  // src/lib/**
  const libDir = join(ROOT, 'src', 'lib');
  for (const f of walk(libDir).filter((f) => /\.(ts|tsx|mjs|mts)$/.test(f))) {
    scope.push(toPosix(relative(ROOT, f)));
  }
  // src/components/**
  const compDir = join(ROOT, 'src', 'components');
  for (const f of walk(compDir).filter((f) => /\.(ts|tsx|mjs|mts)$/.test(f))) {
    scope.push(toPosix(relative(ROOT, f)));
  }
  // scripts/
  const scriptsDir = join(ROOT, 'scripts');
  for (const f of walk(scriptsDir).filter((f) => /\.(mjs|ts|js)$/.test(f))) {
    scope.push(toPosix(relative(ROOT, f)));
  }
  // src/middleware.ts
  if (existsSync(join(ROOT, 'src', 'middleware.ts'))) scope.push('src/middleware.ts');

  for (const rel of scope) {
    const m = mapFileToNodeQuick(rel);
    if (!m) unmapped.push(rel);
    else results.push({ file: rel, ...m });
  }
  // K14-s1-hotfix2: deterministic sort (cross-platform walk order fix).
  results.sort((a, b) => a.file.localeCompare(b.file));
  unmapped.sort((a, b) => a.localeCompare(b));
  return { mapping: results, unmappedSources: unmapped, scannedCount: scope.length };
}

// ================================================================
// K14-s2 (D153) — DUPLICATES + RULE TABLE + EVIDENCE VALIDATOR
// ================================================================
// V1 · duplicates[] — bản chép KHÔNG phát ra cạnh nào ⇒ đồ thị import mù với
// DRY-copy. Hai lớp, ghi cả hai; V3 gắn ruleRef `<rule-id>@<since>` cho mỗi
// hit. Baseline (V2) ăn `dedupeId` ổn định của mỗi hit.
//
// N chọn = 20 (đo đường cong 8→12→20→30):
//   N=8  → 725 cụm  · nhiễu boilerplate + import
//   N=12 → 294 cụm  · vẫn nhiều JSX fragment nhiễu
//   N=20 →  61 cụm  · dùng được cho người đọc (widget · formatter · block)
//   N=30 →   6 cụm  · quá mù
// Ghi vào HẰNG CÓ TÊN (FIX-4 luật 8g "một hằng, một nghĩa") — không rải số.
const DUPLICATE_MIN_BLOCK_LINES = 20;

// V3 · Bảng luật thường trực có thể so mẫu bằng máy. Mỗi luật một `id` + `since`;
// mỗi 🟧 hit ghi `ruleRef: '<id>@<since>'`. CLOSED whitelist — thêm luật mới =
// thêm dòng ở đây (D-decision), CẤM tự sinh ruleRef ngoài bảng.
// MÁY được gắn ruleRef bằng SO MẪU (tra cứu sự thật); suy diễn "cửa này đáng
// lẽ phải có khoá gì" là phán đoán, thuộc về người (§3, D152d).
const RULES = {
  'R-DUP-SYMBOL': {
    // BUMPED 2026-08-20 (FIX-1 · MASTER 8g re-do): v1 (since=2026-08-19) chỉ bắt
    // `export`; ca chứng minh `stripComments` (53 bản chép) là top-level function
    // KHÔNG export ⇒ v1 mù. v2 nới sang top-level function/class/const bất kể
    // export. Bump `since` ⇒ RULE SET đổi ⇒ baseline được RE-CREATE (không áp
    // "chỉ được co" cho lần chuyển phiên bản); từ commit này trở đi guard V2-M3/M4
    // giữ nguyên hiệu lực trên baseline v2.
    id: 'R-DUP-SYMBOL',
    since: '2026-08-20',
    description: 'cùng tên định nghĩa top-level ở ≥2 file (function/class/const, có/không export)',
  },
  'R-DUP-BLOCK': {
    id: 'R-DUP-BLOCK',
    since: '2026-08-19',
    description: `khối ≥${DUPLICATE_MIN_BLOCK_LINES} dòng trùng hash (chuẩn hoá whitespace + bỏ comment)`,
  },
};
const RULE_REFS = new Set(Object.values(RULES).map((r) => `${r.id}@${r.since}`));

function ruleRefOf(ruleId) {
  const r = RULES[ruleId];
  if (!r) throw new Error(`[K14-s2] unknown ruleId '${ruleId}' — must be added to RULES table (D-decision)`);
  return `${r.id}@${r.since}`;
}

// V1a · normalize for block matching: strip comments (block + line), collapse
// whitespace, drop blank lines. Preserve original 1-indexed line numbers so
// dupe locations remain grep-able.
function normalizeForDup(text) {
  let out = text.replace(/\/\*[\s\S]*?\*\//g, '');
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (_m, p) => p);
  const lines = out.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim());
  const result = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]) result.push({ line: lines[i], orig: i + 1 });
  }
  return result;
}

// V1a · filter: skip windows made entirely of import/export-re-export lines.
// Prompt guard: "0 cụm nào chỉ gồm import block (nhiễu tầm thường)".
function isImportOnlyWindow(slice) {
  for (const s of slice) {
    if (!/^(import\s|from\s|export\s+(?:type\s+)?\{|export\s+\*)/.test(s.line)) return false;
  }
  return true;
}

// V1a · duplicate block detection (kind='block'). One entry per unique hash;
// dedupeId = `block:<hash>` is stable across runs given same normalized content.
function findDuplicateBlocks(fileTexts, N) {
  const hashes = new Map();
  for (const { path, text } of fileTexts) {
    const norm = normalizeForDup(text);
    if (norm.length < N) continue;
    for (let i = 0; i <= norm.length - N; i++) {
      const slice = norm.slice(i, i + N);
      if (isImportOnlyWindow(slice)) continue;
      const joined = slice.map((s) => s.line).join('\n');
      const h = createHash('sha256').update(joined).digest('hex').slice(0, 16);
      if (!hashes.has(h)) hashes.set(h, { locs: [], preview: slice[0].line.slice(0, 80) });
      hashes.get(h).locs.push({ file: path, startLine: slice[0].orig, endLine: slice[slice.length - 1].orig });
    }
  }
  const out = [];
  for (const [hash, { locs, preview }] of hashes.entries()) {
    if (locs.length < 2) continue;
    locs.sort((a, b) => a.file.localeCompare(b.file) || a.startLine - b.startLine);
    out.push({
      kind: 'block',
      dedupeId: `block:${hash}`,
      hash,
      size: N,
      count: locs.length,
      preview,
      locations: locs,
      ruleRef: ruleRefOf('R-DUP-BLOCK'),
    });
  }
  // Deterministic sort: cross-platform walk order + hash → localeCompare tuple.
  out.sort((a, b) => a.hash.localeCompare(b.hash));
  return out;
}

// V1b · duplicate symbol detection (kind='symbol').
// FIX-1 (D153 · MASTER 2026-08-20): NỚI từ "export only" sang TOP-LEVEL
// function/class/const bất kể export. Lý do: `stripComments` (ca chứng minh
// trong prompt s2 — 53 bản chép) là top-level function không export ⇒ export-only
// detector mù hoàn toàn. Sau nới: stripComments xuất hiện ×53 trong output.
// Đánh đổi: tổng cluster phình 32→336 (boilerplate ok/bad/assert × 80+ mỗi cái).
// MASTER cấm lọc làm rơi ca gốc ⇒ chấp nhận nhiễu.
//
// 3 regex TOP-LEVEL (start-of-line, có thể có `export`/`export default`) —
// KHÔNG match indent (tránh nested closures giả).
const TOP_LEVEL_FN_RE = /^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/;
const TOP_LEVEL_CLASS_RE = /^(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][\w$]*)/;
// Const/let/var must have `=` and something value-ish after (not just a type
// decl on interface) — filter out `let foo: Type;` variable declarations that
// have no runtime binding.
const TOP_LEVEL_CONST_RE = /^(?:export\s+(?:default\s+)?)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\(|function|async|\{|\[|[A-Za-z_$])/;
const SYMBOL_REGEXES = [TOP_LEVEL_FN_RE, TOP_LEVEL_CLASS_RE, TOP_LEVEL_CONST_RE];
// Framework-owned names: legit per-file (Next.js route/page magic exports),
// not real dupes. Includes Next.js segment-config keys measured at HEAD.
const FRAMEWORK_OWNED_NAMES = new Set([
  'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS',
  'default', 'config', 'metadata', 'generateMetadata', 'generateStaticParams',
  'runtime', 'dynamic', 'maxDuration', 'revalidate', 'fetchCache',
  'preferredRegion', 'dynamicParams',
]);
// Sidecar pattern §5 playbook: <name>.mjs + <name>.d.mts in same dir is the
// SANCTIONED way to give a .mjs typed helpers. Exports sharing a name across
// that pair are correct, not a duplication violation. Filter them out at the
// symbol-dupe stage.
function isSidecarPair(locations) {
  if (locations.length !== 2) return false;
  const [a, b] = locations;
  const dirA = a.file.slice(0, a.file.lastIndexOf('/'));
  const dirB = b.file.slice(0, b.file.lastIndexOf('/'));
  if (dirA !== dirB) return false;
  const baseA = a.file.slice(a.file.lastIndexOf('/') + 1).replace(/\.(d\.mts|mjs)$/, '');
  const baseB = b.file.slice(b.file.lastIndexOf('/') + 1).replace(/\.(d\.mts|mjs)$/, '');
  if (baseA !== baseB) return false;
  const extA = a.file.match(/\.(d\.mts|mjs)$/);
  const extB = b.file.match(/\.(d\.mts|mjs)$/);
  if (!extA || !extB) return false;
  return extA[1] !== extB[1]; // one .mjs, one .d.mts
}
function findDuplicateSymbols(fileTexts) {
  const byName = new Map();
  for (const { path, text } of fileTexts) {
    // K14z-α (D156c phương án B · 19/08): test files are a DIFFERENT class of
    // file — top-level assertion setup vars (`const assert = ...`, `const ROOT
    // = ...`) are not "duplicated function bodies" and workaround IIFE-wrapping
    // was a coping mechanism, not a mechanism (luật 11). Skip tests/ from
    // SYMBOL detector only (findDuplicateBlocks below still scans them — a
    // copy-pasted function body between two test files is still a real
    // violation, exactly what stripComments-53 caught).
    // Two prefixes required (luật 8i): workspace-root `tests/` and in-repo
    // `lucky-crm/tests/`. Both live in the monorepo and both feed fileTexts.
    if (path.startsWith('tests/') || path.startsWith('lucky-crm/tests/')) continue;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      for (const re of SYMBOL_REGEXES) {
        const m = re.exec(lines[i]);
        if (!m) continue;
        const name = m[1];
        if (FRAMEWORK_OWNED_NAMES.has(name)) break;
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push({ file: path, line: i + 1 });
        break; // one match per line — first regex wins
      }
    }
  }
  const out = [];
  for (const [name, locs] of byName.entries()) {
    // Only care about ≥2 DIFFERENT files (same file re-declaring same name is
    // usually a shim/re-export and would be caught by import graph instead).
    const uniqFiles = new Set(locs.map((l) => l.file));
    if (uniqFiles.size < 2) continue;
    locs.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    // Skip the sidecar pair pattern (.mjs + .d.mts) — sanctioned by §5.
    const distinctFileLocs = [...uniqFiles].map((f) => locs.find((l) => l.file === f));
    if (isSidecarPair(distinctFileLocs)) continue;
    out.push({
      kind: 'symbol',
      dedupeId: `symbol:${name}`,
      name,
      count: locs.length,
      locations: locs,
      ruleRef: ruleRefOf('R-DUP-SYMBOL'),
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

// V1 · scanDuplicates — scope src/, scripts/, tests/. Returns two SORTED arrays
// keyed by stable dedupeId so BASELINE RATCHET (V2) can compare set membership.
function scanDuplicates() {
  const fileTexts = [];
  for (const rootRel of ['src', 'scripts', 'tests']) {
    const dir = join(ROOT, rootRel);
    for (const f of walk(dir).filter((f) => /\.(ts|tsx|mjs|mts|js)$/.test(f))) {
      // Skip snapshot outputs (they're generated, not authored)
      if (f.includes(`${sep}__snapshots__${sep}`)) continue;
      const rel = toPosix(relative(ROOT, f));
      const text = readSafe(f);
      if (!text) continue;
      fileTexts.push({ path: rel, text });
    }
  }
  const symbols = findDuplicateSymbols(fileTexts);
  const blocks = findDuplicateBlocks(fileTexts, DUPLICATE_MIN_BLOCK_LINES);
  return { symbols, blocks };
}

// V4 · validate evidence: for every gate.evidence entry `<kind>:<token>@<line>`
// and every gate.inlineSignals `{signal, line}`, open the gate's file and grep
// the token in ±2 lines around `line`. Miss ⇒ evidenceErrors[] (§8.6: bằng
// chứng KHÔNG kiểm được còn tệ hơn không có; bịa số dòng là bệnh nền LLM).
const EVIDENCE_TOKEN_RE = /^(helper|inline):([^@]+)@(\d+)$/;
function validateEvidence(gates) {
  const errors = [];
  const fileCache = new Map();
  function getLines(relFile) {
    if (fileCache.has(relFile)) return fileCache.get(relFile);
    const abs = join(ROOT, relFile);
    if (!existsSync(abs)) { fileCache.set(relFile, null); return null; }
    const text = readSafe(abs);
    const lines = text.split(/\r?\n/);
    fileCache.set(relFile, lines);
    return lines;
  }
  function hitsInWindow(lines, lineNum, token) {
    const lo = Math.max(1, lineNum - 2);
    const hi = Math.min(lines.length, lineNum + 2);
    // Case-insensitive because scanner regex for 'authorization' is /i.
    const needle = token.toLowerCase();
    for (let i = lo; i <= hi; i++) {
      const l = lines[i - 1];
      if (l && l.toLowerCase().includes(needle)) return { hit: true, window: [lo, hi] };
    }
    return { hit: false, window: [lo, hi] };
  }
  for (const g of gates) {
    const lines = getLines(g.file);
    if (!lines) {
      // File missing entirely — evidence uncheckable
      for (const e of (g.evidence || [])) {
        errors.push({ node: g.node, file: g.file, kind: 'FILE_MISSING', evidence: e });
      }
      continue;
    }
    for (const e of (g.evidence || [])) {
      const m = EVIDENCE_TOKEN_RE.exec(e);
      if (!m) { errors.push({ node: g.node, file: g.file, kind: 'MALFORMED', evidence: e }); continue; }
      const kind = m[1];
      const token = m[2];
      const line = parseInt(m[3], 10);
      // K14-s3: inline evidence for signals whose key is REGEX-derived (not a
      // literal token) must be validated by re-testing the pattern's own regex.
      const inlinePattern = kind === 'inline' ? INLINE_SIGNAL_PATTERNS.find((p) => p.key === token) : null;
      const useRe = inlinePattern && (token === 'secret-header-check' || token === 'page-redirect-gate');
      let hit = false, window;
      if (useRe) {
        const lo = Math.max(1, line - 2);
        const hi = Math.min(lines.length, line + 2);
        window = [lo, hi];
        for (let i = lo; i <= hi; i++) {
          if (lines[i - 1] && inlinePattern.re.test(lines[i - 1])) { hit = true; break; }
        }
      } else {
        const r = hitsInWindow(lines, line, token);
        hit = r.hit; window = r.window;
      }
      if (!hit) errors.push({ node: g.node, file: g.file, kind: 'TOKEN_NOT_FOUND', evidence: e, checkedLines: window });
    }
    for (const s of (g.inlineSignals || [])) {
      // K14-s3 (D153): new patterns (secret-header-check, page-redirect-gate)
      // encode themselves via regex, not literal substring — validator must
      // re-test the pattern's own regex on the ±2 window (fall back to legacy
      // substring for signals whose key IS the literal token).
      const pat = INLINE_SIGNAL_PATTERNS.find((p) => p.key === s.signal);
      const useRe = pat && (pat.key === 'secret-header-check' || pat.key === 'page-redirect-gate');
      let hit = false, window;
      if (useRe) {
        const lo = Math.max(1, s.line - 2);
        const hi = Math.min(lines.length, s.line + 2);
        window = [lo, hi];
        for (let i = lo; i <= hi; i++) {
          if (lines[i - 1] && pat.re.test(lines[i - 1])) { hit = true; break; }
        }
      } else {
        const r = hitsInWindow(lines, s.line, s.signal);
        hit = r.hit; window = r.window;
      }
      if (!hit) errors.push({ node: g.node, file: g.file, kind: 'INLINE_TOKEN_NOT_FOUND', signal: s.signal, line: s.line, checkedLines: window });
    }
  }
  // Deterministic sort — tuple order stable cross-platform.
  errors.sort((a, b) => {
    const ka = `${a.node || ''}|${a.file || ''}|${a.kind}|${a.evidence || a.signal || ''}|${a.line || ''}`;
    const kb = `${b.node || ''}|${b.file || ''}|${b.kind}|${b.evidence || b.signal || ''}|${b.line || ''}`;
    return ka.localeCompare(kb);
  });
  return errors;
}

// ---------------- NDJSON emit ----------------
function writeNdjson(pathOut, items) {
  const lines = items.map((it) => JSON.stringify(it)).join('\n');
  writeFileSync(pathOut, lines + (lines ? '\n' : ''));
}

// ---------------- main ----------------
// Rule 13 guard: thiếu source dir → fail loud, KHÔNG ghi file. Trước đây script
// `return []` lặng khi thiếu thư mục — build trong Docker (context: ./lucky-crm)
// vẫn "PASS" và ghi đè atlas tốt bằng bản rỗng. Bây giờ vỡ to.
function assertSourcesExist() {
  const missing = [];
  if (!existsSync(LPP_ROOT)) missing.push(toPosix(relative(ROOT, LPP_ROOT)) + ' (lucky-player-ext)');
  if (!existsSync(DOCS_DIR)) missing.push(toPosix(relative(ROOT, DOCS_DIR)) + ' (docs/pandora)');
  if (missing.length === 0) return;

  if (ALLOW_MISSING) {
    console.warn('[pandora-atlas] --allow-missing set; source dirs missing:', missing.join(', '));
    return;
  }
  console.error('');
  console.error('[pandora-atlas] FATAL — source directory missing:');
  for (const m of missing) console.error('  · ' + m);
  console.error('');
  console.error('Atlas needs the full monorepo (lucky-crm + lucky-player-ext + docs/) present.');
  console.error('If you are running inside Docker build (context: ./lucky-crm), STOP — you should');
  console.error('  NOT be regenerating atlas here. Atlas is committed at src/lib/pandora/atlas.generated.json');
  console.error('  and the build reads it as-is. Regenerate on dev machine or CI runner instead.');
  console.error('If you truly want to run with empty sections, pass --allow-missing (WILL OVERWRITE atlas).');
  console.error('');
  process.exit(1);
}

function main() {
  assertSourcesExist();
  const pages = scanPages();
  const apiRoutes = scanApiRoutes();
  const models = scanModels();
  const navItems = scanNav();
  const libs = scanLibs();
  const lpp = scanLpp();
  const lppColumns = scanLppColumns();
  const cards = scanCards();
  const drift = detectDrift({ pages, apiRoutes, navItems, cards, lppColumns });

  // K14-s1: build pageHrefByFile once for scanEdges / scanExtraMapping.
  __pageHrefByFile = new Map(pages.map((p) => [p.file, p.href]));

  const edges = scanEdges(pages, apiRoutes, models);
  const gates = scanGates();
  const extraMap = scanExtraMapping();

  // K14-s2: V1 duplicates, V4 evidence validator (V2 baseline lives in a
  // separate script that reads this file's `duplicates`).
  const duplicates = scanDuplicates();
  const evidenceErrors = validateEvidence(gates);

  // K14-s3 V4: totalLoad tính TRÊN chính edges + gates vừa sinh, sau khi
  // scanLppBoundaryEdges đã bơm cạnh LPP→LKCRM và scanGates đã đóng gói
  // publicPolicy. Guard so BẰNG bằng test độc lập.
  const totalLoad = computeTotalLoad(edges, gates);
  // K14-s3-FIX-1 V2 (D154): giao 2 thư mục plans/_playbook/ theo basename.
  const playbookBasenameConflict = scanPlaybookBasenameConflict();

  // K14-s1 V5 (§8.2): independent counters. `scanned` = files the mapper walked;
  // `unreadable` = anything that hit readSafe fail OR a missing source directory
  // (noteUnreadable()); `found` = the source-of-truth count the guard tests
  // against by walking dirs itself.
  const unreadable = [...UNREADABLE_SET].sort();

  const out = {
    // Deterministic: use commit time + short SHA. Wall-clock `new Date()` would
    // change every run and defeat the CI freshness gate (Rule 13 companion).
    generatedAt: commitTime(),
    gitSha: gitSha(),
    counts: {
      pages: pages.length,
      apiRoutes: apiRoutes.length,
      models: models.length,
      libs: libs.length,
      navItems: navItems.length,
      lppFiles: lpp.files.length,
      lppBackground: lpp.bg,
      lppLibs: lpp.libs,
      lppParsers: lpp.parsers,
      lppColumns: lppColumns.length,
      cards: cards.length,
      drift: drift.length,
      // K14-s1 additive counters (V6: no reshape of existing keys):
      edges: edges.length,
      gates: gates.length,
      unmappedSources: extraMap.unmappedSources.length,
      // K14-s2 additive counters (không reshape · không chạm key cũ):
      duplicateSymbols: duplicates.symbols.length,
      duplicateBlocks: duplicates.blocks.length,
      duplicateBlockMinLines: DUPLICATE_MIN_BLOCK_LINES,
      evidenceErrors: evidenceErrors.length,
      // K14-s3 additive counters:
      totalLoadEdge: totalLoad.edge,
      totalLoadGate: totalLoad.gate,
      totalLoadTotal: totalLoad.total,
      // K14-s3-FIX-1 (D154):
      playbookBasenameConflict: playbookBasenameConflict.length,
      // (§8.2 · V5) mapping mẫu số ĐỘC LẬP: `found` here is what the scanner
      // TRIED to map (all files under the V3 scope). The guard walks the same
      // dirs independently and asserts count(guard-walk) === counts.found;
      // any glob narrowing that shrinks `found` fails the guard (§8.2 mechanics).
      found: extraMap.scannedCount,
      scanned: extraMap.scannedCount,
      unreadable: unreadable.length,
    },
    pages,
    apiRoutes,
    models,
    navItems,
    libs,
    lppFiles: lpp.files,
    lppColumns,
    cards,
    drift,
    // NEW keys (V6 additive, D148f "khai bổ sung"):
    edges,
    gates,
    mapping: extraMap.mapping,
    unmappedSources: extraMap.unmappedSources,
    unreadable,
    // K14-s2 additive top-level keys:
    duplicates,
    evidenceErrors,
    rules: Object.values(RULES).map((r) => ({ ...r })),
    // K14-s3 additive top-level key: totalLoad tách theo edge/gate/total để
    // recompute độc lập ở test kiểm được từng vế, không chỉ tổng.
    totalLoad,
    // K14-s3-FIX-1 (D154): basename overlap của 2 thư mục plans/_playbook/.
    // Phải rỗng — cấu hình máy KHÔNG trùng tên tài liệu người.
    playbookBasenameConflict,
  };

  writeFileSync(OUT, JSON.stringify(out, null, 2));

  // V4: NDJSON (one edge/gate per line), same output dir as the main JSON.
  const outDir = OUT.slice(0, OUT.lastIndexOf(sep));
  writeNdjson(join(outDir, 'atlas-edges.ndjson'), edges);
  writeNdjson(join(outDir, 'atlas-gates.ndjson'), gates);

  const summary = {
    ...out.counts,
    driftByType: drift.reduce((acc, d) => { acc[d.type] = (acc[d.type] || 0) + 1; return acc; }, {}),
    edgesByKind: edges.reduce((acc, e) => { acc[e.kind] = (acc[e.kind] || 0) + 1; return acc; }, {}),
    gatesByStyle: gates.reduce((acc, g) => { acc[g.gateStyle] = (acc[g.gateStyle] || 0) + 1; return acc; }, {}),
  };
  console.log('[pandora-atlas] wrote', toPosix(relative(ROOT, OUT)));
  console.log('[pandora-atlas] wrote', toPosix(relative(ROOT, join(outDir, 'atlas-edges.ndjson'))));
  console.log('[pandora-atlas] wrote', toPosix(relative(ROOT, join(outDir, 'atlas-gates.ndjson'))));
  console.log('[pandora-atlas] summary:', JSON.stringify(summary));
}

main();
