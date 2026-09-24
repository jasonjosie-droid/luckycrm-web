#!/usr/bin/env node
// K-WHITEWASH Block 2b · Democratize the elevated tier (D458 · D468 · D464 · Option A STRICT).
// Acceptance (EXECUTOR §3): (a) any FOUNDER reaches identity-reveal, non-Founder notFound;
// (b) elevated Founder passes requireElevated; (c) an elevated Founder passes RANK checks by
// its REAL membership rank (no tier above FOUNDER); (d) checkApiRoleForWorkspace requires a
// real membership at the URL-supplied wsId for an elevated session too (D464 residue closure).
//
// Source-truth (luật 8d) + pure-fn behaviour (role-rank.mjs / effective-workspace.mjs).

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasAtLeastRank, ROLE_RANK } from '../src/lib/role-rank.mjs';
import { pickEffectiveWorkspace } from '../src/lib/effective-workspace.mjs';

const _dir = dirname(fileURLToPath(import.meta.url));
const root = join(_dir, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
let pass = 0, fail = 0;
const check = (cond, m) => { if (cond) { console.log(`  ✓ ${m}`); pass++; } else { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; } };

console.log('\n▶ K-WHITEWASH Block 2b · democratize elevated tier (D458/D468/D464)');

// ── (a) ENTRY GATE → any FOUNDER (D468) ─────────────────────────────────────
const pageSrc = read('src/app/(dash)/settings/identity-reveal/page.tsx');
const routeSrc = read('src/app/api/settings/identity-reveal/route.ts');
check(/hasWsRole\s*\(\s*session\s*,\s*'FOUNDER'\s*\)/.test(pageSrc), "(a1) identity-reveal page gates on hasWsRole(session, 'FOUNDER') — any Founder");
check(/return <Forbidden\b/.test(pageSrc) && !/notFound\(\)/.test(pageSrc), '(a2) non-Founder → <Forbidden/> 403 (Block 3 · D465/D471 flipped the opaque 404 to an honest 403 render)');
check(!/user\??\.isSystem/.test(pageSrc), '(a3) page NO LONGER reads User.isSystem for eligibility (D468)');
check(/hasWsRole\s*\(\s*session\s*,\s*'FOUNDER'\s*\)/.test(routeSrc), "(a4) identity-reveal route eligibility = hasWsRole('FOUNDER')");
check(/systemStepUpSecret/.test(routeSrc), '(a5) step-up 2FA secret KEPT (systemStepUpSecret · Block 5 renames the @map column)');

// ── (b) requireElevated / checkElevatedApi gate on session.isElevated ────────
const authSrc = read('src/lib/auth.ts');
check(/export async function checkElevated\b[\s\S]{0,200}?isElevated\s*\?\s*s\s*:\s*null/.test(authSrc), '(b1) checkElevated (Block 3, replaced requireElevated) returns the session when isElevated, else null → caller renders <Forbidden/>');
// HF-1 (D472): window 200→400 — checkElevatedApi now answers 401 for no session BEFORE the isElevated (403) gate.
check(/export async function checkElevatedApi[\s\S]{0,400}?!s\.isElevated/.test(authSrc), '(b2) checkElevatedApi gates on session.isElevated');
check(!/\brequireSystem\b|\bcheckSystemApi\b/.test(authSrc), '(b3) requireSystem/checkSystemApi gone from auth.ts');

// ── (c) elevated Founder = REAL FOUNDER rank, no tier above FOUNDER (D458) ────
check(ROLE_RANK.SYSTEM === undefined, '(c1) ROLE_RANK has no SYSTEM (no tier above FOUNDER)');
check(hasAtLeastRank('FOUNDER', 'FOUNDER') === true && hasAtLeastRank('FOUNDER', 'LEADER') === true, '(c2) FOUNDER real rank clears FOUNDER + LEADER gates');
check(hasAtLeastRank('SYSTEM', 'FOUNDER') === false, '(c3) SYSTEM is not a rank ⇒ hasAtLeastRank(SYSTEM, …) = false');
// strip comments so the checks read CODE, not the removal-note prose (which quotes the old patterns).
const authCode = authSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
check(!/if\s*\(\s*session\.isElevated\s*\)\s*return\s+true/.test(authCode), '(c4) hasWsRole god-mode `if (session.isElevated) return true` REMOVED (F.3 · elevated by real rank)');
{
  const mem = [
    { workspace: { id: 2, slug: 'ck' }, role: 'FOUNDER', isDefault: true },
    { workspace: { id: 3, slug: 'gb' }, role: 'LEADER', isDefault: false },
  ];
  const rF = pickEffectiveWorkspace({ isElevated: true, cookieWsId: 2, memberships: mem, hiddenSlug: 'system-root' });
  check(rF.wsId === 2 && rF.wsRole === 'FOUNDER', '(c5) elevated in a ws where member=FOUNDER ⇒ wsRole FOUNDER (real role, no SYSTEM stamp)');
  const rL = pickEffectiveWorkspace({ isElevated: true, cookieWsId: 3, memberships: mem, hiddenSlug: 'system-root' });
  check(rL.wsId === 3 && rL.wsRole === 'LEADER', '(c6) elevated in a ws where member=LEADER ⇒ wsRole LEADER (edge case: acts as LEADER there, D458)');
}

// ── (d) checkApiRoleForWorkspace requires real membership for elevated (D464) ─
check(!/if\s*\(\s*s\.isElevated\s*\)\s*return\s+s\b/.test(authCode), '(d1) checkApiRoleForWorkspace `if (s.isElevated) return s` REMOVED (D464 · URL-[id] cross-tenant residue closed)');
check(/checkApiRoleForWorkspace[\s\S]*?prisma\.membership\.findUnique\s*\(/.test(authCode), '(d2) checkApiRoleForWorkspace still runs the per-[id] membership.findUnique for every session (incl. elevated)');

console.log(`\n  ${pass} pass / ${fail} fail`);
