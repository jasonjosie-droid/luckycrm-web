// §K4b-ACTPLAN · D295 (v iii) + D291 + D226 + D211 + D272 + D314
// (2026-08-29 · Wave 3 M4)
//
// Guard test cho khối K4b — Action Plan per domain quét · tái dùng Task
// module qua field mới `relatedDomain String?` (Lối α, MASTER
// APPROVE 29/08 SendMessage adjudication). Bốn scan surfaces embed
// chip: spy-hub · ads-scanner · traffic-analysis · cid-risk (anomalies
// DROP · MASTER approve · tombstone IA v2 · N2b · D15 · xem
// SHIP_K4b-ACTPLAN.md §NGOÀI PHẠM VI).
//
// N assertion = N đột biến (D177 · D281 · giáng THẬT vào artifact source).
// Strip comment (D264) trước match — feedback_source_truth_guard_regex_anchors.
// readFileSync real source — feedback_test_guard_reads_source HARD.
//
// Đột biến chứng minh (RAW trong ship §11 §M9):
//   Ⓜ1 · xoá `relatedDomain String?` khỏi schema Task → A1 đỏ
//   Ⓜ2 · rename src/components/tasks/DomainPlanChip.tsx → A2 đỏ (chip missing)
//   Ⓜ3 · xoá `visibleEmployeesFilter` call trong plan-counts.ts → A3 đỏ
//   Ⓜ4 · xoá 1 embed (VD spy-hub/page.tsx) → A4 đỏ (count = 3 ≠ 4)
//
// Nhà chung tuyến THỪA KẾ (ARCH §7):
//   getPlanCountsByDomain @ src/lib/tasks/plan-counts.ts (server-only)
//   DomainPlanChip @ src/components/tasks/DomainPlanChip.tsx (server component)

import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const SCHEMA = readFileSync('prisma/schema.prisma', 'utf8');
const CHIP_PATH = 'src/components/tasks/DomainPlanChip.tsx';
const HELPER_PATH = 'src/lib/tasks/plan-counts.ts';
const MIGRATION_PATH = 'prisma/migrations/20260829120000_kt_k4b_task_related_domain/migration.sql';

// 4 scan surfaces adjudicated by MASTER (SendMessage 29/08 ca 2 · anomalies DROP).
const EMBED_SURFACES = [
  { path: 'src/app/(dash)/spy-hub/page.tsx', domain: 'spy-hub' },
  { path: 'src/app/(dash)/ads-scanner/page.tsx', domain: 'ads-scanner' },
  { path: 'src/app/(dash)/traffic-analysis/page.tsx', domain: 'traffic-analysis' },
  { path: 'src/app/(dash)/cid-risk/page.tsx', domain: 'cid-risk' },
];

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

// ────────────────────────────────────────────────────────────────
// A1 · Task schema has relatedDomain field (Lối α · add-only column)
// ────────────────────────────────────────────────────────────────
test('K4b-A1 · schema.prisma Task model has relatedDomain field + index', () => {
  const schemaCode = stripComments(SCHEMA);
  // Field on Task model — nullable open string per Lối α (PLAN §4.5).
  assert.match(
    schemaCode,
    /model Task \{[\s\S]*?relatedDomain\s+String\?[\s\S]*?\}/,
    'Task model MUST define `relatedDomain String?` field (Lối α · MASTER approved 29/08)',
  );
  // Index for lookup by domain — RULE-4 D211 deterministic query support.
  assert.match(
    schemaCode,
    /@@index\(\[relatedDomain\]\)/,
    'Task model MUST declare @@index([relatedDomain]) for chip count lookup performance',
  );
  // Migration file exists at the reserved slot.
  assert.ok(
    existsSync(MIGRATION_PATH),
    `MUST have migration file at ${MIGRATION_PATH} (idempotent ADD COLUMN + INDEX)`,
  );
  const migSql = readFileSync(MIGRATION_PATH, 'utf8');
  assert.match(
    migSql,
    /ALTER TABLE "Task" ADD COLUMN IF NOT EXISTS "relatedDomain" TEXT;/,
    'migration MUST be idempotent (ADD COLUMN IF NOT EXISTS)',
  );
});

// ────────────────────────────────────────────────────────────────
// A2 · DomainPlanChip component exists + imports plan-counts helper
// ────────────────────────────────────────────────────────────────
test('K4b-A2 · DomainPlanChip.tsx exists and imports getPlanCountsByDomain', () => {
  assert.ok(
    existsSync(CHIP_PATH),
    `MUST have chip component at ${CHIP_PATH} (ARCH §5 nhà chung · reusable)`,
  );
  const chipCode = stripComments(readFileSync(CHIP_PATH, 'utf8'));
  // Import from nhà chung helper — proves single source (RULE-3 no second copy).
  assert.match(
    chipCode,
    /import\s*\{\s*getPlanCountsByDomain\s*\}\s*from\s*['"]@\/lib\/tasks\/plan-counts['"]/,
    'DomainPlanChip MUST import { getPlanCountsByDomain } from @/lib/tasks/plan-counts (RULE-3 · nhà chung)',
  );
  // Session guarded via requireSession — D226 note (chip is data-view, but requires an authenticated caller).
  assert.match(
    chipCode,
    /import\s*\{\s*requireSession\s*\}\s*from\s*['"]@\/lib\/auth['"]/,
    'DomainPlanChip MUST import { requireSession } from @/lib/auth (authn floor)',
  );
});

// ────────────────────────────────────────────────────────────────
// A3 · getPlanCountsByDomain scopes via visibleEmployeesFilter (RULE-2)
// ────────────────────────────────────────────────────────────────
test('K4b-A3 · plan-counts.ts scopes tasks via visibleEmployeesFilter (workspace tenancy · RULE-2)', () => {
  assert.ok(
    existsSync(HELPER_PATH),
    `MUST have helper at ${HELPER_PATH} (ARCH §5 nhà chung server-only)`,
  );
  const helperCode = stripComments(readFileSync(HELPER_PATH, 'utf8'));
  // server-only import required — D275 hai cửa (server helper cannot leak to client bundle).
  assert.match(
    helperCode,
    /import\s+['"]server-only['"]/,
    'plan-counts.ts MUST import "server-only" (D275 hai cửa · server helper)',
  );
  // Workspace scope proof — visibleEmployeesFilter is the tenancy anchor for Task
  // (Task has no workspaceId column · P2.b.3 defers · scope via assignedEmployee.workspace).
  assert.match(
    helperCode,
    /import\s*\{\s*visibleEmployeesFilter\s*\}\s*from\s*['"]@\/lib\/access['"]/,
    'plan-counts.ts MUST import { visibleEmployeesFilter } from @/lib/access (RULE-2 workspace scope)',
  );
  assert.match(
    helperCode,
    /visibleEmployeesFilter\s*\(\s*session\s*\)/,
    'plan-counts.ts MUST CALL visibleEmployeesFilter(session) — not just import it (RULE-2 enforcement)',
  );
  // Filter is composed into where clause via assignedEmployee — mirrors api/tasks/route.ts:22-27.
  assert.match(
    helperCode,
    /assignedEmployee:\s*empFilter/,
    'plan-counts.ts MUST compose where via { assignedEmployee: empFilter } (mirrors api/tasks/route.ts F-03 hardening)',
  );
});

// ────────────────────────────────────────────────────────────────
// A4 · Exactly 4 scan surfaces embed DomainPlanChip with correct domain string
// ────────────────────────────────────────────────────────────────
test('K4b-A4 · 4 embed surfaces present with unique domain string (spy-hub, ads-scanner, traffic-analysis, cid-risk)', () => {
  const found = [];
  const missing = [];
  for (const { path, domain } of EMBED_SURFACES) {
    if (!existsSync(path)) {
      missing.push(`${path} (surface file missing)`);
      continue;
    }
    const code = stripComments(readFileSync(path, 'utf8'));
    // Both import + literal domain string must be present at this surface.
    const hasImport = /import\s+DomainPlanChip\s+from\s+['"]@\/components\/tasks\/DomainPlanChip['"]/.test(code);
    const domainRe = new RegExp(`<DomainPlanChip[^>]*domain=["']${domain}["']`);
    const hasEmbed = domainRe.test(code);
    if (hasImport && hasEmbed) {
      found.push(domain);
    } else {
      missing.push(`${path} (import=${hasImport}, embed[domain="${domain}"]=${hasEmbed})`);
    }
  }
  assert.equal(
    found.length,
    4,
    `MUST have 4 embeds at [spy-hub, ads-scanner, traffic-analysis, cid-risk]; found ${found.length} (missing: ${missing.join('; ') || 'none'})`,
  );
  // Uniqueness — no two surfaces share a domain string.
  assert.equal(new Set(found).size, found.length, 'each embed MUST carry a distinct domain string');
});
