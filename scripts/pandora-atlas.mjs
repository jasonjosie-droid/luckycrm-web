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

// ---------------- helpers ----------------
function sha8(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 8);
}
function toPosix(p) { return p.split(sep).join('/'); }
function readSafe(f) { try { return readFileSync(f, 'utf8'); } catch { return ''; } }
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
        systemOnly: /systemOnly\s*:\s*true/.test(rest),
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
  if (!existsSync(dir)) return { files: [], bg: 0, libs: 0, parsers: 0 };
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
    // Reading updatedAt from git would be nicer, but fs mtime is enough for STALE_CARD.
    let updatedAt = null;
    try { updatedAt = statSync(p).mtime.toISOString(); } catch {}
    out.push({
      id,
      file: toPosix(relative(join(ROOT, '..'), p)),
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
  };

  writeFileSync(OUT, JSON.stringify(out, null, 2));
  const summary = {
    ...out.counts,
    driftByType: drift.reduce((acc, d) => { acc[d.type] = (acc[d.type] || 0) + 1; return acc; }, {}),
  };
  console.log('[pandora-atlas] wrote', toPosix(relative(ROOT, OUT)));
  console.log('[pandora-atlas] summary:', JSON.stringify(summary));
}

main();
