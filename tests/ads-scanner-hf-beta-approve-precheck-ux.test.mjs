// K-ADS-SCANNER-HF-β · CP-2b · D368 SPEC clause 2 · Approve pre-check UX.
//
// Before HF-β, the /settings/ai-keys inbox let an approver click Approve on
// any PENDING request; the PATCH handler refused with a hint if the approver
// had no delegatable key for the request's provider, and the client surfaced
// that hint via alert(). D368 SPEC clause 2 keeps the post-click hint as a
// safety net but adds a pre-click disable + inline hint driven by the GET
// response's new `approverHasKey` map.
//
// Grep-based per Ⓜ3 · Node-mjs source-truth (no RTL).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const REQUEST = join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'request', 'route.ts');
const CLIENT = join(ROOT, 'src', 'app', '(dash)', 'settings', 'ai-keys', 'AiKeysClient.tsx');

const request = readFileSync(REQUEST, 'utf8');
const client = readFileSync(CLIENT, 'utf8');

test('D368 · GET /api/ai/keys/request returns approverHasKey keyed by provider', () => {
  // Handler computes approverHasKey from a scoped aiKey.findMany.
  assert.match(
    request,
    /prisma\.aiKey\.findMany\(\{[\s\S]*?ownerUserId:\s*session\.sub[\s\S]*?scope:\s*'delegatable'[\s\S]*?revokedAt:\s*null/,
    'findMany must scope by owner=session.sub, scope=delegatable, non-revoked',
  );
  assert.match(
    request,
    /provider:\s*\{\s*in:\s*providersInInbox\s*\}/,
    'findMany must filter provider by the set actually pending in the inbox (avoid scanning unrelated providers)',
  );
  // Response payload adds approverHasKey (map, defaults to false per provider).
  assert.match(
    request,
    /return NextResponse\.json\(\{[\s\S]{0,600}approverHasKey/,
    'GET response payload must include approverHasKey',
  );
  assert.match(
    request,
    /for\s*\(const provider of providersInInbox\)\s*approverHasKey\[provider\]\s*=\s*false/,
    'every pending provider gets a default false so the client can rely on the key existing',
  );
});

test('D368 · GET refuses inbox listing for non-approvers (LEADER+ gate preserved)', () => {
  // Existing D361 gate must remain — pre-check UX must not accidentally
  // widen the audience for the inbox.
  assert.match(
    request,
    /const canApprove = await hasWsRole\(session,\s*'LEADER'\)[\s\S]{0,120}status:\s*403/,
    'LEADER+ gate on GET remains intact',
  );
});

test('D368 · AiKeysClient stores approverHasKey and reads it per row', () => {
  // InboxState ready variant declares approverHasKey.
  assert.match(
    client,
    /status:\s*'ready';[\s\S]{0,200}approverHasKey:\s*Record<string,\s*boolean>/,
    'InboxState.ready declares approverHasKey: Record<string, boolean>',
  );
  // reload() sets approverHasKey from the response (with fallback to {}).
  assert.match(
    client,
    /approverHasKey:\s*data\.approverHasKey\s*\?\?\s*\{\}/,
    'setInbox on ready reads approverHasKey from response with {} fallback',
  );
  // Per-row canApproveThisRow derived from approverHasKey[r.provider].
  assert.match(
    client,
    /const canApproveThisRow\s*=\s*inbox\.approverHasKey\[r\.provider\]\s*===\s*true/,
    'per-row canApproveThisRow derived from approverHasKey[r.provider]',
  );
});

test('D368 · Approve button disables when approver lacks delegatable key + shows inline hint', () => {
  // Approve button disabled reflects canApproveThisRow.
  assert.match(
    client,
    /disabled=\{busy\[r\.id\]\s*\|\|\s*!canApproveThisRow\}/,
    'Approve button disabled includes !canApproveThisRow',
  );
  // Inline hint literal appears when !canApproveThisRow.
  assert.match(
    client,
    /\{!canApproveThisRow\s*&&\s*\([\s\S]{0,300}Cài Personal Key\s*\{r\.provider\}\s*scope=delegatable/,
    'inline hint below button when !canApproveThisRow',
  );
});

test('D368 · post-click alert(hint) safety net remains untouched (races between load and click)', () => {
  // The existing PATCH-failure alert must NOT be removed — kept as safety net.
  assert.match(
    client,
    /alert\(`Không \$\{action === 'approve' \? 'duyệt' : 'từ chối'\} được:/,
    'post-click alert-with-hint fallback preserved for race conditions',
  );
});

test('D368 · Reject button remains unconstrained by approver key state (rejection needs no delegatable key)', () => {
  // Reject disabled must NOT include !canApproveThisRow.
  // Split on `>Reject<` and grab the trailing <button …> tag that opens it.
  const rejectOpenIdx = client.indexOf('>Reject</button>');
  assert.ok(rejectOpenIdx > 0, 'Reject button block located');
  const beforeReject = client.slice(0, rejectOpenIdx);
  const lastButtonOpen = beforeReject.lastIndexOf('<button');
  const rejectBlock = client.slice(lastButtonOpen, rejectOpenIdx + '>Reject</button>'.length);
  assert.doesNotMatch(
    rejectBlock,
    /!canApproveThisRow/,
    'Reject button must not gate on approver key state',
  );
  assert.match(rejectBlock, /disabled=\{busy\[r\.id\]\}/, 'Reject disabled only on busy state');
});
