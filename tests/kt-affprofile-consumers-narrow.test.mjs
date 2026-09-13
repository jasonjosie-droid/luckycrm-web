#!/usr/bin/env node
// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D434 · D438 Path C
// Grep=0 guard for DROPPED tokens ONLY. Path C keeps parentOfferId/refCode/
// childOffers/GoogleAdsAccount.affiliateOfferId NULLABLE and DEFERRED to kỳ 4
// K-MONEY-GRAIN + kỳ 5 K-CAMPAIGN-PAY — those tokens are ALLOWED to persist
// in src/ post-M2 and MUST NOT be checked here (flag as K-MONEY-GRAIN debt).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const CWD = process.cwd();
const SRC_DIR = resolve(CWD, 'src');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next' || name === 'pandora') continue;
      walk(abs, out);
    } else if (/\.(ts|tsx|mts|mjs|js)$/.test(name)) {
      out.push(abs);
    }
  }
  return out;
}

// DROPPED tokens per D434 Q-AOD-12 a-FULL — grep must be zero across src/.
// K-TRAFFIC-V2 TC1-TC4 helpers (GLOSSARY §16 · computeTC1..4) are a SEPARATE
// concept and MUST NOT trigger this guard (D434 GUARD · anchor test name uses
// 'CRITERIA' not 'tc[1-4]').
const DROPPED_TOKENS = [
  { name: 'regEmail', pattern: /\bregEmail\b/ },
  { name: 'kycName', pattern: /\bkycName\b/ },
  { name: 'walletType', pattern: /\bwalletType\b/ },
  { name: 'walletAddress', pattern: /\bwalletAddress\b/ },
  { name: 'registeredAt-on-offer', pattern: /\bregisteredAt\b/, scopePath: 'src/lib/aos-sheet/writers/project.ts' },
  { name: 'regPasswordEnc', pattern: /\bregPasswordEnc\b/ },
  { name: 'ppcStatus', pattern: /\bppcStatus\b/ },
  { name: 'AffiliateOfferCriterion', pattern: /\bAffiliateOfferCriterion\b/ },
  { name: 'affiliateOfferCriterion', pattern: /\baffiliateOfferCriterion\b/ },
  { name: "'CRITERIA'", pattern: /['"]CRITERIA['"]/ },
  { name: "'PPC_STATUS'", pattern: /['"]PPC_STATUS['"]/ },
];

// Descriptor entity + comment context files still legitimately mention some of
// these tokens (in comments explaining the drop or in registered but retired
// descriptors). Whitelist those with narrow reason.
const EXEMPT_PATHS = new Set([
  // Historical drop migration file — its whole purpose is dropping these tokens.
  resolve(SRC_DIR, '..', 'prisma', 'migrations', '20260913155518_k_affprofile_model_2_drop_legacy', 'migration.sql'),
  // K-AFFPROFILE-CONSUMER-SWEEP debt owned by γ skin block per D416 · D398:
  //   ProfileForm.tsx + ProfileTab.tsx still render the 5 legacy account fields
  //   + ppcStatus + criteria section. γ strips them in K-AOD-γ (post-M2). M1
  //   SHIP §Notes acknowledged this debt; the server-side EDITABLE_TAY_THUAN
  //   already rejects the fields (400 no-change · verified by kt-k7b-offer
  //   (h)) so the client-side render is harmless until γ lands.
  resolve(SRC_DIR, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileForm.tsx'),
  resolve(SRC_DIR, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileTab.tsx'),
]);

const srcFiles = walk(SRC_DIR).filter((f) => !EXEMPT_PATHS.has(f));

test('kt-affprofile-consumers-narrow · grep=0 for D434 DROPPED tokens across src/', () => {
  // NOTE: registeredAt is a generic column name used by other tables
  // (AffiliateNetworkAccount also has registeredAt). Only assert its drop at
  // scoped path (aos-sheet writer where it belonged to AffiliateOffer).
  const violations = [];
  for (const f of srcFiles) {
    const rel = relative(CWD, f).replace(/\\/g, '/');
    const src = readFileSync(f, 'utf8');
    // Strip line and block comments so historical mentions in doc comments
    // don't trigger the guard (this test is about live references only).
    const stripped = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const tok of DROPPED_TOKENS) {
      if (tok.scopePath && !rel.endsWith(tok.scopePath.replace(/\\/g, '/'))) continue;
      if (tok.pattern.test(stripped)) {
        // AffiliateNetworkAccountEntity legitimately declares { key: 'registeredAt' } etc.
        // But its own key set does NOT overlap with the D434 dropped tokens
        // (regEmail/kycName/walletType/walletAddress/regPasswordEnc/ppcStatus/
        // AffiliateOfferCriterion). If a match occurs here it's a real leftover.
        violations.push({ file: rel, token: tok.name });
      }
    }
  }
  assert.equal(
    violations.length, 0,
    `[M2 · D434 · Path C narrow] ${violations.length} live references to DROPPED tokens found:\n  ${violations.map(v => `${v.file} → ${v.token}`).join('\n  ')}`
  );
});

test('kt-affprofile-consumers-narrow · K-MONEY-GRAIN + K-CAMPAIGN-PAY deferred tokens are ALLOWED to persist', () => {
  // Documentation-only test: assert that at least ONE reference to each
  // deferred token still exists in src/ (proving Path C defer is intentional).
  // Flip to grep=0 when kỳ 4/5 land their drop migrations. Marker for that
  // future kỳ to update this assertion after their drop.
  const DEFERRED_TOKENS = [
    'parentOfferId',    // K-MONEY-GRAIN (kỳ 4): dropped alongside analytics rewrite
    'refCode',          // K-MONEY-GRAIN (kỳ 4): dropped alongside AOS commission-a 4-key rewrite
    'childOffers',      // K-MONEY-GRAIN (kỳ 4): _count.childOffers → participations rename
    'affiliateOfferId', // K-CAMPAIGN-PAY (kỳ 5): AdsTab data plumb + GoogleAdsAccount col drop
  ];
  for (const tok of DEFERRED_TOKENS) {
    let found = false;
    for (const f of srcFiles) {
      const src = readFileSync(f, 'utf8');
      if (new RegExp(`\\b${tok}\\b`).test(src)) { found = true; break; }
    }
    assert.ok(found, `[M2 Path C · D438] deferred token '${tok}' expected to still exist post-M2 — flip this assertion when kỳ 4/5 lands its drop`);
  }
});
