#!/usr/bin/env node
// K-AOD-γ · 2026-09-14 · w-aod-g · source-truth guard for
// ProfileForm.tsx + ProfileTab.tsx + affiliate-offer-detail-v2.css (γ block).
// Anchors D398/D399/D403/D410/D411/D420/D426/D434 shape decisions in code.
// One RED→GREEN proof required at ship-time (SHIP §Guards).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FORM = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileForm.tsx'), 'utf8');
const TAB  = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileTab.tsx'), 'utf8');
const CSS  = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css'), 'utf8');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
const FORM_NC = stripComments(FORM);
const TAB_NC  = stripComments(TAB);

// ─── ProfileTab.tsx (server component) ──────────────────────────────

test('γ-P-01 · ProfileTab has "server-only" import (D275 hai cửa)', () => {
  assert.match(TAB_NC, /^import\s+['"]server-only['"];?/m);
});

test('γ-P-02 · ProfileTab fetches participations via prisma include (server-cửa direct read)', () => {
  assert.match(TAB_NC, /prisma\.offerProfileParticipation\.findMany/);
  assert.match(TAB_NC, /include:\s*\{[\s\S]*?profile:\s*\{[\s\S]*?owner:\s*\{[\s\S]*?networkAccount:/);
  assert.match(TAB_NC, /refLinks:\s*\{/);
});

test('γ-P-03 · ProfileTab passes participations + canManage + canSeeSecret to ProfileForm', () => {
  assert.match(TAB_NC, /participations=\{rows\}/);
  assert.match(TAB_NC, /canManage=\{canManage\}/);
  assert.match(TAB_NC, /canSeeSecret=\{canSeeSecret\}/);
});

test('γ-P-04 · DROPDOWN_KINDS omits PPC_STATUS + CRITERIA (Q-AOD-12 a-FULL · D434)', () => {
  assert.doesNotMatch(TAB_NC, /['"]PPC_STATUS['"]/);
  assert.doesNotMatch(TAB_NC, /['"]CRITERIA['"]/);
});

test('γ-P-05 · ProfileTab does NOT read legacy AffiliateOffer account cols (D420/D426)', () => {
  for (const tok of ['regEmail', 'kycName', 'walletType', 'walletAddress', 'regPasswordEnc']) {
    assert.doesNotMatch(TAB_NC, new RegExp('offer\\.' + tok + '\\b'), `ProfileTab must not read offer.${tok}`);
  }
});

test('γ-P-06 · ProfileTab embeds DomainEnrichmentPanelServer in profile-compact-2-cards mode (D387)', () => {
  assert.match(TAB_NC, /DomainEnrichmentPanelServer/);
  assert.match(TAB_NC, /mode="profile-compact-2-cards"/);
  assert.match(TAB_NC, /applyToNullOnly:\s*true/);
});

// ─── ProfileForm.tsx (client) ────────────────────────────────────────

test('γ-F-01 · ProfileForm is a client component (\'use client\' first line)', () => {
  assert.match(FORM, /^'use client';/m);
});

test('γ-F-02 · No ppcStatus field in OfferProfileInitial or JSX (Q-AOD-12 a-FULL)', () => {
  assert.doesNotMatch(FORM_NC, /ppcStatus/);
});

test('γ-F-03 · No CriteriaSection component (dropped · D434)', () => {
  assert.doesNotMatch(FORM_NC, /CriteriaSection/);
  assert.doesNotMatch(FORM_NC, /AffiliateOfferCriterion/);
});

test('γ-F-04 · 5 legacy account fields removed from ProfileForm state + PATCH body (D420/D426)', () => {
  for (const tok of ['regEmail', 'kycName', 'walletType', 'walletAddress']) {
    assert.doesNotMatch(FORM_NC, new RegExp('\\b' + tok + '\\b'), `ProfileForm must not reference ${tok}`);
  }
  // regPasswordEnc removed too — password now via reveal endpoint on AffiliateNetworkAccount.
  assert.doesNotMatch(FORM_NC, /regPasswordEnc/);
});

test('γ-F-05 · ProfileForm imports AffiliateProfilePicker + CopyBtn + avatarHue + MSIcon (§THỪA KẾ)', () => {
  assert.match(FORM, /import\s+\{\s*MSIcon\s*\}\s+from\s+['"]@\/components\/shell\/icons['"]/);
  assert.match(FORM, /import\s+\{\s*CopyBtn\s*\}\s+from\s+['"]@\/components\/copy\/CopyBtn['"]/);
  assert.match(FORM, /import\s+\{\s*avatarHue,\s*HUE_STYLES\s*\}\s+from\s+['"]@\/lib\/color-hash['"]/);
  assert.match(FORM, /import\s+\{\s*AffiliateProfilePicker\s*\}\s+from\s+['"]@\/components\/pickers\/AffiliateProfilePicker['"]/);
});

test('γ-F-06 · 4 form groups rendered with spec titles (D398 · spec:415-450)', () => {
  assert.match(FORM_NC, /title="Định danh"/);
  assert.match(FORM_NC, /title="Phân loại & trạng thái"/);
  // Hoa hồng comes from MONEY_LABELS.hoaHong.label (kt-label-registry L2 gate).
  assert.match(FORM_NC, /title=\{`\$\{MONEY_LABELS\.hoaHong\.label\} & thanh toán`\}/);
  assert.match(FORM_NC, /title="Vận hành"/);
});

test('γ-F-07 · Hoa hồng & thanh toán group is boxed (spec:434-443)', () => {
  assert.match(FORM_NC, /MONEY_LABELS\.hoaHong\.label\} & thanh toán`\}\s+boxed/);
});

test('γ-F-08 · LIÊN KẾT QUÉT pill rendered inside Hoa hồng group', () => {
  assert.match(FORM_NC, /LIÊN KẾT QUÉT/);
});

test('γ-F-09 · Mã dự án locked skin always (D437 offer code machine-generated)', () => {
  assert.match(FORM_NC, /label="Mã dự án"[\s\S]{0,120}?locked/);
});

test('γ-F-10 · Landing domain locked (never editable · L-04)', () => {
  assert.match(FORM_NC, /label="Landing domain \*"[\s\S]{0,120}?locked/);
});

test('γ-F-11 · Affiliate Profiles accordion header includes count prefix (A07)', () => {
  assert.match(FORM_NC, /aod-card__count/);
  assert.match(FORM_NC, /\{participations\.length\}/);
});

test('γ-F-12 · Accordion renders per participations.map (D399 · D403)', () => {
  assert.match(FORM_NC, /participations\.map\(/);
});

test('γ-F-13 · "+ Thêm profile" button is LIVE (D403 · Q-AOD-04 lối a) — opens AffiliateProfilePicker', () => {
  assert.match(FORM_NC, /Thêm profile/);
  assert.match(FORM_NC, /<AffiliateProfilePicker/);
  assert.match(FORM_NC, /onPickerApply/);
});

test('γ-F-14 · Save bar PATCHes /api/offers/[id] + /api/affiliate-accounts/[id]', () => {
  assert.match(FORM_NC, /fetch\(`\/api\/offers\/\$\{offerId\}`/);
  assert.match(FORM_NC, /fetch\(`\/api\/affiliate-accounts\/\$\{accId\}`/);
});

test('γ-F-15 · Reveal password endpoint uses /api/affiliate-accounts/[id]/reveal-password (NOT /api/offers/[id]/reveal-password)', () => {
  assert.match(FORM_NC, /\/api\/affiliate-accounts\/\$\{accountId\}\/reveal-password/);
  assert.doesNotMatch(FORM_NC, /\/api\/offers\/\$\{[^}]*\}\/reveal-password/);
});

test('γ-F-16 · Handover pill rendered per accordion row when canManage (D410 · D425 · sync_alt glyph)', () => {
  assert.match(FORM_NC, /name="sync_alt"[\s\S]{0,80}Giao/);
});

test('γ-F-17 · Status pill maps regStatus → {Active,Pending,Rejected}', () => {
  assert.match(FORM_NC, /aod-badge--active/);
  assert.match(FORM_NC, /aod-badge--pending/);
  assert.match(FORM_NC, /aod-badge--declined/);
});

test('γ-F-18 · Ref link row uses CopyBtn on full URL (D365)', () => {
  assert.match(FORM_NC, /<CopyBtn\s+value=\{fullHref\}/);
});

test('γ-F-19 · No inline #hex or rgba() in TSX (theme-guard §1g)', () => {
  assert.doesNotMatch(FORM_NC, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(FORM_NC, /rgba?\(/);
});

test('γ-F-20 · No literal /affiliate-offers PAGE SLUG in ProfileForm (④ DI DỜI · D148 §6 luật 3)', () => {
  // D148 §6 luật 3: distinguish PAGE SLUG (forbidden — nơi tính năng được hiển thị)
  // from ENDPOINT (allowed — hợp đồng riêng của chính tính năng, `/api/...`).
  // K-MONEY-GRAIN β kỳ 4 (2026-09-20 · HF-Bug3) mints fetch call to
  // /api/affiliate-offers/${offerId}/generate-code — a legitimate endpoint per
  // D437 · ownership tool. Bare `/affiliate-offers/…` (page slug) stays banned;
  // `/api/affiliate-offers/…` (endpoint) is exempted via negative lookbehind.
  assert.doesNotMatch(FORM_NC, /(?<!\/api)\/affiliate-offers\b/);
});

// ─── CSS · γ block ──────────────────────────────────────────────────

test('γ-C-01 · γ marker present in CSS file (append-only convention · RULES_COMMON §1)', () => {
  assert.match(CSS, /\/\*\s*═+\s*γ\s*·\s*profile\s*═+\s*\*\//);
});

test('γ-C-02 · Core γ classes defined (.aod-profile · .aod-form-group · .aod-input-skin · .aod-tc)', () => {
  for (const cls of ['.aod-profile', '.aod-form-group', '.aod-input-skin', '.aod-tc', '.aod-btn-primary', '.aod-btn-dashed', '.aod-btn-quiet', '.aod-pill', '.aod-avatar', '.aod-code', '.aod-enrich-panel', '.aod-enrich-card', '.aod-enrich-tc']) {
    assert.ok(new RegExp('^' + cls.replace('.', '\\.') + '\\b', 'm').test(CSS), `missing CSS class ${cls}`);
  }
});

// Helper: slice γ block only — bounded by γ marker start to next block marker
// (δ · ε) or EOF, whichever comes first. Post-chain-merge collapse, this file
// contains α + γ + δ + ε blocks; assertions must not bleed into δ/ε content.
function gammaSlice() {
  const start = CSS.indexOf('/* ═══ γ · profile ═══ */');
  if (start < 0) return '';
  const nextDelta = CSS.indexOf('/* ═══════════════════════════════════════════════════════════════════════════\n   ═══ δ', start);
  const nextEpsilon = CSS.indexOf('/* ═══ ε ·', start);
  let end = CSS.length;
  if (nextDelta > 0) end = Math.min(end, nextDelta);
  if (nextEpsilon > 0) end = Math.min(end, nextEpsilon);
  return CSS.slice(start, end);
}

test('γ-C-03 · γ CSS consumes --aod-* tokens (E35 · 0 mint enforced by α ownership · at least 5 hits)', () => {
  const gammaBlock = gammaSlice();
  assert.ok(gammaBlock.length > 0, 'γ block marker not found');
  const tokenHits = (gammaBlock.match(/var\(--aod-[a-z0-9-]+\)/g) ?? []).length;
  assert.ok(tokenHits >= 5, `γ block should consume ≥5 --aod-* tokens, found ${tokenHits}`);
});

test('γ-C-04 · No hardcoded #hex/rgba in γ CSS block (S-04 · theme-guard)', () => {
  const gammaBlock = gammaSlice();
  // Allow only #fff literal (used for text-on-solid brand pill · CR annotated).
  const stripped = gammaBlock.replace(/#fff\b/g, '');
  assert.doesNotMatch(stripped, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(stripped, /rgba?\(/);
});

test('γ-C-05 · prefers-reduced-motion honored (accessibility · ARCH §0 vế⑥)', () => {
  const gammaBlock = gammaSlice();
  assert.match(gammaBlock, /prefers-reduced-motion/);
});

// ─── γ HF-2 · title tooltip audit (Jason 14/09 offer 42 profile audit · ε battery finding) ──────────
// Origin case: γ original self-audit missed 4 D-number leaks inside title="..." string literals
// (2 unique messages · handover pill ×1 + Sửa ?via= per-refLink ×3). Static grep for schema idents
// found variable-name leaks but not string-literal-inside-title leaks. δ HF-1 pattern (h-1..h-6)
// generalized to (i-1..i-7) here. §NÂNG-LUẬT #29 candidate for RETROSPECTIVE.
test('γ HF-2 (i-1..i-7) · title tooltip strings have no D-numbers / K-codes / X-refs / schema paths', () => {
  const gammaJsx = [
    readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileTab.tsx'), 'utf8'),
    readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileForm.tsx'), 'utf8'),
    readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8'),
  ].join('\n');
  const titles = [...gammaJsx.matchAll(/title=["`]([^"`]+)["`]/g)].map(m => m[1]);
  for (const t of titles) {
    assert.ok(!/\bD\d{2,4}\b/.test(t), '(i-1) γ title has no D-record numbers: ' + t.slice(0, 80));
    assert.ok(!/\bK\d+[a-zA-Z_-]*\b/.test(t), '(i-2) γ title has no K-block codes: ' + t.slice(0, 80));
    assert.ok(!/\bK-[A-Z0-9-]+\b/.test(t), '(i-2b) γ title has no K-BIG block codes: ' + t.slice(0, 80));
    assert.ok(!/Path\s+[A-Z]\b/.test(t), '(i-3) γ title has no Path A/B/C references: ' + t.slice(0, 80));
    assert.ok(!/(participation|network|refLink|childOffer|assignedEmployee)Id?\b/.test(t), '(i-4) γ title has no schema field paths: ' + t.slice(0, 80));
    assert.ok(!/[A-Z][a-z]+\.[a-z][a-zA-Z]+\.[a-z][a-zA-Z]+/.test(t), '(i-5) γ title has no dot-path schema navigation: ' + t.slice(0, 80));
    assert.ok(!/X-\d+/.test(t), '(i-6) γ title has no UI_LAW X-\\d+ references: ' + t.slice(0, 80));
    assert.ok(!/\bH\d+\b/.test(t), '(i-7) γ title has no internal H\\d+ refs: ' + t.slice(0, 80));
  }
});
