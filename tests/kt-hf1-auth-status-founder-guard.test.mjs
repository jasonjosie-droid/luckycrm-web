// HF-1 · auth status semantics + Founder-account owner guard + isElevated residue +
// elevation bound to a workspace (D472 · D474 · D464/D470 · D473-prep · D476)
// kỳ MASTERMIND-WHITEWASH-HANDOFF · worker luckycrm-and-luckyplayer-94
//
// What this proves:
//   (A) D472 — admin/role API gates: no session → 401, authenticated-unauthorized
//       → 403, unsupported verb → 405; the 4 API files use checkApiRole (never the
//       page redirect helper requireRole).
//   (B) D474 — users/[id]: another user can never modify/disable a Founder account
//       (elevated included) → 403; the owner can; no hidden-identity (isSystem) key.
//   (C) D464/D470 — no isElevated guard-skip on a workspace boundary or a rank gate
//       in the files fixed by this block. users/[id] ORDER (D465 × D474): cross-tenant
//       404 runs BEFORE the Founder-owner 403 — no cross-tenant "is a Founder" leak.
//   (D) D473-prep — no code under src/app reads User.isSystem.
//   (E) D476 — elevation holds only in the workspace where step-up completed; a
//       workspace change ends it for good (switch back does not restore it).
//
// Shape (house idiom): §0 SOURCE-TRUTH reads the real files (evidence) · §1 exercises
// the REAL pure module src/lib/elevation-bound.mjs (behaviour, not a mirror copy).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');
// Strip // line comments and /* */ blocks so prose never satisfies/violates a check.
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

// Slice the body of `export async function <NAME>` up to the next top-level export.
function fnBody(src, name) {
  const start = src.indexOf(`export async function ${name}`);
  if (start < 0) return '';
  const next = src.indexOf('\nexport ', start + 1);
  return next < 0 ? src.slice(start) : src.slice(start, next);
}

console.log('HF-1 · auth status + Founder owner guard + isElevated residue + D476');

// ════════════════════════════════════════════════════════════════════════
// §A · D472 status semantics
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §A. D472 — 401 no session · 403 no permission · 405 bad verb');
{
  const auth = code(read('lib/auth.ts'));
  const cea = fnBody(auth, 'checkElevatedApi');
  assert(/if\s*\(\s*!s\s*\)\s*\{[\s\S]{0,160}?'unauthorized'[\s\S]{0,80}?status:\s*401/.test(cea),
    'A1 checkElevatedApi: no session → 401 unauthorized');
  assert(/if\s*\(\s*!s\.isElevated\s*\)\s*\{[\s\S]{0,160}?'forbidden'[\s\S]{0,80}?status:\s*403/.test(cea),
    'A1 checkElevatedApi: authenticated but not elevated → 403 forbidden');
  assert(!/!s\s*\|\|\s*!s\.isElevated/.test(cea), 'A1 checkElevatedApi: the merged `!s || !s.isElevated → 403` is gone');

  const fp = code(read('lib/founder-powers-server.ts'));
  const cfp = fnBody(fp, 'checkFounderPowerApi');
  assert(/if\s*\(\s*!s\s*\)\s*return\s+unauthorizedResponse\(\)/.test(cfp),
    'A2 checkFounderPowerApi: no session → unauthorizedResponse()');
  assert(/function unauthorizedResponse[\s\S]{0,200}?'unauthorized'[\s\S]{0,60}?status:\s*401/.test(fp),
    'A2 unauthorizedResponse() is a 401');

  const ir = code(read('app/api/settings/identity-reveal/route.ts'));
  for (const verb of ['GET', 'POST']) {
    const body = fnBody(ir, verb);
    const i401 = body.search(/if\s*\(\s*!session\s*\)\s*return\s+NextResponse\.json\(\{\s*ok:\s*false,\s*error:\s*'unauthorized'\s*\},\s*\{\s*status:\s*401/);
    const iFounder = body.indexOf('requireFounderUser(');
    assert(i401 >= 0 && iFounder > i401, `A3 identity-reveal ${verb}: no session → 401 BEFORE the FOUNDER (403) check`);
    assert(/'forbidden'\s*\},\s*\{\s*status:\s*403/.test(body), `A3 identity-reveal ${verb}: non-Founder → 403`);
  }

  const ex = code(read('app/api/analytics-hub/export/route.ts'));
  const get = fnBody(ex, 'GET');
  assert(/status:\s*405/.test(get) && /Allow:\s*'POST'/.test(get) && /'method-not-allowed'/.test(get),
    'A4 analytics-hub/export GET → 405 method-not-allowed + Allow: POST');

  for (const f of ['app/api/api-keys/route.ts', 'app/api/api-keys/[id]/route.ts', 'app/api/users/route.ts', 'app/api/users/[id]/route.ts']) {
    const s = code(read(f));
    assert(!/requireRole\(/.test(s) && /await checkApiRole\('FOUNDER'\)/.test(s) && /gate instanceof Response\) return gate/.test(s),
      `A5 ${f}: checkApiRole('FOUNDER') (401/403), not the page redirect helper`);
  }

  // Denominator walked independently: no API route under src/app/api calls requireRole(.
  const walk = (dir) => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : (/\.(ts|tsx)$/.test(n) ? [p] : []);
  });
  const apiFiles = walk(join(SRC, 'app', 'api'));
  const offenders = apiFiles.filter((p) => /requireRole\(/.test(code(readFileSync(p, 'utf8'))));
  assert(offenders.length === 0, `A5 0/${apiFiles.length} API route files call requireRole( (${offenders.map((p) => p.slice(SRC.length)).join(', ') || 'none'})`);
}

// ════════════════════════════════════════════════════════════════════════
// §B/§C · users/[id] — D474 owner guard, D464 cross-ws guard for every session
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §B/§C. users/[id] — cross-tenant 404 → Founder-owner 403 (every session)');
{
  const s = code(read('app/api/users/[id]/route.ts'));
  assert(!/isSystem/.test(s), 'B1 users/[id]: no isSystem special case (hidden-identity key gone · D474 GUARD)');
  assert(!/isElevated/.test(s), 'C1 users/[id]: no isElevated wrapper/bypass anywhere (cross-ws guard applies to every session)');
  assert(/import \{ isFounderAccount \} from '@\/lib\/founder-account'/.test(s), 'B2 users/[id] imports the single-home isFounderAccount');

  const put = fnBody(s, 'PUT');
  const del = fnBody(s, 'DELETE');
  for (const [verb, body, err] of [['PUT', put, 'cannot-modify-founder'], ['DELETE', del, 'cannot-delete-founder']]) {
    const iWs = body.indexOf('targetActiveWorkspace(session, userId)');
    const iFounder = body.search(/target\.id\s*!==\s*session\.sub\s*&&\s*await isFounderAccount\(target\)/);
    const iErr = body.indexOf(`'${err}'`);
    assert(iWs >= 0 && iFounder > iWs, `B3/C2 ${verb}: cross-tenant guard (404) runs BEFORE the Founder-owner check (D465 × D474)`);
    assert(iErr > iFounder && new RegExp(`'${err}'\\s*\\},\\s*\\{\\s*status:\\s*403`).test(body), `B3 ${verb}: another user's Founder account → 403 ${err} (no elevated exemption)`);
  }
  const iSelf = del.indexOf("'cannot-delete-self'");
  assert(iSelf > del.indexOf("'cannot-delete-founder'"), 'B4 DELETE: owner exemption first, then cannot-delete-self (400) stays');
  assert(/async function targetActiveWorkspace[\s\S]{0,400}?membership\.findUnique[\s\S]{0,200}?return shared \? activeWs : null/.test(s),
    'C2 targetActiveWorkspace: membership in the ACTIVE workspace or null (→ 404)');

  const fa = code(read('lib/founder-account.ts'));
  assert(/user\.role === 'FOUNDER'/.test(fa) && /membership\.findFirst\(\{\s*where:\s*\{\s*userId:\s*user\.id,\s*role:\s*'FOUNDER'\s*\}/.test(fa),
    'B2 isFounderAccount = legacy User.role FOUNDER OR a FOUNDER membership in ANY workspace');
}

// ════════════════════════════════════════════════════════════════════════
// §C · D464/D470 — no isElevated guard-skip in the fixed files
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §C. no isElevated workspace/rank bypass in the fixed files');
{
  // Files where isElevated must be GONE from code entirely (it was only a bypass).
  const GONE = [
    'app/api/lpp/2fa-code/route.ts',
    'app/api/treasury/custody/[id]/route.ts',
    'app/api/treasury/fund/[id]/route.ts',
    'app/api/treasury/topup/[id]/route.ts',
    'app/api/mail-resources/[id]/assignments/route.ts',
    'app/api/mail-resources/import/route.ts',
    'app/api/mail-resources/route.ts',
    'app/api/invites/[code]/route.ts',
    'app/api/lpp-tokens/[id]/route.ts',
    'app/api/crawler-tokens/route.ts',
    'app/api/proxy-pool/route.ts',
    'app/api/schedule/route.ts',
    'app/api/storage-stats/route.ts',
    'app/(dash)/employees/layout.tsx',
    'app/(dash)/treasury/fund/page.tsx',
    'lib/affiliate-profile/handover.ts',
    'lib/offers/scanner-picker.ts',
  ];
  for (const f of GONE) assert(!/isElevated/.test(code(read(f))), `C3 ${f}: no isElevated bypass left`);

  // treasury/expense/[id]: the ownership check has no elevated skip (the LEADER/power
  // line keeps `!session.isElevated` — capability class K: checkFounderPowerApi already
  // passes elevated, so that clause is redundant, not a bypass).
  const exp = code(read('app/api/treasury/expense/[id]/route.ts'));
  assert(!/if\s*\(\s*!session\.isElevated\s*\)\s*\{\s*const workspaceId/.test(exp)
    && /const workspaceId = await writeWorkspaceId\(session\);\s*if \(workspaceId == null \|\| row\.workspaceId !== workspaceId\)/.test(exp),
    'C3 treasury/expense/[id] DELETE: ownership check runs for every session');

  const acl = code(read('lib/mail-resource-acl.ts'));
  assert(!/isElevated/.test(fnBody(acl, 'canManageMailResources')) && !/isElevated/.test(fnBody(acl, 'creatorAssignedRole')),
    'C4 mail-resource-acl: canManageMailResources + creatorAssignedRole rank by real role (no elevated override)');

  const nav = code(read('components/shell/nav-data.ts'));
  assert(/const isLeaderOrAbove = hasAtLeastRank\(role, 'LEADER'\);/.test(nav) && /const isFounderOrAbove = hasAtLeastRank\(role, 'FOUNDER'\);/.test(nav),
    'C4 nav-data: rank tiers by real role (isElevated only unlocks elevatedOnly/gated items)');

  const tb = code(read('app/api/traffic-batches/route.ts'));
  assert(/deleteMany\(\{\s*where:\s*\{\s*workspaceId:\s*wsId\s*\}\s*\}\)/.test(tb) && !/deleteMany\(\{\}\)/.test(tb),
    'C5 traffic-batches ?all=1: wipe scoped to the caller\'s own workspace (no cross-tenant deleteMany({}))');

  const tg = code(read('app/api/telegram/route.ts'));
  const tgGet = fnBody(tg, 'GET');
  assert(!/findMany\(\{\s*orderBy/.test(tgGet) && /workspaceId:\s*null/.test(tgGet) && /workspaceId:\s*ws\b/.test(tgGet),
    'C6 telegram GET: no unscoped all-tenant list · own ws + (D475 HOLD) workspace-less rows only');
  const tgt = code(read('app/api/telegram/test/route.ts'));
  assert(/if\s*\(\s*cfg\.workspaceId == null\s*\)\s*\{[\s\S]{0,200}?\}\s*else\s*\{[\s\S]{0,120}?scopeWorkspaceId\(session\)/.test(tgt),
    'C6 telegram/test: a workspace config is testable only from its own workspace (every session)');
}

// ════════════════════════════════════════════════════════════════════════
// §D · D473-prep — no User.isSystem reader under src/app
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §D. no isSystem under src/app');
{
  const walk = (dir) => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : (/\.(ts|tsx|mjs|js)$/.test(n) ? [p] : []);
  });
  const files = walk(join(SRC, 'app'));
  const hits = files.filter((p) => /isSystem/.test(readFileSync(p, 'utf8')));
  assert(hits.length === 0, `D1 0/${files.length} src/app files mention isSystem (${hits.map((p) => p.slice(SRC.length)).join(', ') || 'none'})`);
  const g = read('app/api/ai/grants/route.ts');
  assert(!/SYSTEM không nhận cấp/.test(g) && /'invalid-grantee'/.test(g), 'D2 ai/grants: plain invalid-grantee, no SYSTEM grantee exclusion');
}

// ════════════════════════════════════════════════════════════════════════
// §E · D476 — elevation bound to the step-up workspace
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §E. D476 — elevation valid only in the step-up workspace');
{
  const auth = code(read('lib/auth.ts'));
  assert(/export function elevatedSession\(session: Session, wsId: number\)[\s\S]{0,160}?_elevWs:\s*wsId/.test(auth),
    'E1 elevatedSession stamps _elevWs inside the session payload');
  assert(/signSession\(session: Session\)[\s\S]{0,200}?new SignJWT\(\{\s*\.\.\.session\s*\}/.test(auth),
    'E1 _elevWs travels INSIDE the signed JWT (signSession spreads the whole session)');
  const all = [read('lib/auth.ts'), read('lib/workspace.ts'), read('app/api/settings/identity-reveal/route.ts')].join('\n');
  assert(!/\.set\(\s*['"`][^'"`]*elevWs/i.test(all) && !/COOKIE\s*=\s*['"`][^'"`]*elev/i.test(all),
    'E1 _elevWs is never its own cookie');

  const gs = auth.slice(auth.indexOf('export const getSession'), auth.indexOf('export async function requireSession'));
  assert(/if \(s\.isElevated && !elevationHolds\(s, c\.get\(WORKSPACE_COOKIE\)\?\.value\)\)\s*\{\s*return \{ \.\.\.s, isElevated: false \};/.test(gs),
    'E2 getSession: read-time chokepoint downgrades an elevation whose stamp ≠ the active workspace');
  const ws = code(read('lib/workspace.ts'));
  assert(/export async function writeWorkspaceCookie[\s\S]{0,300}?await endElevationOnWorkspaceChange\(id\)/.test(ws),
    'E3 writeWorkspaceCookie (every workspace change) ends a foreign-stamped elevation (sticky)');
  assert(/mustEndElevationOnWrite\(s, nextWsId\)[\s\S]{0,120}?signSession\(plainSession\(s\)\)/.test(auth),
    'E3 the strip re-signs the session plain (no _elevExp/_elevWs)');

  const ir = code(read('app/api/settings/identity-reveal/route.ts'));
  const post = fnBody(ir, 'POST');
  const iWrite = post.indexOf('await writeWorkspaceCookie(wsId)');
  const iSign = post.indexOf('signSession(elevatedSession(session, wsId))');
  const iSet = post.indexOf('await setSessionCookie(token)');
  assert(iWrite >= 0 && iSign > iWrite && iSet > iSign,
    'E4 step-up: workspace cookie written FIRST, fresh elevated token (stamped wsId) set LAST — the strip cannot eat it');
  assert(/signSession\(plainSession\(session\)\)/.test(fnBody(ir, 'DELETE')), 'E4 lock (DELETE) strips _elevWs with _elevExp');

  const { elevationHolds, mustEndElevationOnWrite } = await import(pathToFileURL(join(SRC, 'lib', 'elevation-bound.mjs')).href);
  const A = 11, B = 22;
  const base = { sub: 1, email: 'f@x', role: 'FOUNDER', name: 'F', isElevated: false };
  // step-up in A (what elevatedSession + writeWorkspaceCookie(A) produce)
  let sess = { ...base, isElevated: true, _elevExp: Date.now() + 60_000, _elevWs: A };
  let cookie = String(A);
  assert(!mustEndElevationOnWrite(sess, A), 'E5 step-up write of the SAME workspace is a no-op for the strip');
  assert(elevationHolds(sess, cookie) === true, 'E5 after step-up: elevated in A');
  // switch A → B through the server write path
  if (mustEndElevationOnWrite(sess, B)) { const { _elevExp, _elevWs, ...rest } = sess; void _elevExp; void _elevWs; sess = { ...rest, isElevated: false }; }
  cookie = String(B);
  assert(elevationHolds(sess, cookie) === false, 'E5 switch A→B: NOT elevated in B');
  // switch back B → A
  if (mustEndElevationOnWrite(sess, A)) sess = { ...sess, isElevated: false };
  cookie = String(A);
  assert(elevationHolds(sess, cookie) === false, 'E5 switch back B→A: still NOT elevated (must re-step-up)');
  // tampered cookie with an intact token: never elevated outside the stamp
  const intact = { ...base, isElevated: true, _elevExp: Date.now() + 60_000, _elevWs: A };
  assert(elevationHolds(intact, String(B)) === false, 'E6 hand-edited cookie B with a token stamped A → not elevated in B');
  assert(elevationHolds({ ...base, isElevated: true, _elevExp: Date.now() + 60_000 }, String(A)) === false,
    'E6 elevated token WITHOUT a stamp (pre-HF-1) → fail-closed, not elevated');
  assert(elevationHolds(intact, undefined) === false, 'E6 no active-workspace cookie → not elevated');
}

console.log(`\n  ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
