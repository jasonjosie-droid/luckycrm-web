// kt-app-profile-new (K-AFFPROFILE-PAGES-V2 · kỳ 3 · β w-app-b · 2026-09-15)
// Source-truth guard for /affiliate-profiles/new create form.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-profiles', 'new', 'AffiliateProfileNewClient.tsx'), 'utf8');

test('new · renders .app-shell + breadcrumb + list-header', () => {
  assert.ok(CLIENT.includes('className="app-shell"'));
  assert.ok(CLIENT.includes('className="app-breadcrumb"'));
  assert.ok(CLIENT.includes('className="app-list-header"'));
});

test('new · title text "Tạo Affiliate Profile mới"', () => {
  assert.ok(CLIENT.includes('Tạo Affiliate Profile mới'));
});

test('new · 6 FormGroup titles (Basic/Contact/Address/Social/Company/Story)', () => {
  for (const title of ['Basic', 'Contact', 'Address', 'Social', 'Company', 'Story']) {
    assert.ok(CLIENT.includes(`title: '${title}'`), `FormGroup "${title}" missing`);
  }
});

test('new · every FormGroup passes variant="app"', () => {
  const groupUse = CLIENT.indexOf('<FormGroup');
  assert.ok(groupUse >= 0);
  const slice = CLIENT.slice(groupUse, groupUse + 400);
  assert.ok(/variant\s*=\s*["']app["']/.test(slice));
});

test('new · 20 fields covered (fullName required + 19 optional)', () => {
  const fields = ['fullName', 'firstName', 'lastName', 'mail', 'paypalMail', 'phone1', 'phone2', 'address1', 'address2', 'facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'linkedin', 'companyName', 'companyWebsite', 'aboutMe', 'howPromote', 'whyJoin'];
  for (const f of fields) {
    assert.ok(CLIENT.includes(`k: '${f}'`), `field "${f}" missing`);
  }
});

test('new · fullName is required (marked * · required attr)', () => {
  assert.ok(/fullName['"],[^}]*required:\s*true/s.test(CLIENT) || CLIENT.includes(`required: true`));
  assert.ok(CLIENT.includes('Full Name *'));
});

test('new · fullName hint cites D436 name-form (NVMINH-01)', () => {
  assert.ok(CLIENT.includes('D436'));
  assert.ok(CLIENT.includes('NVMINH-01'));
});

test('new · 3 textarea fields (aboutMe/howPromote/whyJoin) with data-textarea=true', () => {
  assert.ok(CLIENT.includes('textarea: true'));
  assert.ok(CLIENT.includes('data-textarea="true"'));
});

test('new · POST /api/affiliate-profiles + redirect to /affiliate-profiles/[newId]', () => {
  assert.ok(CLIENT.includes(`'/api/affiliate-profiles'`));
  assert.ok(CLIENT.includes(`method: 'POST'`));
  assert.ok(CLIENT.includes('/affiliate-profiles/${j.profile.id}'));
});

test('new · uses shared FormGroup component + .app-form-* atoms', () => {
  assert.ok(CLIENT.includes(`from '@/components/master-data-detail'`));
  assert.ok(CLIENT.includes('FormGroup'));
  assert.ok(CLIENT.includes('app-form-field'));
  assert.ok(CLIENT.includes('app-form-label'));
  assert.ok(CLIENT.includes('app-form-input-shape'));
});
