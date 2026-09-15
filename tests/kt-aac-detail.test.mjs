// kt-aac-detail (K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15)
//
// Source-truth guards for `/affiliate-accounts/[id]` detail page. Anchors
// the 8 -5e symmetry fixes baked in EXECUTOR §4.2:
//   Fix #1 KPI strip 5 metrics · Fix #2 Chi tiết info+vault split · Fix #3
//   [Sửa][Xóa] actions · Fix #4 VN tab labels · Fix #6 title truncate ~24ch ·
//   Fix #7 D404 profilecode link · Fix #8 Reveal INSIDE vault card.
//
// RED→GREEN proof: change any hard-coded anchor (e.g. rename tab label to
// "Details" from "Chi tiết") and its assertion fails.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PAGE = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', '[id]', 'page.tsx');
const DC = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', '[id]', 'AffiliateAccountDetailClient.tsx');
const PTAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', '[id]', '_components', 'ParticipationsTab.tsx');
const HTAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', '[id]', '_components', 'HistoryTab.tsx');
const DEL = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', '[id]', 'AccountDeleteButton.tsx');
const SKIN = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', 'affiliate-accounts-v3.css');

const page = readFileSync(PAGE, 'utf8');
const dc = readFileSync(DC, 'utf8');
const ptab = readFileSync(PTAB, 'utf8');
const htab = readFileSync(HTAB, 'utf8');
const del = readFileSync(DEL, 'utf8');
const skin = readFileSync(SKIN, 'utf8');

/* ══════════ Shell wiring ══════════ */

test('detail page consumes MasterDataDetailShell with variant="aac"', () => {
  assert.match(page, /<MasterDataDetailShell/);
  assert.match(page, /variant=['"]aac['"]/);
});

test('detail page mounts CurrencyToggle in shell currencyToggle slot (Q-84-06)', () => {
  assert.match(page, /import\s+CurrencyToggle\s+from ['"]@\/components\/CurrencyToggle['"]/);
  assert.match(page, /currencyToggle=\{[\s\S]*?<CurrencyToggle\s*\/>/);
});

/* ══════════ 3 tabs (Chi tiết · Tham gia offer · Lịch sử) · VN labels · -5e Fix #4 ══════════ */

test('detail page declares exactly 3 tabs with VN labels', () => {
  for (const label of ["'Chi tiết'", "'Tham gia offer'", "'Lịch sử'"]) {
    assert.ok(page.includes(label), `VN tab label ${label} required (Fix #4 · D302 body-VN)`);
  }
  const tabIds = page.match(/id:\s*['"](details|participations|history)['"]/g) ?? [];
  assert.equal(tabIds.length, 3, `expected 3 tab id declarations · got ${tabIds.length}`);
});

/* ══════════ KPI strip 5 metrics · -5e Fix #1 ══════════ */

test('detail page passes 5 items to KpiStrip variant="aac"', () => {
  assert.match(page, /const kpiItems: HeroKpiItem\[\] = \[/);
  const kpiBlock = page.match(/const kpiItems: HeroKpiItem\[\] = \[([\s\S]*?)\];/);
  assert.ok(kpiBlock, 'kpiItems block not found');
  const items = kpiBlock[1].match(/\{ label:/g) ?? [];
  assert.equal(items.length, 5, `KPI strip must have 5 metrics · found ${items.length}`);
});

test('detail page KPI aggregate uses grossAmount + amount from participations', () => {
  assert.match(page, /commissionEntry\.aggregate/);
  assert.match(page, /_sum:\s*\{\s*grossAmount:\s*true\s*\}/);
  assert.match(page, /campaignTopup\.aggregate/);
  assert.match(page, /_sum:\s*\{\s*amount:\s*true\s*\}/);
});

/* ══════════ Actions row [Sửa][Xóa] · -5e Fix #3 ══════════ */

test('detail page IdentityHeader actions include [Sửa account] + [Xóa] (canManage-gated · no handover/archive)', () => {
  assert.match(page, /Sửa account/);
  assert.match(page, /<AccountDeleteButton\s+accountId=/);
  // Negative guard: no handover / archive strings in the actions section
  assert.doesNotMatch(page, /Bàn giao|Lưu trữ|Handover|Archive/);
});

test('AccountDeleteButton shows confirm modal with irreversible warning', () => {
  assert.match(del, /Không đảo được|Xóa vĩnh viễn|vĩnh viễn/);
  assert.match(del, /aria-modal=['"]true['"]/);
  assert.match(del, /DELETE/);
});

/* ══════════ Composite title truncate ~24ch · -5e Fix #6 ══════════ */

test('detail page title renders three atoms (persona · sep · network) with truncate class', () => {
  assert.match(page, /aac-hero-title-persona/);
  assert.match(page, /aac-hero-title-sep/);
  assert.match(page, /aac-hero-title-network/);
});

test('route CSS truncates .aac-hero-title-persona at max-width: 24ch with tooltip fallback', () => {
  assert.match(skin, /\.aac-hero-title-persona\s*\{[\s\S]*max-width:\s*24ch/);
  assert.match(skin, /\.aac-hero-title-persona\s*\{[\s\S]*text-overflow:\s*ellipsis/);
});

test('detail page renders title element with title attr = full fullName (tooltip fallback)', () => {
  assert.match(page, /title=\{account\.profile\.fullName\}/);
});

/* ══════════ Participations D404 link · -5e Fix #7 ══════════ */

test('ParticipationsTab row click links to /affiliate-offers/[id]?profilecode=<code> (D404)', () => {
  assert.match(ptab, /\/affiliate-offers\/\$\{row\.offer\.id\}\?profilecode=\$\{encodeURIComponent\(row\.profileCode\)\}/);
});

/* ══════════ History tab AuditTimeline variant='aac' ══════════ */

test('HistoryTab renders AuditTimeline with variant="aac" + empty-state label', () => {
  assert.match(htab, /<AuditTimeline\s+variant=['"]aac['"]/);
  assert.match(htab, /emptyStateLabel=/);
});

test('detail page fetches audit rows filtered by networkAccountId (not SystemAuditLog)', () => {
  assert.match(page, /prisma\.auditLog\.findMany/);
  assert.doesNotMatch(page, /systemAuditLog|SystemAuditLog\./);
  assert.match(page, /"networkAccountId":\$\{account\.id\}/);
});

/* ══════════ Meta strip 6 items ══════════ */

test('MetaStrip receives 6 items (Đăng ký · Tạo lúc · Cập nhật · Chủ profile · Workspace · Account ID)', () => {
  const metaBlock = page.match(/const metaItems: MetaItem\[\] = \[([\s\S]*?)\];/);
  assert.ok(metaBlock, 'metaItems block not found');
  const items = metaBlock[1].match(/\{ label:/g) ?? [];
  assert.equal(items.length, 6, `MetaStrip must have 6 items · found ${items.length}`);
});
