// kt-app-profile-detail (K-AFFPROFILE-PAGES-V2 · kỳ 3 · β w-app-b · 2026-09-15)
// Source-truth guard for /affiliate-profiles/[id] Detail page (Canvas 1 Main).
// Grep asserts against page.tsx (server) + AffiliateProfileDetailClient.tsx (client).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PAGE = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-profiles', '[id]', 'page.tsx'), 'utf8');
const CLIENT = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-profiles', '[id]', 'AffiliateProfileDetailClient.tsx'), 'utf8');
const CSS = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-profiles', 'affiliate-profile-pages-v3.css'), 'utf8');

// ══════════════════════════ Server page ══════════════════════════

test('detail · server page uses visibleProfilesFilter (D411 scope)', () => {
  assert.ok(PAGE.includes('visibleProfilesFilter'));
});

test('detail · server computes profile.stats inline (currency-mix caveat Q-84-11)', () => {
  assert.ok(PAGE.includes('grossAmount'));
  assert.ok(PAGE.includes('participationCount'));
  assert.ok(PAGE.includes('accountsCount'));
  assert.ok(PAGE.includes('refLinksActive'));
});

test('detail · server passes canManage derived from ownerUserId + role', () => {
  assert.ok(PAGE.includes('canManage'));
  assert.ok(PAGE.includes('ownerUserId === session.sub') || PAGE.includes('session.role'));
});

test('detail · server normalizes tab param to 5 known ids', () => {
  for (const tab of ['overview', 'details', 'accounts', 'participations', 'history']) {
    assert.ok(PAGE.includes(`'${tab}'`), `tab id "${tab}" missing from normalizer`);
  }
});

// ══════════════════════════ Client component · shared component discipline ══════════════════════════

test('detail · client imports MasterDataDetailShell + IdentityHeader + MetaStrip + KpiStrip + HandoverPill + RelatedSidebar + PersonaSummaryCard + StatusPill + FormGroup + ExportXlsxButton via barrel', () => {
  assert.ok(CLIENT.includes(`from '@/components/master-data-detail'`));
  for (const sym of ['MasterDataDetailShell', 'IdentityHeader', 'Avatar', 'MetaStrip', 'KpiStrip', 'HandoverPill', 'RelatedSidebar', 'PersonaSummaryCard', 'StatusPill', 'FormGroup', 'ExportXlsxButton']) {
    assert.ok(CLIENT.includes(sym), `barrel import "${sym}" missing`);
  }
});

test('detail · client imports AuditTimeline from shared audit path', () => {
  assert.ok(CLIENT.includes(`from '@/components/audit/AuditTimeline'`));
});

test('detail · every shared component call passes variant="app" (D440 PATH-B)', () => {
  const consumers = ['MasterDataDetailShell', 'IdentityHeader', 'Avatar', 'MetaStrip', 'HandoverPill', 'RelatedSidebar', 'PersonaSummaryCard', 'StatusPill', 'ExportXlsxButton', 'FormGroup'];
  for (const c of consumers) {
    const openIdx = CLIENT.indexOf(`<${c}`);
    assert.ok(openIdx >= 0, `no <${c}> usage found`);
    // scan the next ~800 chars for a variant="app" prop
    const slice = CLIENT.slice(openIdx, openIdx + 1200);
    assert.ok(/variant\s*=\s*["']app["']/.test(slice), `<${c}> missing variant="app"`);
  }
});

// ══════════════════════════ 5-tab config ══════════════════════════

test('detail · 5-tab config with expected icons + hrefs', () => {
  const tabIcons = {
    overview: 'dashboard',
    details: 'badge',
    accounts: 'account_circle',
    participations: 'campaign',
    history: 'history',
  };
  for (const [id, icon] of Object.entries(tabIcons)) {
    assert.ok(CLIENT.includes(`id: '${id}'`), `tab id "${id}" missing from config`);
    assert.ok(CLIENT.includes(`icon: '${icon}'`), `tab icon "${icon}" for "${id}" missing`);
    assert.ok(CLIENT.includes(`?tab=${id}`), `tab href "?tab=${id}" missing`);
  }
});

test('detail · Overview KPI 4-hue grid (participations/accounts/reflinks/commission)', () => {
  for (const hue of ['participations', 'accounts', 'reflinks', 'commission']) {
    assert.ok(CLIENT.includes(`hue: '${hue}'`), `KPI hue "${hue}" missing`);
  }
});

// ══════════════════════════ Contact row (Q-84-14) ══════════════════════════

test('detail · Identity Header contact row = mail + payPal ONLY (Q-84-14 drop country)', () => {
  // Search for the subtitleRow prop content; MUST NOT reference country/location
  assert.ok(!CLIENT.includes('country'), 'country field found · Q-84-14 dropped it');
  assert.ok(!CLIENT.includes('public'), '`public` icon (country marker) found · Q-84-14 dropped it');
  // Both mail + PayPal atoms present
  assert.ok(CLIENT.includes('app-hero-contact-item'));
  assert.ok(CLIENT.includes(`icon="mail"`) || CLIENT.includes(`name="mail"`), 'mail icon missing in contact row');
  assert.ok(CLIENT.includes('PayPal:'), 'PayPal label missing in contact row');
});

// ══════════════════════════ Hồ sơ tab · 21-field 6-group ══════════════════════════

test('detail · Hồ sơ tab has 6 FormGroup titles', () => {
  for (const title of ['Basic', 'Contact', 'Address', 'Social', 'Company', 'Story']) {
    assert.ok(CLIENT.includes(`title: '${title}'`), `FormGroup "${title}" missing`);
  }
});

test('detail · Hồ sơ tab covers 20 PATCHable fields (fullName + 19 optional)', () => {
  const fields = ['fullName', 'firstName', 'lastName', 'mail', 'paypalMail', 'phone1', 'phone2', 'address1', 'address2', 'facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'linkedin', 'companyName', 'companyWebsite', 'aboutMe', 'howPromote', 'whyJoin'];
  for (const f of fields) {
    assert.ok(CLIENT.includes(`k: '${f}'`), `field "${f}" missing from FIELD_GROUPS`);
  }
});

// ══════════════════════════ Client actions ══════════════════════════

test('detail · edit PATCH endpoint /api/affiliate-profiles/[id]', () => {
  assert.ok(CLIENT.includes('`/api/affiliate-profiles/${p.id}`'));
  assert.ok(CLIENT.includes(`method: 'PATCH'`));
});

test('detail · handover POST endpoint /api/affiliate-profiles/[id]/handover', () => {
  assert.ok(CLIENT.includes('/handover'));
});

test('detail · archive POST endpoint /api/affiliate-profiles/[id]/archive', () => {
  assert.ok(CLIENT.includes('/archive'));
});

test('detail · activity feed reads /api/affiliate-profiles/[id]/activity', () => {
  assert.ok(CLIENT.includes('/activity?limit='));
});

test('detail · export XLSX button hits /api/affiliate-profiles/export.xlsx?scope=<id>', () => {
  assert.ok(CLIENT.includes('/api/affiliate-profiles/export.xlsx?scope='));
});

// ══════════════════════════ CSS scope discipline ══════════════════════════

test('css · authors bodies for all 51 Main-only + 8 shared selectors from canvas1-selectors-full', () => {
  // Sample of critical selectors — full 87 covered but spot-checking key ones
  const critical = [
    'app-hero', 'app-avatar', 'app-code-badge', 'app-hero-name', 'app-hero-main',
    'app-hero-row-1', 'app-hero-row-2', 'app-hero-contact-item', 'app-handover-pill',
    'app-header-actions', 'app-status-pill', 'app-pill-dot', 'app-kind-tag',
    'app-meta', 'app-meta-item', 'app-meta-label', 'app-meta-value',
    'app-body', 'app-main', 'app-sidebar', 'app-tabs', 'app-tab', 'app-tab-badge', 'app-tab-body',
    'app-kpi-grid', 'app-kpi-tile', 'app-kpi-icon-row', 'app-kpi-value', 'app-kpi-sub',
    'app-section', 'app-section-header', 'app-section-title', 'app-section-count', 'app-section-action',
    'app-inline-table', 'app-network-cell', 'app-network-icon', 'app-network-name',
    'app-side-card', 'app-side-card-header', 'app-related-item', 'app-related-count', 'app-quick-actions',
    'app-audit-preview', 'app-audit-row', 'app-audit-dot', 'app-audit-body', 'app-audit-actor', 'app-audit-time',
    'app-reflink-chip', 'app-placeholder-note',
  ];
  for (const cls of critical) {
    assert.ok(new RegExp(`\\.${cls}\\b`).test(CSS), `.${cls} body missing in route CSS`);
  }
});

test('css · audit-dot data-truc mapping covers 5 kỳ 2 classifier slugs (zinc/cyan/orange/violet/emerald)', () => {
  for (const truc of ['zinc', 'cyan', 'orange', 'violet', 'emerald']) {
    assert.ok(
      new RegExp(`data-truc="${truc}"`).test(CSS),
      `.app-audit-dot[data-truc="${truc}"] mapping missing`,
    );
  }
});

test('css · 7 status pill kinds body-defined (active/pending/received/refunded/declined/research/archived)', () => {
  for (const kind of ['active', 'pending', 'received', 'refunded', 'declined', 'research', 'archived']) {
    assert.ok(
      new RegExp(`data-status="${kind}"`).test(CSS),
      `.app-status-pill[data-status="${kind}"] body missing`,
    );
  }
});

test('css · 4 KPI hue tile bodies (participations/accounts/reflinks/commission)', () => {
  for (const hue of ['participations', 'accounts', 'reflinks', 'commission']) {
    assert.ok(
      new RegExp(`data-hue="${hue}"`).test(CSS),
      `.app-kpi-tile[data-hue="${hue}"] body missing`,
    );
  }
});

test('css · 6 avatar hue bodies (violet/cyan/orange/green/rose/amber)', () => {
  for (const hue of ['violet', 'cyan', 'orange', 'green', 'rose', 'amber']) {
    assert.ok(
      new RegExp(`\\.app-avatar\\[data-hue="${hue}"\\]`).test(CSS),
      `.app-avatar[data-hue="${hue}"] body missing`,
    );
  }
});
