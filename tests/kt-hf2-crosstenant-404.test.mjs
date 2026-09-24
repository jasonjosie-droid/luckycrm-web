// HF-2 · cross-tenant denials answer 404, not 403 (D465 · D472)
// kỳ MASTERMIND-WHITEWASH-HANDOFF · worker luckycrm-and-luckyplayer-94
//
// What this proves:
//   (A) checkApiRoleForWorkspace: no session → 401 · NON-member of wsId → 404 ·
//       member below `min` → 403 (the one helper owns the non-member → 404 rule).
//   (B) its callers inherit it — lpp-tokens/[id] (the real existence leak: token row is
//       fetched by global id BEFORE the membership check) · workspaces/[id]/invites ·
//       workspaces/[id]/members (consistency · URL-scoped, existence-independent).
//   (C) same-family inline sites: workspaces/[id]/lpp-tokens + members GET roster →
//       non-member 404, member without roster rights 403.
//   (D) handover caller-not-in-workspace → 404 (defense-in-depth) · downward rule 403 kept.
//   (E) the dead mail-resource-acl isElevated() helper is gone.
//
// Shape: §0 SOURCE-TRUTH reads the real files (evidence) · §1 BEHAVIORAL MIRROR of the
// helper decision (living documentation, NOT evidence — the source checks are).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

console.log('HF-2 · cross-tenant denials answer 404, not 403');

// ════════════════════════════════════════════════════════════════════════
// §0 · SOURCE-TRUTH
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §A. checkApiRoleForWorkspace — 401 / 404 / 403');
const auth = code(read('lib/auth.ts'));
const helper = auth.slice(auth.indexOf('export const checkApiRoleForWorkspace'), auth.indexOf('export async function checkElevated('));
{
  const i401 = helper.search(/if\s*\(\s*!s\s*\)\s*\{[\s\S]{0,160}?status:\s*401/);
  const i404 = helper.search(/if\s*\(\s*!m\s*\)\s*\{[\s\S]{0,160}?'not-found'[\s\S]{0,60}?status:\s*404/);
  const i403 = helper.search(/if\s*\(\s*!hasAtLeast\(m\.role,\s*min\)\s*\)\s*\{[\s\S]{0,160}?'forbidden'[\s\S]{0,60}?status:\s*403/);
  assert(i401 >= 0, 'A1 no session → 401 unauthorized');
  assert(i404 > i401, 'A2 NON-member of wsId → 404 not-found (after the session check)');
  assert(i403 > i404, 'A3 member below min → 403 forbidden (after the membership check)');
  assert(!/!m\s*\|\|\s*!hasAtLeast/.test(helper), 'A4 the merged `!m || !hasAtLeast → 403` is gone');
  assert(!/isElevated/.test(helper), 'A5 no elevated bypass in the helper (D464 stays)');
}

console.log('\n▶ §B. callers inherit the helper');
{
  const lt = code(read('app/api/lpp-tokens/[id]/route.ts'));
  const iFetch = lt.indexOf('prisma.lppToken.findUnique({ where: { id: tokenId } })');
  const iGate = lt.indexOf("checkApiRoleForWorkspace(token.workspaceId, 'LEADER')");
  assert(iFetch >= 0 && iGate > iFetch && /if \(gate instanceof Response\) return gate;/.test(lt),
    'B1 lpp-tokens/[id]: non-owner path returns the helper Response (non-member of the token\'s ws → 404 · the leak fix)');
  const inv = code(read('app/api/workspaces/[id]/invites/route.ts'));
  assert((inv.match(/checkApiRoleForWorkspace\(workspaceId, 'LEADER'\)/g) || []).length === 2, 'B2 workspaces/[id]/invites: 2 helper gates');
  const mem = code(read('app/api/workspaces/[id]/members/route.ts'));
  assert((mem.match(/checkApiRoleForWorkspace\(workspaceId, 'LEADER'\)/g) || []).length === 3, 'B3 workspaces/[id]/members: 3 helper gates (POST/DELETE/PATCH)');
}

console.log('\n▶ §C. same-family inline sites');
{
  const wl = code(read('app/api/workspaces/[id]/lpp-tokens/route.ts'));
  assert(!/'not-a-member'/.test(wl) && (wl.match(/if \(!membership\) return NextResponse\.json\(\{ ok: false, error: 'not-found' \}, \{ status: 404 \}\);/g) || []).length === 2,
    'C1 workspaces/[id]/lpp-tokens GET+POST: non-member → 404');
  const mem = code(read('app/api/workspaces/[id]/members/route.ts'));
  assert(/if \(!m\) return 'not-member';/.test(mem) && /return m\.canViewTeam \? 'ok' : 'forbidden';/.test(mem),
    'C2 assertCanViewMembers: tri-state (not-member · forbidden · ok)');
  assert(/view === 'not-member'\) return NextResponse\.json\(\{ ok: false, error: 'not-found' \}, \{ status: 404 \}\)/.test(mem)
    && /view === 'forbidden'\) return NextResponse\.json\(\{ ok: false, error: 'forbidden' \}, \{ status: 403 \}\)/.test(mem),
    'C3 members GET: non-member → 404 · member without roster rights → 403');
  const sw = code(read('app/api/workspaces/switch/route.ts'));
  assert(/'not-a-member' \}, \{ status: 403 \}/.test(sw), 'C4 workspaces/switch untouched (existence-independent 403 · no leak · Master ruling)');
}

console.log('\n▶ §C2. invites/[code] DELETE (Master ruling · D465)');
{
  const inv = code(read('app/api/invites/[code]/route.ts'));
  assert(/if \(!m\) return NextResponse\.json\(\{ ok: false, error: 'not-found' \}, \{ status: 404 \}\);\s*if \(!hasAtLeast\(m\.role, 'LEADER'\)\) return NextResponse\.json\(\{ ok: false, error: 'forbidden' \}, \{ status: 403 \}\);/.test(inv),
    'C5 invites/[code] DELETE: non-member of the invite\'s workspace → 404 · member below LEADER → 403');
  assert(/invite\.invitedById !== session\.sub\) \{\s*return NextResponse\.json\(\{ ok: false, error: 'forbidden' \}, \{ status: 403 \}\);/.test(inv),
    'C6 invites/[code] DELETE: mode-2 (no workspace) non-creator keeps 403 (not cross-tenant)');
}

console.log('\n▶ §D. handover');
{
  const h = code(read('lib/affiliate-profile/handover.ts'));
  assert(!/caller-not-in-workspace/.test(h) && /if \(!callerRole\) \{\s*return \{ ok: false, error: 'not-found', status: 404 \};/.test(h),
    'D1 caller not in the profile\'s workspace → 404 not-found (defense-in-depth)');
  assert(/'handover-not-downward', status: 403/.test(h), 'D2 same-tenant downward-only rule keeps 403');
  const r = code(read('app/api/affiliate-profiles/[id]/handover/route.ts'));
  assert(/status: result\.status/.test(r), 'D3 handover route surfaces result.status (404 flows through)');
}

console.log('\n▶ §G. grant scope PER-WORKSPACE — power read in the TARGET workspace');
{
  const fp = code(read('lib/founder-powers-server.ts'));
  const v = fp.slice(fp.indexOf('export async function checkFounderPowerApiForWorkspace'));
  assert(/if \(!s\) return unauthorizedResponse\(\);/.test(v), 'G1 variant: no session → 401');
  assert(/if \(s\.isElevated && s\._elevWs === wsId\) return s;/.test(v), 'G2 variant: elevated short-circuit ONLY when the elevation is bound to wsId (D476)');
  assert(/membership\.findUnique\(\{\s*where:\s*\{\s*userId_workspaceId:\s*\{\s*userId:\s*s\.sub,\s*workspaceId:\s*wsId\s*\}/.test(v)
    && /if \(m\?\.role !== 'FOUNDER'\) return forbiddenResponse\(\);/.test(v)
    && /founderHasPower\(wsId, key\)/.test(v) && !/getEffectiveRole/.test(v),
    'G3 variant: rank + grant read in wsId (never the active workspace) · else 403');
  const lt = code(read('app/api/lpp-tokens/[id]/route.ts'));
  assert(/checkFounderPowerApiForWorkspace\('lpp_token\.rotate_others', token\.workspaceId\)/.test(lt) && !/checkFounderPowerApi\(/.test(lt),
    'G4 lpp-tokens/[id]: rotate_others checked in the TOKEN\'s workspace');
  const mem = code(read('app/api/workspaces/[id]/members/route.ts'));
  assert(/checkFounderPowerApiForWorkspace\('member\.remove', workspaceId\)/.test(mem) && !/checkFounderPowerApi\(/.test(mem) && !/isElevated/.test(mem),
    'G5 workspaces/[id]/members DELETE: member.remove checked in the URL workspace (no active-ws elevated skip)');

  // Mirror of the variant (documentation): FounderPowerGrant = a power granted to the
  // FOUNDER of a workspace, so the gate is FOUNDER-in-wsId + grant-in-wsId.
  const decidePower = (sess, memberships, grants, wsId, key) => {
    if (!sess) return 401;
    if (sess.isElevated && sess._elevWs === wsId) return 200;
    if (memberships[wsId] !== 'FOUNDER') return 403;
    return grants[wsId]?.includes(key) ? 200 : 403;
  };
  const A = 1, B = 2, K = 'lpp_token.rotate_others';
  const caller = { sub: 9, isElevated: false };
  assert(decidePower(caller, { [A]: 'FOUNDER', [B]: 'FOUNDER' }, { [A]: [K] }, B, K) === 403,
    'G6 FOUNDER in A+B, power granted only in A (active=A) → revoke of a B token = 403');
  assert(decidePower(caller, { [A]: 'FOUNDER', [B]: 'FOUNDER' }, { [B]: [K] }, B, K) === 200,
    'G7 power granted in B → revoke of a B token allowed');
  assert(decidePower(caller, { [B]: 'LEADER' }, { [B]: [K] }, B, K) === 403,
    'G8 LEADER in B, power in B → 403 (a FounderPowerGrant needs FOUNDER rank · unchanged semantics)');
  assert(decidePower({ ...caller, isElevated: true, _elevWs: A }, { [B]: 'LEADER' }, {}, B, K) === 403,
    'G9 elevated bound to A → no short-circuit in B (D476)');
  assert(decidePower({ ...caller, isElevated: true, _elevWs: B }, { [B]: 'FOUNDER' }, {}, B, K) === 200,
    'G10 elevated bound to B → capability short-circuit in B (D470)');
}

console.log('\n▶ §E. dead code');
{
  const acl = code(read('lib/mail-resource-acl.ts'));
  assert(!/export function isElevated/.test(acl) && !/isElevated/.test(acl), 'E1 mail-resource-acl: dead isElevated() helper removed');
}

// ════════════════════════════════════════════════════════════════════════
// §1 · BEHAVIORAL MIRROR of the helper decision (documentation · not evidence)
// ════════════════════════════════════════════════════════════════════════
console.log('\n▶ §F. mirror — helper decision table');
const RANK = { STAFF: 1, LEADER: 3, FOUNDER: 5 };
function decide(session, membership, min) {
  if (!session) return 401;
  if (!membership) return 404;
  if (RANK[membership.role] < RANK[min]) return 403;
  return 200;
}
const S = { sub: 1 };
const cases = [
  ['no session', null, null, 'LEADER', 401],
  ['non-member (foreign or non-existent ws)', S, null, 'LEADER', 404],
  ['STAFF member, needs LEADER', S, { role: 'STAFF' }, 'LEADER', 403],
  ['LEADER member, needs LEADER', S, { role: 'LEADER' }, 'LEADER', 200],
  ['FOUNDER member, needs LEADER', S, { role: 'FOUNDER' }, 'LEADER', 200],
];
for (const [label, s, m, min, want] of cases) {
  const got = decide(s, m, min);
  assert(got === want, `F ${label} → ${want} (got ${got})`);
}

console.log(`\n  ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
