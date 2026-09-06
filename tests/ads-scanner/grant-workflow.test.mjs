// K-ADS-SCANNER-UX-EXTRACT · CP-7 · D361 STAFF request AI key grant workflow.
//
// Contract:
//   Endpoints:
//     GET  /api/ai/keys/probe?provider=<p>       — session-scoped resolveKey wrapper
//     POST /api/ai/keys/request  { provider }    — STAFF-initiated PENDING insertion
//                                                  + fireAiKeyRequestAlert (K7)
//     GET  /api/ai/keys/request                  — LEADER/FOUNDER inbox
//     PATCH /api/ai/keys/request/[id] { action } — approve | reject transition
//     DELETE /api/ai/keys/request/[id]           — STAFF cancel own PENDING
//   UI: /settings/ai-keys renders AiKeysClient inbox with Approve/Reject.
//   GrantRequestButton renders inside ExtractAllModal Step 0 when probe returns
//   available=false; disabled + "Đã yêu cầu" label when pendingRequest present.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const PROBE = join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'probe', 'route.ts');
const REQ_ROUTE = join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'request', 'route.ts');
const REQ_ID_ROUTE = join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'request', '[id]', 'route.ts');
const ALERT_HELPER = join(ROOT, 'src', 'lib', 'notifications', 'ai-key-request-alert.ts');
const AI_KEYS_PAGE = join(ROOT, 'src', 'app', '(dash)', 'settings', 'ai-keys', 'page.tsx');
const AI_KEYS_CLIENT = join(ROOT, 'src', 'app', '(dash)', 'settings', 'ai-keys', 'AiKeysClient.tsx');
const GRANT_BTN = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'GrantRequestButton.tsx');

const probeSrc = readFileSync(PROBE, 'utf8');
const reqSrc = readFileSync(REQ_ROUTE, 'utf8');
const reqIdSrc = readFileSync(REQ_ID_ROUTE, 'utf8');
const alertHelperSrc = readFileSync(ALERT_HELPER, 'utf8');
const pageSrc = readFileSync(AI_KEYS_PAGE, 'utf8');
const clientSrc = readFileSync(AI_KEYS_CLIENT, 'utf8');
const grantBtnSrc = readFileSync(GRANT_BTN, 'utf8');

test('D361 · probe route walks personal → delegated → env → pendingRequest fallback', () => {
  assert.match(probeSrc, /canOwnAiKey/, 'probe must check canOwnAiKey for personal-key path');
  assert.match(probeSrc, /aiKeyGrant\.findFirst/, 'probe must check delegated grants');
  assert.match(probeSrc, /LP_AI_KEY_STRICT/, 'probe must respect strict-mode env');
  assert.match(probeSrc, /aiKeyRequest\.findFirst[\s\S]{0,120}status:\s*'PENDING'/, 'probe must surface pendingRequest when unavailable');
});

test('D361 · POST /request creates PENDING + fires Alert (idempotent on race)', () => {
  assert.match(reqSrc, /prisma\.aiKeyRequest\.create/, 'POST /request must insert AiKeyRequest');
  assert.match(reqSrc, /status:\s*'PENDING'/, 'POST /request status=PENDING');
  assert.match(reqSrc, /fireAiKeyRequestAlert/, 'POST /request must fire Alert helper');
  assert.match(reqSrc, /findFirst[\s\S]{0,120}status:\s*'PENDING'/, 'POST /request must dedupe existing PENDING (idempotent)');
});

test('D361 · GET /request scoped to workspace + PENDING · LEADER+ only', () => {
  assert.match(reqSrc, /hasWsRole\(session,\s*'LEADER'\)/, 'GET /request must gate on LEADER+');
  assert.match(reqSrc, /workspaceId:\s*wsId,\s*status:\s*'PENDING'/, 'GET /request scopes to (workspaceId, PENDING)');
});

test('D361 · PATCH /request/[id] approve → APPROVED + AiKeyGrant upsert', () => {
  // Handler validates action ∈ {approve, reject} then branches on reject; approve is the
  // fallthrough after the reject-early-return.
  assert.match(reqIdSrc, /action !== 'approve' && action !== 'reject'/, 'PATCH must accept only approve|reject');
  assert.match(reqIdSrc, /aiKeyGrant\.upsert/, 'approve must upsert AiKeyGrant');
  assert.match(reqIdSrc, /scope:\s*'delegatable'/, 'approve must require delegatable-scope key on responder');
  assert.match(reqIdSrc, /'APPROVED'/, 'approve transitions request status to APPROVED');
});

test('D361 · PATCH /request/[id] reject → REJECTED (no grant created)', () => {
  const rejectBranch = reqIdSrc.match(/if\s*\(action === 'reject'\)[\s\S]*?return NextResponse\.json[\s\S]*?\}\);/);
  assert.ok(rejectBranch, 'reject branch extractable');
  assert.match(rejectBranch[0], /'REJECTED'/, 'reject transitions status');
  assert.doesNotMatch(rejectBranch[0], /aiKeyGrant\./, 'reject must NOT touch AiKeyGrant');
});

test('D361 · DELETE /request/[id] · STAFF cancels own PENDING → CANCELLED', () => {
  assert.match(reqIdSrc, /export async function DELETE/, 'DELETE handler present');
  assert.match(reqIdSrc, /requesterId !== session\.sub/, 'DELETE guards ownership');
  assert.match(reqIdSrc, /'CANCELLED'/, 'DELETE transitions to CANCELLED');
});

test('D361 · Alert helper embeds workspaceId in meta JSON (MASTER Ⓜnote)', () => {
  assert.match(alertHelperSrc, /type:\s*'ai_key_request'/, 'Alert.type new kind');
  assert.match(alertHelperSrc, /meta:/, 'Alert row must carry meta JSON');
  assert.match(alertHelperSrc, /workspaceId/, 'meta must include workspaceId (LEADER inbox filter)');
  assert.match(alertHelperSrc, /requestId/, 'meta must include requestId (for cross-ref resolve)');
});

test('D361 · Alert helper resolveAiKeyRequestAlert flips status on decide', () => {
  assert.match(alertHelperSrc, /resolveAiKeyRequestAlert/, 'resolver helper exported');
  assert.match(alertHelperSrc, /status:\s*'RESOLVED'/, 'resolver flips Alert.status to RESOLVED');
});

test('D361 · /settings/ai-keys page requireSession + AiKeysClient render', () => {
  assert.match(pageSrc, /requireSession\(\)/, 'page.tsx must requireSession gate');
  assert.match(pageSrc, /<AiKeysClient\s*\/>/, 'page.tsx must render <AiKeysClient />');
});

test('D361 · AiKeysClient inbox — Approve + Reject wire · reload after decide', () => {
  assert.match(clientSrc, /\/api\/ai\/keys\/request/, 'client fetches GET /api/ai/keys/request');
  assert.match(clientSrc, /decide\([^,]+,\s*'approve'\)/, 'Approve button wires decide(id, "approve")');
  assert.match(clientSrc, /decide\([^,]+,\s*'reject'\)/, 'Reject button wires decide(id, "reject")');
  assert.match(clientSrc, /reload/, 'client must reload after decide');
  assert.match(clientSrc, /forbidden/, 'client must surface 403 forbidden for STAFF (LEADER-only inbox)');
});

test('D361 · GrantRequestButton probes for pendingRequest → disables + relabels', () => {
  assert.match(grantBtnSrc, /pendingRequest/, 'GrantRequestButton reads pendingRequest from probe');
  assert.match(grantBtnSrc, /Đã yêu cầu/, 'button label switches to "Đã yêu cầu (chờ Leader duyệt)"');
  assert.match(grantBtnSrc, /disabled=\{busy \|\| pending === true\}/, 'button disabled after request or during in-flight');
});
