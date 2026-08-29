#!/usr/bin/env node
// K7-CRUD-AUDIT · audit-only script · kỳ 20260829-lkcrm-v2
// Reads src/app/(dash), src/components/shell/nav-data.ts, src/app/api
// Emits markdown gap table + JSON summary. NO src/ mutation.
// D315 discipline: measures every enumerated item from fs.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';

const REPO_ROOT = process.cwd();
const DASH_ROOT = join(REPO_ROOT, 'src', 'app', '(dash)');
const NAV_FILE  = join(REPO_ROOT, 'src', 'components', 'shell', 'nav-data.ts');
const API_ROOT  = join(REPO_ROOT, 'src', 'app', 'api');
const COMP_ROOT = join(REPO_ROOT, 'src', 'components');

// GLOSSARY §5 BẤT BIẾN — audit surfaces gaps but proposes NO fix (Lối B PAYROLL-EXEMPT).
const DENY_ROUTES = [
  { re: /^\/payroll(\/|$)/,  label: 'payroll.*' },
];

const TOMBSTONE_TEXT = [
  /trang bia mộ/i,
  /route cũ thành bia mộ/i,
  /\btombstone\b/i,
  /Removed in IA v2/i,
];

// READ-ONLY-BY-DESIGN hints: surface classes that never write.
const READ_ONLY_HINTS = [
  /^\/dashboard(\/|$)/,
  /^\/analytics-hub(\/|$)/,
  /^\/leaderboard(\/|$)/,
  /^\/kpi(\/|$)/,
  /^\/reports(\/|$)/,
  /^\/audit-log(\/|$)/,
  /^\/employees\/activity(\/|$)/,
  /^\/employees\/leaderboard(\/|$)/,
  /^\/employees\/tasks(\/|$)/,           // Analytics Hub · Phase C nested view · read-only tasks list
  /^\/help(\/|$)/,
  /^\/extension-guide(\/|$)/,
  /^\/settings\/pandora(\/|$)/,
  /^\/settings\/debug-playbook(\/|$)/,
  /^\/settings\/founder-powers(\/|$)/,   // read-view of grants (writes elsewhere)
  /^\/security(\/|$)/,
  /^\/backups(\/|$)/,                    // trigger only, not CRUD entity
  /^\/notifications(\/|$)/,
  /^\/gamification(\/|$)/,
  /^\/traffic-analysis(\/|$)/,
  /^\/cid-risk(\/|$)/,
  /^\/spy-hub(\/|$)/,
  /^\/ads-scanner(\/|$)/,
  /^\/anomalies(\/|$)/,                  // tombstone anyway
  /^\/profile-review(\/|$)/,             // action buttons yes, but not CRUD entity form
];

function walk(root, pred, out = []) {
  let entries;
  try { entries = readdirSync(root); } catch { return out; }
  for (const entry of entries) {
    const full = join(root, entry);
    let stat;
    try { stat = statSync(full); } catch { continue; }
    if (stat.isDirectory()) walk(full, pred, out);
    else if (pred(entry, full)) out.push(full);
  }
  return out;
}

// Route path from file: strip src/app/(dash) prefix, /page.tsx suffix.
// Route groups (foo) are stripped (Next.js semantic).
function fileToRoute(file) {
  const rel = relative(DASH_ROOT, file).split(sep).join('/');
  const withoutPage = rel.replace(/\/?page\.tsx$/, '');
  const segments = withoutPage.split('/').filter(s => s && !(s.startsWith('(') && s.endsWith(')')));
  return '/' + segments.join('/');
}

function extractNavHrefs(navFile) {
  const src = readFileSync(navFile, 'utf8');
  const hrefs = new Set();
  const re = /href:\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src))) hrefs.add(m[1]);
  return hrefs;
}

function findApiWriteRoutes(root) {
  const files = walk(root, e => e === 'route.ts' || e === 'route.tsx');
  const writers = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    if (/prisma\.\w+\.(create|update|delete|upsert|createMany|updateMany|deleteMany)/.test(src)) {
      writers.push(f);
    }
  }
  return writers;
}

function findFormComponents() {
  const paths = walk(DASH_ROOT, e => /Form.*\.tsx?$/i.test(e) || /Modal\.tsx?$/i.test(e) && /Form/i.test(e));
  const compPaths = walk(COMP_ROOT, e => /Form.*\.tsx?$/i.test(e) || (/Modal\.tsx?$/i.test(e) && /Form/i.test(e)));
  return [...paths, ...compPaths];
}

function apiSegmentOfRoute(routePath) {
  // /affiliate-offers/... → 'affiliate-offers'; /settings/foo → 'settings'
  const seg = routePath.split('/').filter(Boolean)[0];
  return seg || '';
}

function isDeny(routePath) {
  return DENY_ROUTES.find(({ re }) => re.test(routePath)) || null;
}

function classifyRoute(routePath, file, navHrefs, allRoutes) {
  if (navHrefs.has(routePath)) return { cls: 'LINKED', reason: 'direct href in nav-data.ts' };

  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const nonComment = lines.filter(l => l.trim() && !l.trim().startsWith('//') && !l.trim().startsWith('/*') && !l.trim().startsWith('*'));
  const bodyChars = src.length;

  for (const re of TOMBSTONE_TEXT) {
    if (re.test(src)) return { cls: 'ORPHAN-TOMBSTONE', reason: 'tombstone marker in source' };
  }

  // Redirect-only stub tombstone: <=30 non-comment lines AND redirect(...) call
  // AND no JSX tag anywhere (distinguishes real pages with permission-redirect guards
  // like /affiliate-offers/new — STAFF→/limbo redirect but returns real <NewOfferForm/>).
  // FIX-1 (30/08): threshold raised 20 → 30 to catch /campaigns/overview (23
  // non-comment lines · LegacyCockpitRedirect · D19/K2b legacy compat). JSX-absence
  // guard added to prevent false-positive on /affiliate-offers/new (27 lines · has
  // <header>/<h1>/<NewOfferForm> — REAL page with STAFF redirect guard).
  const hasRedirect = /\bredirect\s*\(\s*['"`]/.test(src);
  const hasNotFound = /\bnotFound\s*\(\s*\)/.test(src);
  // JSX tag: lowercase intrinsic (<div, <h1, <a>) or CamelCase component (<Foo).
  // Strip line + block comments first — /campaigns/overview header has doc examples
  // like `?r=<r>` that would false-positive the JSX check otherwise.
  const srcNoComment = src
    .replace(/\/\*[\s\S]*?\*\//g, '')     // block comments
    .replace(/^\s*\/\/.*$/gm, '')          // whole-line // comments
    .replace(/\s\/\/.*$/gm, '');           // trailing // comments
  const hasJsxTag = /<(?:[a-z][a-z0-9]*[\s/>]|[A-Z][a-zA-Z0-9]+[\s/>])/.test(srcNoComment);
  if (hasRedirect && nonComment.length <= 30 && !hasJsxTag) {
    return { cls: 'ORPHAN-TOMBSTONE', reason: `redirect-only stub (${nonComment.length} code lines · no JSX)` };
  }

  // Dynamic segment [id]/[cid] → intentional (parent list route displays these)
  if (/\[[^\]]+\]/.test(routePath)) {
    const parent = routePath.replace(/\/\[[^\]]+\].*$/, '');
    return { cls: 'ORPHAN-INTENTIONAL', reason: `dynamic detail route under ${parent || '/'}` };
  }

  // /new /edit sub-routes → conventional intentional
  const segments = routePath.split('/').filter(Boolean);
  const last = segments[segments.length - 1];
  if (['new', 'edit'].includes(last)) {
    const parent = '/' + segments.slice(0, -1).join('/');
    return { cls: 'ORPHAN-INTENTIONAL', reason: `${last} conventional under ${parent}` };
  }

  // Sub-page under a nav-linked parent → intentional (analytics-hub sub-pages etc)
  for (let i = segments.length - 1; i > 0; i--) {
    const parent = '/' + segments.slice(0, i).join('/');
    if (navHrefs.has(parent)) {
      return { cls: 'ORPHAN-INTENTIONAL', reason: `sub-page under nav ${parent}` };
    }
  }

  // notFound() as the default fallback → permission-gated visibility (intentional hide-if-not-allowed)
  // Only if page is short AND has notFound (not full page with notFound in one branch)
  if (hasNotFound && nonComment.length <= 20) {
    return { cls: 'ORPHAN-INTENTIONAL', reason: 'notFound() short stub · permission-gated visibility' };
  }

  return { cls: 'ORPHAN-ALIVE', reason: `route file exists (${nonComment.length} code lines) · no nav link · no tombstone marker` };
}

function classifyCrud(routePath, file, apiWriteFiles, formComponents) {
  const src = readFileSync(file, 'utf8');
  const routeDir = dirname(file);
  const routeParentDir = dirname(routeDir);

  // Local forms: form components in same dir or one level up under (dash)
  const localForms = formComponents.filter(p =>
    p.startsWith(routeDir + sep) || dirname(p) === routeDir || dirname(dirname(p)) === routeDir
  );

  // Inline form signals: <form, onSubmit=, useForm(, FormModal reference
  const hasInlineForm = /<form\b/i.test(src) || /\bonSubmit\s*=/i.test(src) || /\buseForm\s*\(/i.test(src);
  const referencesFormModal = /FormModal|CreateModal|EditModal/.test(src);
  // Embedded write-carrier: page imports a component whose name suggests it owns forms/dialogs.
  // Convention hits: ExpenseLedger, ProfileEditor, EditableTable, DigestComposer, GrantManager, etc.
  const hasEmbeddedWriterImport = /import[\s\S]{1,300}?\b\w*(?:Ledger|Editor|Editable|Composer|Manager|Console|Workbench|Wizard|Form|Modal|Panel)\b/.test(src);

  // Walk co-located client components: same dir + _components + _client + _partials
  const clientFullPaths = [];
  try {
    for (const f of readdirSync(routeDir)) {
      if (/\.tsx?$/.test(f) && f !== 'page.tsx') clientFullPaths.push(join(routeDir, f));
    }
    for (const sd of ['_components', '_client', '_partials']) {
      try {
        const sdPath = join(routeDir, sd);
        if (statSync(sdPath).isDirectory()) {
          for (const f of readdirSync(sdPath)) {
            if (/\.tsx?$/.test(f)) clientFullPaths.push(join(sdPath, f));
          }
        }
      } catch {}
    }
  } catch {}
  let clientFormSignal = false;
  let clientMutateFetch = false;
  let clientEmbeddedWriterImport = false;
  for (const full of clientFullPaths) {
    try {
      const s = readFileSync(full, 'utf8');
      if (/<form\b/i.test(s) || /\bonSubmit\s*=/i.test(s) || /\buseForm\s*\(/i.test(s) || /FormModal/.test(s)) clientFormSignal = true;
      if (/fetch\(\s*['"`]\/api\/[^'"`]+['"`][^)]*method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/is.test(s)) clientMutateFetch = true;
      if (/method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/i.test(s) && /fetch\(\s*['"`]\/api\//.test(s)) clientMutateFetch = true;
      if (/import[\s\S]{1,300}?\b\w*(?:Ledger|Editor|Editable|Composer|Manager|Console|Workbench|Wizard|Form|Modal|Panel)\b/.test(s)) clientEmbeddedWriterImport = true;
    } catch {}
  }

  // API writers matching this route segment
  const seg = apiSegmentOfRoute(routePath);
  const relevantApi = apiWriteFiles.filter(p => {
    const m = p.match(/[\\/]api[\\/]([^\\/]+)/);
    return m && m[1] === seg;
  });

  const hasWriteApi = relevantApi.length > 0 || clientMutateFetch;
  // A client that actively fetches with mutating method inevitably has UI controls to trigger it.
  // Treat clientMutateFetch as a form-shaped surface even without literal <form>.
  const hasFormUi = hasInlineForm || referencesFormModal || clientFormSignal || localForms.length > 0
                    || hasEmbeddedWriterImport || clientEmbeddedWriterImport || clientMutateFetch;

  const isReadOnlyByDesign = READ_ONLY_HINTS.some(re => re.test(routePath));

  if (isReadOnlyByDesign && !hasFormUi) {
    return {
      cls: 'READ-ONLY-BY-DESIGN',
      reason: 'analytics/dashboard/report/audit/tombstone surface · no form UI expected',
      apiWriteCount: relevantApi.length,
      localFormCount: localForms.length,
    };
  }

  if (hasFormUi) {
    return {
      cls: 'CRUD-COMPLETE',
      reason: `form UI present (${localForms.length} local · inline=${hasInlineForm} · modal-ref=${referencesFormModal} · client=${clientFormSignal})` +
              (hasWriteApi ? ` · ${relevantApi.length} API write route(s)` : ' · no matching API write route (verify)'),
      apiWriteCount: relevantApi.length,
      localFormCount: localForms.length,
    };
  }

  if (hasWriteApi) {
    return {
      cls: 'CRUD-INCOMPLETE',
      reason: `${relevantApi.length} API write route(s) present at /api/${seg}/* · page has no form UI · gap candidate`,
      apiWriteCount: relevantApi.length,
      localFormCount: 0,
    };
  }

  return {
    cls: 'CRUD-VIA-EMBED-OR-READ-ONLY',
    reason: 'no local form UI · no matching API write route · write likely lives at parent list/embed OR truly read-only',
    apiWriteCount: 0,
    localFormCount: 0,
  };
}

function proposedFix(row) {
  if (row.denyExempt) return `Deferred · deny-list \`${row.denyExempt.label}\` per GLOSSARY §5 · requires D-record unlock before fix block`;
  if (row.linkClass === 'ORPHAN-ALIVE') return `HF-NAV-* · add nav href for \`${row.route}\` (Jason phán section)`;
  if (row.linkClass === 'NAV-DEAD') return `HF-NAV-CLEAN · remove dead href \`${row.route}\` from nav-data.ts`;
  if (row.linkClass === 'ORPHAN-TOMBSTONE') return `Defer · safe-delete candidate (Jason phán · check bookmark risk)`;
  if (row.crudClass === 'CRUD-INCOMPLETE') return `HF-*-FORM · add form UI (FormModal or inline) matching /api/${apiSegmentOfRoute(row.route)}/* write endpoints`;
  return '—';
}

// ─── main ───────────────────────────────────────────────────────────────────

function main() {
  const t0 = Date.now();

  // Enumerate
  const pageFiles = walk(DASH_ROOT, e => e === 'page.tsx');
  const pages = pageFiles.map(f => ({ file: f, route: fileToRoute(f) }));
  const navHrefs = extractNavHrefs(NAV_FILE);
  const apiWriteFiles = findApiWriteRoutes(API_ROOT);
  const formComponents = findFormComponents();

  // Classify each route
  const rows = [];
  for (const { file, route } of pages) {
    const link = classifyRoute(route, file, navHrefs, pages.map(p => p.route));
    const denyExempt = isDeny(route);
    // Skip CRUD classification for tombstones (they're being removed)
    const crud = link.cls === 'ORPHAN-TOMBSTONE'
      ? { cls: 'TOMBSTONE-N/A', reason: 'route is tombstone · CRUD-write not evaluated', apiWriteCount: 0, localFormCount: 0 }
      : classifyCrud(route, file, apiWriteFiles, formComponents);
    rows.push({
      route,
      file: relative(REPO_ROOT, file).split(sep).join('/'),
      linkClass: link.cls,
      linkReason: link.reason,
      denyExempt,
      crudClass: crud.cls,
      crudReason: crud.reason,
      apiWriteCount: crud.apiWriteCount,
      localFormCount: crud.localFormCount,
    });
  }
  rows.sort((a, b) => a.route.localeCompare(b.route));

  // NAV-DEAD: nav hrefs with no matching route file
  const routeSet = new Set(pages.map(p => p.route));
  const navDeadHrefs = [];
  for (const href of navHrefs) {
    // Allow href to match ROUTE exactly, or a dynamic parent (nav /accounts covers /accounts/[cid])
    const matchesRoute = routeSet.has(href) ||
      [...routeSet].some(r => r.startsWith(href + '/') || r === href);
    if (!matchesRoute) navDeadHrefs.push(href);
  }

  // Stats
  const counts = {
    routes: rows.length,
    navHrefs: navHrefs.size,
    LINKED: rows.filter(r => r.linkClass === 'LINKED').length,
    'ORPHAN-ALIVE': rows.filter(r => r.linkClass === 'ORPHAN-ALIVE').length,
    'ORPHAN-TOMBSTONE': rows.filter(r => r.linkClass === 'ORPHAN-TOMBSTONE').length,
    'ORPHAN-INTENTIONAL': rows.filter(r => r.linkClass === 'ORPHAN-INTENTIONAL').length,
    'NAV-DEAD': navDeadHrefs.length,
    'CRUD-INCOMPLETE': rows.filter(r => r.crudClass === 'CRUD-INCOMPLETE').length,
    'CRUD-COMPLETE': rows.filter(r => r.crudClass === 'CRUD-COMPLETE').length,
    'READ-ONLY-BY-DESIGN': rows.filter(r => r.crudClass === 'READ-ONLY-BY-DESIGN').length,
    'CRUD-VIA-EMBED-OR-READ-ONLY': rows.filter(r => r.crudClass === 'CRUD-VIA-EMBED-OR-READ-ONLY').length,
    'DENY-EXEMPT': rows.filter(r => r.denyExempt).length,
    apiWriteFiles: apiWriteFiles.length,
    formComponents: formComponents.length,
  };

  // ─── Report ───────────────────────────────────────────────────────────────
  const lines = [];
  const push = (...s) => lines.push(...s);

  push('# K7-CRUD-AUDIT · gap report');
  push('');
  push(`- Base: lucky-crm origin/main \`77b42de\` (Wave 3 COMPLETE 3/3 FINAL)`);
  push(`- Worktree: lucky-crm-w1 · branch \`k7-crud-audit/money-entity-orphan-and-form-sweep\``);
  push(`- Generated at (fs mtime independent): ${new Date().toISOString()}`);
  push('');
  push('## Statistics');
  push('');
  for (const [k, v] of Object.entries(counts)) push(`- **${k}:** ${v}`);
  push('');

  // NAV-DEAD section
  push('## NAV-DEAD (nav href with no matching route file)');
  push('');
  if (navDeadHrefs.length === 0) push('_None. Every nav href resolves to a route file._');
  else for (const h of navDeadHrefs) push(`- \`${h}\``);
  push('');

  // ORPHAN-ALIVE section (highest priority · Jason "còn khá nhiều route orphan")
  push('## ORPHAN-ALIVE (real page, no nav link, no tombstone)');
  push('');
  push('| # | Route | File | Reason | Proposed Fix |');
  push('|---|---|---|---|---|');
  let i = 1;
  for (const r of rows.filter(x => x.linkClass === 'ORPHAN-ALIVE')) {
    push(`| ${i++} | \`${r.route}\` | \`${r.file}\` | ${r.linkReason} | ${proposedFix(r)} |`);
  }
  push('');

  // CRUD-INCOMPLETE section (Jason "cần nhập liệu chưa CRUD")
  push('## CRUD-INCOMPLETE (page has no form UI, but API write endpoints exist)');
  push('');
  push('| # | Route | File | API writers | Reason | Proposed Fix |');
  push('|---|---|---|---|---|---|');
  i = 1;
  for (const r of rows.filter(x => x.crudClass === 'CRUD-INCOMPLETE' && !x.denyExempt)) {
    push(`| ${i++} | \`${r.route}\` | \`${r.file}\` | ${r.apiWriteCount} | ${r.crudReason} | ${proposedFix(r)} |`);
  }
  push('');

  // ORPHAN-TOMBSTONE section (defer decision)
  push('## ORPHAN-TOMBSTONE (dead / redirect stub · defer delete decision)');
  push('');
  push('| # | Route | File | Reason |');
  push('|---|---|---|---|');
  i = 1;
  for (const r of rows.filter(x => x.linkClass === 'ORPHAN-TOMBSTONE')) {
    push(`| ${i++} | \`${r.route}\` | \`${r.file}\` | ${r.linkReason} |`);
  }
  push('');

  // DENY-EXEMPT section (Lối B PAYROLL-EXEMPT class)
  push('## DENY-EXEMPT (deny-list `payroll.*` per GLOSSARY §5 · no fix proposed)');
  push('');
  push('| # | Route | File | Nav-linked | CRUD-write status | Note |');
  push('|---|---|---|---|---|---|');
  i = 1;
  for (const r of rows.filter(x => x.denyExempt)) {
    push(`| ${i++} | \`${r.route}\` | \`${r.file}\` | ${r.linkClass} | ${r.crudClass} | Deferred · requires D-record unlock |`);
  }
  push('');

  // Full inventory table
  push('## Full inventory (all routes)');
  push('');
  push('| # | Route | Link | CRUD | API writers | Local forms | Deny-exempt |');
  push('|---|---|---|---|---|---|---|');
  i = 1;
  for (const r of rows) {
    push(`| ${i++} | \`${r.route}\` | ${r.linkClass} | ${r.crudClass} | ${r.apiWriteCount} | ${r.localFormCount} | ${r.denyExempt ? 'YES · ' + r.denyExempt.label : '—'} |`);
  }
  push('');

  const dtMs = Date.now() - t0;
  push('---');
  push('');
  push(`Wall-clock: ${dtMs} ms · exit 0`);

  process.stdout.write(lines.join('\n') + '\n');

  // Also emit JSON summary alongside for programmatic use
  const jsonOut = { counts, navDeadHrefs, rows, wallClockMs: dtMs };
  writeFileSync(join(REPO_ROOT, 'k7-audit-output.json'), JSON.stringify(jsonOut, null, 2));

  return 0;
}

process.exit(main());
