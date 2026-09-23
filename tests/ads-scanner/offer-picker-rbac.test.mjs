// K-ADS-SCANNER-UX-EXTRACT · CP-5 · D359 · Ads Scanner offer picker RBAC guard.
//
// D359 contract:
//   STAFF                     → assignedEmployeeId = self · scope='mine' only
//   LEADER | FOUNDER | SYSTEM → scope 'mine' | 'all' · default 'all' · Q90 dropped 'team'
//
// Grep-based structural check (LKCRM has no RTL/session-mock infra):
//   (a) src/lib/offers/scanner-picker.ts branches by role via hasAtLeast(m.role, 'LEADER')
//       or session.isElevated; STAFF branch scopes by employeeId (Employee.findFirst per ws).
//   (b) STAFF-only allowed = ['mine']; LEADER/FOUNDER/SYSTEM allowed = ['mine', 'all'].
//   (c) OfferPicker.tsx only renders scope switcher when allowed.includes('all') AND
//       allowed.includes('mine') (LEADER+ path).
//   (d) OfferPicker.tsx empty state selects STAFF-vs-workspace copy via allowed.length===1.
//   (e) Endpoint gate: /api/affiliate-offers/domains-for-scanner enforces
//       checkFeatureApi('metaspy.ads-scanner') + requireSession + delegates to
//       fetchScannerOffers.
//   (f) Base WHERE filters: workspaceId + parentOfferId=null + landingDomain≠'' +
//       status NOT IN ('BLACKLISTED', 'DISABLED') — D359 GUARD.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const HELPER = join(ROOT, 'src', 'lib', 'offers', 'scanner-picker.ts');
const ENDPOINT = join(ROOT, 'src', 'app', 'api', 'affiliate-offers', 'domains-for-scanner', 'route.ts');
const PICKER = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'OfferPicker.tsx');

const helperSrc = readFileSync(HELPER, 'utf8');
const endpointSrc = readFileSync(ENDPOINT, 'utf8');
const pickerSrc = readFileSync(PICKER, 'utf8');

test('D359 · scanner-picker.ts branches STAFF vs LEADER+/SYSTEM via hasAtLeast', () => {
  assert.match(helperSrc, /hasAtLeast\(membership\.role,\s*'LEADER'\)/, 'must gate LEADER+ via hasAtLeast');
  assert.match(helperSrc, /session\.isElevated/, 'must recognize SYSTEM bypass');
  assert.match(helperSrc, /membership\?\.role\s*!==\s*'STAFF'/, 'must forbid non-STAFF/non-privileged');
});

test('D359 · STAFF allowed=["mine"] only', () => {
  assert.match(helperSrc, /isPrivileged\s*\?\s*\['mine',\s*'all'\]\s*:\s*\['mine'\]/, 'allowed scope shape per role must be [mine,all] for privileged, [mine] for STAFF');
});

test('D359 · default scope for LEADER+ = "all"; STAFF forced "mine"', () => {
  assert.match(helperSrc, /defaultScope[^;]*isPrivileged\s*\?\s*'all'\s*:\s*'mine'/, 'default scope selection must depend on isPrivileged');
});

test('D359 · Employee lookup per workspace × user (go-live-3f X1d)', () => {
  assert.match(helperSrc, /prisma\.employee\.findFirst[\s\S]{0,120}workspaceId:\s*wsId,\s*userId:\s*session\.sub/, 'employee lookup shape');
});

test('D359 · base WHERE filters (workspaceId + parentOfferId=null + landingDomain≠"" + status NOT IN BLACKLISTED/DISABLED)', () => {
  assert.match(helperSrc, /workspaceId:\s*wsId/, 'WHERE must scope by workspaceId');
  assert.match(helperSrc, /parentOfferId:\s*null/, 'WHERE must exclude child refCode offers');
  assert.match(helperSrc, /landingDomain:\s*\{\s*not:\s*''\s*\}/, "WHERE must exclude landingDomain=''");
  assert.match(helperSrc, /status:\s*\{\s*notIn:\s*\['BLACKLISTED',\s*'DISABLED'\]\s*\}/, 'WHERE must exclude blacklisted/disabled');
});

test('D359 · endpoint gate = checkFeatureApi + requireSession + fetchScannerOffers', () => {
  assert.match(endpointSrc, /checkFeatureApi\('metaspy\.ads-scanner'\)/, 'endpoint must feature-gate on metaspy.ads-scanner');
  assert.match(endpointSrc, /requireSession\(\)/, 'endpoint must requireSession');
  assert.match(endpointSrc, /fetchScannerOffers\(/, 'endpoint must delegate to fetchScannerOffers helper');
});

test('D359 · OfferPicker renders scope switcher only when both mine+all allowed (LEADER+)', () => {
  assert.match(pickerSrc, /showScopeSwitcher\s*=\s*allowed\.includes\('all'\)\s*&&\s*allowed\.includes\('mine'\)/, 'scope switcher must guard on allowed.includes(all) && allowed.includes(mine)');
});

test('D359 · OfferPicker STAFF empty state (allowed.length === 1)', () => {
  assert.match(pickerSrc, /allowed\.length === 1[\s\S]{0,80}allowed\[0\] === 'mine'/, 'STAFF empty branch predicate');
  assert.match(pickerSrc, /liên hệ Leader/, 'STAFF empty copy must include "liên hệ Leader"');
  assert.match(pickerSrc, /\/affiliate-offers/, 'STAFF empty must link to /affiliate-offers');
});

test('D359 · OfferPicker workspace-empty state links to /affiliate-offers/new', () => {
  assert.match(pickerSrc, /\/affiliate-offers\/new/, 'workspace-empty must link to Create Project');
  assert.match(pickerSrc, /Tạo dự án mới/, 'workspace-empty copy must include Tạo dự án mới');
});

test('D359 · Q90 drop Team scope · no "team" scope value in executable code (comments allowed)', () => {
  // Strip comments before scan — Q90 rationale may be documented in header comments.
  const strip = (src) => src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  assert.doesNotMatch(strip(helperSrc), /'team'/, 'Q90 dropped team scope · scanner-picker executable code must not reference it');
  assert.doesNotMatch(strip(pickerSrc), /'team'/, 'Q90 dropped team scope · OfferPicker executable code must not reference it');
});
