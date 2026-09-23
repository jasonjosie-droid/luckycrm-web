// K-ADS-SCANNER-UX-EXTRACT · CP-6 · Extract All endpoint contract guard.
//
// Grep-based structural check (undici MockAgent integration deferred — LKCRM has no
// mock-server infra; endpoint behavior verified via source contract + full-run guard
// in CP-9 manual QA per §7 ship report).
//
// Contract:
//   POST /api/ads-scanner/extract-domains — SSE ReadableStream (K2 · NOT EventSource)
//   Body {advertiserIds?, creativeIds?, model, skipCache?}
//   Gate order: checkFeatureApi('metaspy.ads-scanner') → requireSession →
//               getEffectiveRole → checkExtractDomainsRole (D363 · STAFF gate)
//   Preflight resolveKey positional (K3)
//   Hard cap: rejects count > 5000 (Q94 safety net · trust user, no daily budget)
//   Workspace singleton: startExtractJob returns 409 conflict if active
//   Per-model throttle table (M5) with GEMINI_THROTTLE_MS_<MODEL> env override
//   Row-atomic UPDATE: RETURNING id count = 0 → skip race
//   Cost audit via recordUsage() inside gemini-vision.ts (both SUCCESS/ERROR paths)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const ROUTE = join(ROOT, 'src', 'app', 'api', 'ads-scanner', 'extract-domains', 'route.ts');
const WRAPPER = join(ROOT, 'src', 'lib', 'ai', 'gemini-vision.ts');
const JOB_STORE = join(ROOT, 'src', 'lib', 'ads-scanner', 'extract-job-store.ts');
const GATE = join(ROOT, 'src', 'lib', 'access', 'extract-domains-gate.ts');
const MODAL = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ExtractAllModal.tsx');

const routeSrc = readFileSync(ROUTE, 'utf8');
const wrapperSrc = readFileSync(WRAPPER, 'utf8');
const storeSrc = readFileSync(JOB_STORE, 'utf8');
const gateSrc = readFileSync(GATE, 'utf8');
const modalSrc = readFileSync(MODAL, 'utf8');

test('extract-domains · SSE ReadableStream (K2) · NOT EventSource (C1)', () => {
  assert.match(routeSrc, /sseResponse\(/, 'route must delegate to sseResponse helper');
  assert.doesNotMatch(modalSrc, /new EventSource\(/, 'client must NOT use EventSource (C1)');
  assert.match(modalSrc, /res\.body\.getReader\(\)/, 'client must use fetch+ReadableStream+getReader loop');
});

test('extract-domains · gate order: checkFeatureApi → requireSession → checkExtractDomainsRole', () => {
  const idxFeature = routeSrc.indexOf("checkFeatureApi('metaspy.ads-scanner')");
  const idxSession = routeSrc.indexOf('requireSession()');
  const idxRoleGate = routeSrc.indexOf('checkExtractDomainsRole(');
  assert.ok(idxFeature > 0, 'checkFeatureApi call required');
  assert.ok(idxSession > 0, 'requireSession call required');
  assert.ok(idxRoleGate > 0, 'checkExtractDomainsRole call required (D363)');
  assert.ok(idxFeature < idxSession, 'feature gate must come before session');
  assert.ok(idxSession < idxRoleGate, 'session must come before role-specific gate');
});

test('extract-domains · resolveKey positional (K3 anchor)', () => {
  assert.match(routeSrc, /resolveKey\(\{[^}]*userId:\s*session\.sub,\s*role:\s*session\.role\s*\},\s*'gemini'\)/,
    'resolveKey must be called positional {userId, role} + provider string');
});

test('extract-domains · hard cap 5000 per invocation (Q94 typo safety · no daily budget)', () => {
  assert.match(routeSrc, /HARD_CAP_PER_CALL\s*=\s*5000/, 'route must declare HARD_CAP_PER_CALL = 5000');
  assert.match(routeSrc, /eligible\.length\s*>\s*HARD_CAP_PER_CALL/, 'route must reject count > cap');
});

test('extract-domains · workspace singleton via startExtractJob (C5 · 409 conflict)', () => {
  assert.match(routeSrc, /startExtractJob\(/, 'route must acquire via startExtractJob');
  assert.match(routeSrc, /EXTRACT_ALREADY_RUNNING/, 'route must return 409 with EXTRACT_ALREADY_RUNNING code');
  assert.match(storeSrc, /activeExtractJob\(/, 'store exposes activeExtractJob');
  assert.match(storeSrc, /endExtractJob\(/, 'store exposes endExtractJob');
});

test('extract-domains · per-model throttle table with env override (M5)', () => {
  assert.match(routeSrc, /THROTTLE_MS:\s*Record<GeminiVisionModel,\s*number>/, 'per-model throttle table declared');
  assert.match(routeSrc, /gemini-2\.5-flash-lite['"]?\s*:\s*100/, 'flash-lite = 100ms');
  assert.match(routeSrc, /gemini-2\.5-pro['"]?\s*:\s*4000/, 'pro = 4000ms (free-tier 15 RPM)');
  assert.match(routeSrc, /GEMINI_THROTTLE_MS_/, 'env override key format');
});

test('extract-domains · row-atomic UPDATE ... WHERE eligibility check (C5 race)', () => {
  assert.match(routeSrc, /UPDATE\s+"AdCreative"/, 'route must issue raw UPDATE on AdCreative');
  assert.match(routeSrc, /"extractedDomain"\s*IS\s*NULL/, 'update must guard on extractedDomain IS NULL');
  assert.match(routeSrc, /"extractedDomain"\s*=\s*'UNEXTRACTABLE'/, 'update must allow UNEXTRACTABLE + different-model re-extract (Q93 A)');
  assert.match(routeSrc, /IS\s+DISTINCT\s+FROM/, 'update must use IS DISTINCT FROM for model comparison');
});

test('extract-domains · Gemini call body shape (K11 verbatim extension pattern)', () => {
  assert.match(wrapperSrc, /generativelanguage\.googleapis\.com\/v1beta\/models/, 'wrapper must POST to v1beta Gemini endpoint');
  assert.match(wrapperSrc, /inlineData:\s*\{\s*mimeType/, 'body must carry inlineData with mimeType + base64');
  assert.match(wrapperSrc, /generationConfig:\s*\{\s*temperature:\s*0/, 'generationConfig must lock temperature=0 for deterministic domain reads');
});

test('extract-domains · parseDomainResponse validators (L8 FQDN + TLD allow-list + 253 cap)', () => {
  assert.match(wrapperSrc, /FQDN_RE\s*=\s*\/\^/, 'FQDN regex declared');
  assert.match(wrapperSrc, /TLD_ALLOW\s*=\s*new Set/, 'TLD allow-list declared');
  assert.match(wrapperSrc, /s\.length\s*>\s*253/, '253-char cap enforced');
  assert.match(wrapperSrc, /example|localhost/, 'blocklist example/localhost');
});

test('extract-domains · recordUsage always fires (M15 · success + error paths)', () => {
  const successPath = wrapperSrc.match(/status:\s*'SUCCESS'[\s\S]{0,200}recordUsage/)
    ?? wrapperSrc.match(/recordUsage[\s\S]{0,400}status:\s*'SUCCESS'/);
  const errorPath = wrapperSrc.match(/status:\s*'ERROR'[\s\S]{0,200}recordUsage/)
    ?? wrapperSrc.match(/recordUsage[\s\S]{0,600}status:\s*'ERROR'/);
  assert.ok(successPath, 'recordUsage must fire on SUCCESS');
  assert.ok(errorPath, 'recordUsage must fire on ERROR');
});

test('extract-domains-gate · D363 · STAFF scoped to assigned advertisers only', () => {
  assert.match(gateSrc, /membership\.role\s*!==\s*'STAFF'/, 'gate must recognize STAFF branch');
  assert.match(gateSrc, /session\.isElevated/, 'gate must bypass SYSTEM');
  assert.match(gateSrc, /hasAtLeast\(membership\.role,\s*'LEADER'\)/, 'LEADER+ = whole workspace');
  assert.match(gateSrc, /allowedAdvertiserIds/, 'gate returns allowedAdvertiserIds for STAFF scope');
});

test('extract-domains · modal 4-step flow (preflight · config · running · done | cancelled)', () => {
  for (const step of ["'preflight'", "'config'", "'running'", "'done'", "'cancelled'"]) {
    assert.match(modalSrc, new RegExp(step), `modal must implement step=${step}`);
  }
});

test('extract-domains · modal Step 1 shows cost estimate + model swap warn (M8)', () => {
  assert.match(modalSrc, /extract-cost-estimate/, 'Step 1 must POST /api/ads-scanner/extract-cost-estimate');
  assert.match(modalSrc, /skipCache/, 'Q93 A · skipCache checkbox present');
  assert.match(modalSrc, /Bỏ qua cache/, 'skipCache label present');
});

test('extract-domains · modal Step 3 cancelled shows Resume prefill (H7 · Q89 A)', () => {
  assert.match(modalSrc, /Extract\s+\{Math\.max\(0,\s*summary\.total\s*-\s*summary\.done\)\}\s*còn\s+lại/, 'Resume prefill count shape');
});

test('extract-domains · modal Esc handler confirms during running (H9)', () => {
  assert.match(modalSrc, /e\.key\s*[!=]==\s*'Escape'/, 'modal must handle Escape key');
  assert.match(modalSrc, /confirm\('Bạn muốn dừng/, 'Escape during running must confirm');
});

test('extract-domains · progressbar aria-valuenow + status aria-live (M23)', () => {
  assert.match(modalSrc, /role="progressbar"/, 'progress bar role');
  assert.match(modalSrc, /aria-valuenow=/, 'aria-valuenow present');
  assert.match(modalSrc, /aria-live="polite"/, 'log console aria-live');
});
