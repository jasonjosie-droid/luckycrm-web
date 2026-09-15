// kt-app-profile-list (K-AFFPROFILE-PAGES-V2 · kỳ 3 · β w-app-b · 2026-09-15)
// Source-truth guard for /affiliate-profiles list page (Canvas 1 spec parity).
// Grep asserts + not-a-runtime-render — matches conventions of kt-app-*.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LIST = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-profiles', 'page.tsx'), 'utf8');
const CSS = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-profiles', 'affiliate-profile-pages-v3.css'), 'utf8');

// ══════════════════════════ Structure ══════════════════════════

test('list · imports route-scoped CSS', () => {
  assert.ok(LIST.includes(`import './affiliate-profile-pages-v3.css'`));
});

test('list · renders .app-shell root', () => {
  assert.ok(LIST.includes('className="app-shell"'));
});

test('list · renders .app-list-header (title + subtitle + toolbar-right)', () => {
  assert.ok(LIST.includes('className="app-list-header"'));
  assert.ok(LIST.includes('className="app-title"'));
  assert.ok(LIST.includes('className="app-subtitle"'));
  assert.ok(LIST.includes('className="app-toolbar-right"'));
});

test('list · title text = "Affiliate Profiles"', () => {
  assert.ok(LIST.includes('Affiliate Profiles'));
});

test('list · CTA "+ Thêm profile" links /affiliate-profiles/new', () => {
  assert.ok(LIST.includes('Thêm profile'));
  assert.ok(LIST.includes('/affiliate-profiles/new'));
});

test('list · Export XLSX button hits /api/affiliate-profiles/export.xlsx?scope=list', () => {
  assert.ok(LIST.includes('/api/affiliate-profiles/export.xlsx?scope=list'));
});

// ══════════════════════════ Filter row ══════════════════════════

test('list · filter chip triple (all · active · archived)', () => {
  for (const label of ['Tất cả', 'Active', 'Archived']) {
    assert.ok(LIST.includes(label), `chip "${label}" missing`);
  }
});

test('list · scope chip pair (me · team) per D411', () => {
  assert.ok(LIST.includes('Của tôi'));
  assert.ok(LIST.includes('Team'));
});

test('list · search input with q param', () => {
  assert.ok(LIST.includes('className="app-search"'));
  assert.ok(LIST.includes('name="q"'));
  assert.ok(LIST.includes('Tìm profile theo tên'));
});

// ══════════════════════════ Table ══════════════════════════

test('list · 8-col table headers (Code · Persona · Chủ sở hữu · Networks · Offers · Ref links · Status · Tạo lúc)', () => {
  for (const th of ['Code', 'Persona', 'Chủ sở hữu', 'Networks', 'Offers', 'Ref links', 'Status', 'Tạo lúc']) {
    assert.ok(LIST.includes(th), `column header "${th}" missing`);
  }
});

test('list · row atoms (name-cell/owner-cell/network-tags/count-cell/date-cell/status-pill)', () => {
  for (const cls of ['app-code-badge', 'app-name-cell', 'app-name-primary', 'app-name-sub', 'app-owner-cell', 'app-owner-mono', 'app-owner-name-wrap', 'app-owner-name', 'app-owner-role', 'app-network-tags', 'app-network-tag', 'app-count-cell', 'app-date-cell', 'app-status-pill']) {
    assert.ok(LIST.includes(cls), `row atom .${cls} missing`);
  }
});

test('list · code-badge Link routes to /affiliate-profiles/${id}', () => {
  assert.ok(LIST.includes('/affiliate-profiles/${p.id}') || LIST.includes('href={`/affiliate-profiles/${p.id}'));
});

// ══════════════════════════ Empty state + pager ══════════════════════════

test('list · empty state renders .app-empty + CTA', () => {
  assert.ok(LIST.includes('className="app-empty"'));
  assert.ok(LIST.includes('Chưa có Affiliate Profile nào bạn có thể thấy'));
  assert.ok(LIST.includes('Tạo profile đầu tiên'));
});

test('list · summary row + pager', () => {
  assert.ok(LIST.includes('className="app-summary-row"'));
  assert.ok(LIST.includes('className="app-page-pager"'));
  assert.ok(LIST.includes('‹ Trước'));
  assert.ok(LIST.includes('Sau ›'));
});

// ══════════════════════════ Data fetch ══════════════════════════

test('list · uses visibleProfilesFilter (D411 scope)', () => {
  assert.ok(LIST.includes('visibleProfilesFilter'));
});

test('list · pagination: skip + take + PAGE_SIZE 25', () => {
  assert.ok(LIST.includes('PAGE_SIZE'));
  assert.ok(LIST.includes('skip:'));
  assert.ok(LIST.includes('take:'));
});

// ══════════════════════════ CSS route-scope discipline ══════════════════════════

test('css · does NOT consume --aod-* tokens (route-scope leak guard)', () => {
  assert.ok(!/var\(--aod-/.test(CSS), '--aod-* consumed inside .app-* CSS = route-scope leak');
});

test('css · does NOT consume --aac-* tokens (route-scope leak guard)', () => {
  assert.ok(!/var\(--aac-/.test(CSS), '--aac-* consumed inside .app-* CSS = route-scope leak');
});

test('css · declares .app-* bodies for all 8 list-page-shared selectors', () => {
  for (const cls of ['app-shell', 'app-list-header', 'app-title', 'app-subtitle', 'app-toolbar-right', 'app-filter-row', 'app-chip', 'app-search', 'app-table', 'app-table-wrap', 'app-empty', 'app-summary-row', 'app-page-pager', 'app-name-cell', 'app-owner-cell', 'app-owner-mono', 'app-network-tags', 'app-network-tag', 'app-count-cell', 'app-date-cell']) {
    assert.ok(new RegExp(`\\.${cls}\\b`).test(CSS), `.${cls} body missing in route CSS`);
  }
});
