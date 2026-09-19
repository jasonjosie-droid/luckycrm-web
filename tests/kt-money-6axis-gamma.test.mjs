// K-MONEY-GRAIN kỳ 4 · γ · 6-axis static regression guard (D443 LAW · ARCH §10).
// γ touched src/lib/cockpit/fetch-data.ts, tab-view-loaders.ts (loader signature
// widened) and offer-detail CommissionTab / AdsTab / OfferCockpitView. This
// static guard asserts the six-tab consumers of /affiliate-offers/[id] still
// carry the anchoring markers that a live 6-axis Chrome MCP probe verifies.
//
// A regression on any axis fails this test; the live probe artifact
// (plans/20260918-money-grain/VERIFY/worker-6axis-w-money-g-*.{json,png})
// records the post-deploy signature-match.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-MONEY-GRAIN γ · 6-axis static regression guard');

console.log('\n[1] cockpit (Tổng quan) · src/components/cockpit/OfferCockpitView.tsx');
{
  const src = READ('src/components/cockpit/OfferCockpitView.tsx');
  has(src, 'aod-affprof__row', 'affiliate-profiles row class preserved');
  has(src, 'buildRefHref', 'ref link builder still wired');
  has(src, 'aod-owner-chip', 'M4 owner-chip added (additive · non-breaking)');
}

console.log('\n[2] profile (Hồ sơ) · src/app/(dash)/affiliate-offers/[id]/_components/ProfileTab.tsx');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/ProfileTab.tsx');
  // Must still import ProfileForm — kỳ 3 baseline anatomy.
  has(src, 'ProfileForm', 'ProfileTab still mounts ProfileForm (kỳ 3 anatomy)');
}

console.log('\n[3] ads (Quảng cáo) · src/app/(dash)/affiliate-offers/[id]/_components/AdsTab.tsx');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/AdsTab.tsx');
  has(src, 'aod-table--campaigns', 'campaigns table class preserved');
  has(src, 'aod-owner-chip', 'M4 owner-chip added on ref rows');
  has(src, '/api/export/campaigns', 'Export XLSX anchor still targets /api/export/campaigns');
  has(src, 'Export XLSX', 'button label reads Export XLSX (post-M1)');
}

console.log('\n[4] commission (Hoa hồng) · src/app/(dash)/affiliate-offers/[id]/_components/CommissionTab.tsx');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/CommissionTab.tsx');
  has(src, 'aod-comm-entry', 'Nhập Liệu form wrapper class preserved (5-field D430)');
  has(src, 'aod-table--doanh-thu', 'Doanh Thu table class preserved');
  has(src, 'Link Ref', 'Link Ref column header present (D424)');
  has(src, 'CommissionEntryForm', 'form component still mounted');
}

console.log('\n[5] cashflow (Dòng tiền) · src/app/(dash)/affiliate-offers/[id]/_components/CashflowTab.tsx');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/CashflowTab.tsx');
  // Anchor markers for the two required tables — spec:cashflow anatomy.
  has(src, /Chi Ph[íi]/, 'Chi Phí Khác section anchor present');
  has(src, /Th[oố]ng K[eê] N[aạ]p Ti[eề]n/, 'Thống Kê Nạp Tiền section anchor present');
}

console.log('\n[6] history (Lịch sử) · src/app/(dash)/affiliate-offers/[id]/_components/HistoryTab.tsx');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/HistoryTab.tsx');
  // Classifier import unchanged — γ did not touch offer-history.mjs (α owns M6).
  has(src, 'classifyAuditRow', 'HistoryTab uses shared classifyAuditRow');
}

console.log('\n[loader] src/lib/cockpit/tab-view-loaders.ts · loadCommissionByPeriod signature');
{
  const src = READ('src/lib/cockpit/tab-view-loaders.ts');
  has(src, 'export type CommByPeriod', 'CommByPeriod type still exported');
  has(src, 'export async function loadCommissionByPeriod', 'loader signature preserved');
  // The 4 legacy fields must remain (grain shift is additive).
  has(src, 'earnedMonth: string', 'earnedMonth field kept');
  has(src, 'status: string', 'status field kept');
  has(src, 'grossUsd: number', 'grossUsd field kept');
  has(src, 'lastReceivedAt: Date | null', 'lastReceivedAt kept');
}

console.log('\n[loader] src/lib/cockpit/fetch-data.ts · CockpitRefRow builder');
{
  const src = READ('src/lib/cockpit/fetch-data.ts');
  has(src, 'const refRows: CockpitRefRow[] = refs', 'refRows builder still typed CockpitRefRow[]');
  has(src, 'refId: r.id', 'refId field kept');
  has(src, 'cidCount: accs.length', 'cidCount field kept');
  has(src, 'profileCode', 'profileCode wired');
  has(src, 'ownerName', 'ownerName wired');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
