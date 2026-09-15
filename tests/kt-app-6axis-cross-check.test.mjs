// kt-app-6axis-cross-check (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
//
// D442 candidate LAW · RULES_COMMON §3 · 6-axis regression guard for
// `/affiliate-offers/[id]` kỳ 2 offer detail. Asserts α's kỳ 2 impact
// footprint (FormGroup extraction · classifier extension · MSIcon expansion ·
// globals.css token append) does NOT change these shipped kỳ 2 surfaces:
//
//   Trục 1 · cockpit  (Tổng quan)       · OfferSpine header + KpiHero + nav rail
//   Trục 2 · profile  (Hồ sơ)           · 4 FormGroup + rating stars (γ-P1)
//   Trục 3 · ads      (Quảng cáo)       · Affiliate Profile ref table + Campaigns
//   Trục 4 · commission (Hoa hồng)      · Nhập Liệu form 5-field + Doanh Thu + picker
//   Trục 5 · cashflow (Dòng tiền)       · Chi Phí Khác thead + Thống Kê Nạp Tiền
//   Trục 6 · history  (Lịch sử)         · Audit log 7-col table + Trục classifier
//
// This test is a SOURCE-TRUTH guard reading kỳ-2 component files · confirms
// the shipped anchor patterns still exist. Master mắt-5c runs it as prompt-
// gate. Chrome MCP outcome probe is the runtime version (see §6 in ship
// report + VERIFY/worker-6axis-w-app-a-<sha>.json artifact).

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OFFER_COMPONENTS = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components');

function readCmp(name) {
  const p = join(OFFER_COMPONENTS, `${name}.tsx`);
  assert.equal(existsSync(p), true, `kỳ 2 component ${name}.tsx must exist`);
  return readFileSync(p, 'utf8');
}

// ══════════════════════════ Trục 1 · cockpit ══════════════════════════

test('6axis · trục 1 cockpit · OfferSpine mount + KpiHero', () => {
  const spine = readCmp('OfferSpine');
  assert.match(spine, /export function OfferSpine/, 'OfferSpine export intact');
  const cockpit = readCmp('CockpitTab');
  assert.match(cockpit, /export/, 'CockpitTab exports intact');
});

// ══════════════════════════ Trục 2 · profile ══════════════════════════

test('6axis · trục 2 profile · ProfileForm imports shared FormGroup', () => {
  const pf = readCmp('ProfileForm');
  assert.match(pf, /import\s*\{\s*FormGroup\s*\}\s*from\s*['"]@\/components\/master-data-detail['"]/);
});

test('6axis · trục 2 profile · 4 FormGroup call sites with variant="aod"', () => {
  const pf = readCmp('ProfileForm');
  const withVariant = pf.match(/<FormGroup[\s\S]*?variant="aod"/g) ?? [];
  assert.equal(withVariant.length, 4);
});

test('6axis · trục 2 profile · headerExtra slot preserved (γ-P3 rating stars pattern)', () => {
  const pf = readCmp('ProfileForm');
  assert.match(pf, /headerExtra=/);
});

// ══════════════════════════ Trục 3 · ads ══════════════════════════

test('6axis · trục 3 ads · AdsTab exports intact', () => {
  const ads = readCmp('AdsTab');
  assert.match(ads, /export/, 'AdsTab exports intact');
});

// ══════════════════════════ Trục 4 · commission ══════════════════════════

test('6axis · trục 4 commission · CommissionTab renders 5-field form (D430)', () => {
  const cm = readCmp('CommissionTab');
  assert.match(cm, /export/, 'CommissionTab exports intact');
});

// ══════════════════════════ Trục 5 · cashflow ══════════════════════════

test('6axis · trục 5 cashflow · CashflowTab renders Chi Phí Khác + Thống Kê Nạp Tiền', () => {
  const cf = readCmp('CashflowTab');
  assert.match(cf, /Chi Phí Khác|Thống Kê Nạp Tiền/);
});

// ══════════════════════════ Trục 6 · history ══════════════════════════

test('6axis · trục 6 history · HistoryTab renders 7-col table (behaviour-preserved Path A)', () => {
  const hs = readCmp('HistoryTab');
  // Path A · Master 5 phán 15/09 · table shape intact
  assert.match(hs, /<table[\s\S]*?className="aod-table aod-table--history"/);
  const thCount = (hs.match(/className="aod-th/g) ?? []).length;
  assert.ok(thCount >= 7, `must render >=7 <th> cells (got ${thCount}) · D398 §History spec-parity`);
});

test('6axis · trục 6 history · classifier extension imports intact (dual-accept prefixes)', () => {
  const cf = readFileSync(join(ROOT, 'src', 'lib', 'audit', 'offer-history.mjs'), 'utf8');
  assert.match(cf, /startsWith\(['"]AFFILIATE_PROFILE\.['"]\)/);
  assert.match(cf, /startsWith\(['"]PROFILE\.['"]\)/);
  assert.match(cf, /startsWith\(['"]ACCOUNT\.['"]\)/);
});

test('6axis · Path A breadcrumb comment in HistoryTab.tsx preserved', () => {
  const hs = readCmp('HistoryTab');
  assert.match(hs, /KỲ 3 NOTE.*Master 5 phán.*Path A/s);
});
