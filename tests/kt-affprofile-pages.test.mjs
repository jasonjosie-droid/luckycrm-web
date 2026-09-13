#!/usr/bin/env node
// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D412 · D423 · D403 · D148 THỪA KẾ
// Source-truth guard: 5 new page files exist · nav +2 Operations items · pickers
// are SELECT-ONLY (no create action). Reads the real TSX + nav-data source.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

test('kt-affprofile-pages · 5 page files exist (D412 · D423)', () => {
  const PAGES = [
    'src/app/(dash)/affiliate-profiles/page.tsx',
    'src/app/(dash)/affiliate-profiles/new/page.tsx',
    'src/app/(dash)/affiliate-profiles/[id]/page.tsx',
    'src/app/(dash)/affiliate-accounts/page.tsx',
    'src/app/(dash)/affiliate-accounts/[id]/page.tsx',
  ];
  for (const p of PAGES) {
    assert.ok(existsSync(R(p)), `[M2] ${p} phải tồn tại`);
  }
});

test('kt-affprofile-pages · nav-data has 2 Operations items (Affiliate Profiles + Accounts)', () => {
  const nav = READ('src/components/shell/nav-data.ts');
  assert.match(nav, /href:\s*['"]\/affiliate-profiles['"]/, '[M2] nav-data phải có /affiliate-profiles item');
  assert.match(nav, /href:\s*['"]\/affiliate-accounts['"]/, '[M2] nav-data phải có /affiliate-accounts item');
});

test('kt-affprofile-pages · nav/pages registry parity for both routes (D148 sổ đăng ký)', () => {
  const reg = READ('src/lib/nav/pages.ts');
  assert.match(reg, /['"]\/affiliate-profiles['"]/, '[M2] pages registry phải có /affiliate-profiles');
  assert.match(reg, /['"]\/affiliate-accounts['"]/, '[M2] pages registry phải có /affiliate-accounts');
});

test('kt-affprofile-pages · AffiliateProfilePicker is SELECT-ONLY (no POST create · D412 GUARD)', () => {
  const picker = READ('src/components/pickers/AffiliateProfilePicker.tsx');
  // Picker MUST fetch (GET) but MUST NOT POST /api/affiliate-profiles (create).
  // Create surface is /affiliate-profiles/new (a distinct client component).
  assert.doesNotMatch(
    picker,
    /method:\s*['"]POST['"][\s\S]{0,120}['"]\/api\/affiliate-profiles['"]/,
    '[M2 · D412 GUARD] AffiliateProfilePicker phải KHÔNG POST tạo profile — sole create surface là /affiliate-profiles/new',
  );
  // Must delegate creation via Link to /affiliate-profiles/new in emptyState.
  assert.match(picker, /\/affiliate-profiles\/new/, '[M2] picker emptyState phải link tới /affiliate-profiles/new');
});

test('kt-affprofile-pages · RefLinkPicker fetches participations only, active-filter, single-select (D425)', () => {
  const picker = READ('src/components/pickers/RefLinkPicker.tsx');
  assert.match(picker, /\/api\/offers\/\$\{[^}]+\}\/participations/, '[M2] RefLinkPicker fetches /api/offers/[id]/participations');
  // D425: CID → ONE RefLink. onApply must pick items[0] if multi-select.
  assert.match(picker, /items\[0\]/, '[M2 · D425] RefLinkPicker onApply must select single link');
  // Only surfaces active links.
  assert.match(picker, /if \(!l\.active\)/, '[M2] RefLinkPicker filters out inactive links');
});

test('kt-affprofile-pages · new-page form uses cn-safe className (no template-literal ternary · G-24c)', () => {
  const src = READ('src/app/(dash)/affiliate-profiles/new/AffiliateProfileNewClient.tsx');
  // G-24c: className must not contain ${…} interpolation that Tailwind extractor
  // cannot see. Verify by grepping for `className={\`` with ${} inside.
  const bad = /className=\{`[^`]*\$\{[^}]+\}[^`]*`\}/.exec(src);
  assert.equal(bad, null, `[M2 · G-24c] AffiliateProfileNewClient.tsx phải KHÔNG có template-literal className (found: ${bad?.[0]})`);
});
