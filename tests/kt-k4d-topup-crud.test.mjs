// K-TOPUP-CRUD-α+ ε (2026-09-05 · D354 · D356 · D317 · Block K-TOPUP-CRUD-α+)
//
// Source-truth guard rail cho khối CRUD Nạp Ngân Sách:
//   (a) [id]/route.ts NEW · PATCH + DELETE handlers.
//   (b) PATCH + DELETE gate requireTreasuryWrite (LEADER floor · D92a).
//   (c) POST route drops affiliateOfferId required + accepts destinationAccountId.
//   (d) TopupFormModal drops "Dự án bắt buộc" + wires destinationAccountId + "Nạp vào".
//   (e) Schema: affiliateOfferId Int? nullable + destinationAccountId Int? + FK.
//   (f) topupRepo has findById + update + delete methods.
//   (g) FundWorkspace has edit + delete row affordance.
//   (h) D356 defense-in-depth · canCreateTreasuryAccount server-derived prop +
//       option gating + client role-compute prohibition (ARCH §2.3 luật âm tối thượng).
//
// Test kiểu source-truth grep · KHÔNG cần DB · match luồng CI hiện tại (D317 vế b:
// FULL npm test không scoped smoke).

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const hasFile = (p) => existsSync(resolve(ROOT, p));

test('K-TOPUP-CRUD (a) PATCH+DELETE route file exists', () => {
  assert.equal(hasFile('src/app/api/treasury/topup/[id]/route.ts'), true, 'route [id] must exist');
  const src = read('src/app/api/treasury/topup/[id]/route.ts');
  assert.match(src, /export\s+async\s+function\s+PATCH/, 'PATCH handler required');
  assert.match(src, /export\s+async\s+function\s+DELETE/, 'DELETE handler required');
});

test('K-TOPUP-CRUD (b) PATCH+DELETE guard requireTreasuryWrite', () => {
  const src = read('src/app/api/treasury/topup/[id]/route.ts');
  const patchBody = src.split(/export\s+async\s+function\s+PATCH/)[1]?.split(/export\s+async\s+function/)[0] ?? '';
  const deleteBody = src.split(/export\s+async\s+function\s+DELETE/)[1] ?? '';
  assert.match(patchBody, /await\s+requireTreasuryWrite\s*\(\s*session\s*\)/, 'PATCH must gate requireTreasuryWrite');
  assert.match(deleteBody, /await\s+requireTreasuryWrite\s*\(\s*session\s*\)/, 'DELETE must gate requireTreasuryWrite');
});

test('K-TOPUP-CRUD (c) POST route drops affiliateOfferId requirement + accepts destinationAccountId', () => {
  const src = read('src/app/api/treasury/topup/route.ts');
  assert.doesNotMatch(src, /!\s*body\?\.affiliateOfferId/, 'affiliateOfferId no longer required in POST validator');
  assert.match(src, /destinationAccountId/, 'POST must accept + validate destinationAccountId');
});

test('K-TOPUP-CRUD (d) client drops Dự án required + wires destinationAccountId + Nạp vào', () => {
  const src = read('src/app/(dash)/treasury/fund/_components/TopupFormModal.tsx');
  assert.doesNotMatch(src, /Dự án bắt buộc/, 'client must not require Dự án');
  assert.match(src, /destinationAccountId/, 'client must handle destinationAccountId');
  assert.match(src, /Nạp vào/, 'form must have "Nạp vào" label');
});

test('K-TOPUP-CRUD (e) schema nullable affiliateOfferId + new destinationAccountId column + FK', () => {
  const schema = read('prisma/schema.prisma');
  const topupBlock = schema.split(/model\s+CampaignTopup\s*\{/)[1]?.split(/^\}/m)[0] ?? '';
  assert.match(topupBlock, /affiliateOfferId\s+Int\?/, 'affiliateOfferId must be nullable');
  assert.match(topupBlock, /destinationAccountId\s+Int\?/, 'destinationAccountId column must exist');
  assert.match(topupBlock, /destinationAccount\s+TreasuryAccount\?/, 'FK relation must exist');
});

test('K-TOPUP-CRUD (f) topupRepo has findById + update + delete', () => {
  const src = read('src/lib/treasury/repo.ts');
  const topupRepoBlock = src.split(/export\s+const\s+topupRepo\s*=/)[1]?.split(/export\s+const/)[0] ?? '';
  assert.match(topupRepoBlock, /async\s+findById\s*\(/, 'findById required');
  assert.match(topupRepoBlock, /async\s+update\s*\(/, 'update required');
  assert.match(topupRepoBlock, /async\s+delete\s*\(/, 'delete required');
});

test('K-TOPUP-CRUD (g) FundWorkspace has edit + delete affordance', () => {
  const src = read('src/app/(dash)/treasury/fund/FundWorkspace.tsx');
  assert.match(src, /editingTopup|onEdit|Sửa/, 'edit affordance required on Topup rows');
  assert.match(src, /deletingTopup|onDelete|Xoá/, 'delete affordance required on Topup rows');
});

test('K-TOPUP-CRUD (h) D356 inline-create gated FOUNDER-only, client does NOT compute role', () => {
  const modalSrc = read('src/app/(dash)/treasury/fund/_components/TopupFormModal.tsx');
  const workspaceSrc = read('src/app/(dash)/treasury/fund/FundWorkspace.tsx');
  const pageSrc = read('src/app/(dash)/treasury/fund/page.tsx');

  // (h1) The "+ Tạo mới" option is gated on canCreateTreasuryAccount prop.
  assert.match(
    modalSrc,
    /canCreateTreasuryAccount\s*&&[\s\S]{0,200}?['"]__new__['"]/,
    '(h1) TopupFormModal must gate the "+ Tạo mới" <option value="__new__"> on canCreateTreasuryAccount prop (D356)',
  );

  // (h2) canCreateTreasuryAccount flows as prop server → page.tsx → FundWorkspace → TopupFormModal.
  assert.match(pageSrc, /canCreateTreasuryAccount/, '(h2a) page.tsx must derive canCreateTreasuryAccount server-side');
  assert.match(workspaceSrc, /canCreateTreasuryAccount/, '(h2b) FundWorkspace must pass canCreateTreasuryAccount prop through');
  assert.match(modalSrc, /canCreateTreasuryAccount/, '(h2c) TopupFormModal must receive canCreateTreasuryAccount prop');

  // (h3) NEGATIVE: client files MUST NOT compute role directly (ARCH §2.3 luật âm tối thượng).
  //      Server derives role via session, passes down as boolean. Client comparing
  //      session.role === 'FOUNDER' would bypass server authority.
  const clientRoleCompute = /session\.role\s*===\s*['"]FOUNDER['"]|session\.role\s*===\s*['"]SYSTEM['"]/;
  assert.doesNotMatch(modalSrc, clientRoleCompute, '(h3a) TopupFormModal must not compute role client-side (ARCH §2.3)');
  assert.doesNotMatch(workspaceSrc, clientRoleCompute, '(h3b) FundWorkspace must not compute role client-side (ARCH §2.3)');
});
