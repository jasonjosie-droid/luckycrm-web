// §K4a-REMIND (2026-08-30) — GUARD ÂM + shape guards for the commission
// overdue reminder feature.
//
// The five assertions below tie the code shape to the design commitments made
// in PLAN §5 K4a-REMIND, DATA_CONTRACT §6, and GATE §14 G5. Each assertion
// carries a red-turning mutation (Ⓜ1-Ⓜ5, D177/D281) exercised in V-Ⓜ.
// Guard reads the REAL source files (feedback_test_guard_reads_source HARD).
//
//   A1 · schema — CommissionEntry.expectedAt is nullable DateTime.
//   A2 · schema — Alert.relatedCommissionEntryId is nullable Int (typed soft FK).
//   A3 · GUARD ÂM — expectedAt does NOT leak into src/lib/{analytics,dashboard,
//        cockpit,query}. This is the money-integrity assertion for K4a: a
//        reminder date must never affect a money formula.
//   A4 · alert type COMMISSION_OVERDUE_3D is registered in BOTH lifecycle.ts
//        (STATE_TYPES_COMMISSION) and rules.ts (ruleCommissionOverdue3d).
//   A5 · /commission page.tsx counter query anchors on status='PENDING'
//        AND expectedAt: null (chống-im-lặng · D127b khuôn).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SCHEMA = readFileSync(join(ROOT, 'prisma', 'schema.prisma'), 'utf8');

// Extract a Prisma `model X { ... }` block by name.
function extractModel(src, name) {
  const re = new RegExp(`\\bmodel\\s+${name}\\s*\\{[\\s\\S]*?^\\}`, 'm');
  const m = src.match(re);
  return m ? m[0] : null;
}

// A1 · CommissionEntry.expectedAt is nullable DateTime.
test('K4a-REMIND · A1 · CommissionEntry.expectedAt is nullable DateTime (add-only column)', () => {
  const model = extractModel(SCHEMA, 'CommissionEntry');
  assert.ok(model, 'prisma/schema.prisma MUST define model CommissionEntry');
  assert.match(model, /^\s*expectedAt\s+DateTime\?\s*$/m,
    'model CommissionEntry MUST declare `expectedAt DateTime?` (nullable · D079 pre-golive · form không bắt buộc)');
});

// A2 · Alert.relatedCommissionEntryId is nullable Int.
test('K4a-REMIND · A2 · Alert.relatedCommissionEntryId is nullable Int (typed soft FK · schema-consistent)', () => {
  const model = extractModel(SCHEMA, 'Alert');
  assert.ok(model, 'prisma/schema.prisma MUST define model Alert');
  assert.match(model, /^\s*relatedCommissionEntryId\s+Int\?\s*$/m,
    'model Alert MUST declare `relatedCommissionEntryId Int?` (typed soft FK · sibling to relatedCampaignId · accounting-safety pattern)');
});

// A3 · GUARD ÂM — expectedAt does NOT appear in any money-computing directory.
// Walk each directory recursively and grep every .ts / .tsx / .mjs / .mts file.
const MONEY_DIRS = ['analytics', 'dashboard', 'cockpit', 'query'];
function walkFilesSync(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) {
      out.push(...walkFilesSync(p));
    } else if (/\.(ts|tsx|mjs|mts|cts|cjs)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

test('K4a-REMIND · A3 · GUARD ÂM · expectedAt does NOT appear in src/lib/{analytics,dashboard,cockpit,query}', () => {
  const hits = [];
  for (const bucket of MONEY_DIRS) {
    const dir = join(ROOT, 'src', 'lib', bucket);
    for (const file of walkFilesSync(dir)) {
      const body = readFileSync(file, 'utf8');
      if (/\bexpectedAt\b/.test(body)) {
        hits.push(file.slice(ROOT.length + 1).replace(/\\/g, '/'));
      }
    }
  }
  assert.equal(hits.length, 0,
    `GUARD ÂM VI PHẠM · expectedAt xuất hiện ở ${hits.length} file trong money layer: ${hits.join(', ')} — ` +
    `expectedAt LÀ HINT UI, KHÔNG được chảy vào bất kỳ công thức tiền nào (K4a-REMIND V4 · D296 GUARD)`);
});

// A4 · COMMISSION_OVERDUE_3D is registered in BOTH lifecycle.ts and rules.ts.
test('K4a-REMIND · A4 · alert type COMMISSION_OVERDUE_3D registered in lifecycle + rules', () => {
  const lifecyclePath = join(ROOT, 'src', 'lib', 'alerts', 'lifecycle.ts');
  const rulesPath = join(ROOT, 'src', 'lib', 'alerts', 'rules.ts');
  const lifecycle = readFileSync(lifecyclePath, 'utf8');
  const rules = readFileSync(rulesPath, 'utf8');

  // Sub-1 · lifecycle.ts exposes STATE_TYPES_COMMISSION as a const array containing the type.
  assert.match(
    lifecycle,
    /export\s+const\s+STATE_TYPES_COMMISSION\s*=\s*\[[^\]]*['"]COMMISSION_OVERDUE_3D['"][^\]]*\]\s*as\s+const/,
    'src/lib/alerts/lifecycle.ts MUST export STATE_TYPES_COMMISSION containing "COMMISSION_OVERDUE_3D" as const'
  );

  // Sub-2 · rules.ts exports ruleCommissionOverdue3d function.
  assert.match(
    rules,
    /export\s+function\s+ruleCommissionOverdue3d\s*\(/,
    'src/lib/alerts/rules.ts MUST export function ruleCommissionOverdue3d'
  );

  // Sub-3 · rules.ts uses the type string literal 'COMMISSION_OVERDUE_3D' in the returned candidate.
  assert.match(
    rules,
    /type\s*:\s*['"]COMMISSION_OVERDUE_3D['"]/,
    'src/lib/alerts/rules.ts ruleCommissionOverdue3d MUST return candidate with type: "COMMISSION_OVERDUE_3D"'
  );
});

// A5 · commission page.tsx counter query anchors on status='PENDING' + expectedAt: null.
test('K4a-REMIND · A5 · commission page counter query anchors on status=PENDING AND expectedAt=null', () => {
  const pagePath = join(ROOT, 'src', 'app', '(dash)', 'commission', 'page.tsx');
  const body = readFileSync(pagePath, 'utf8');

  // Anchor on the pendingMissingExpectedCount block so we don't false-match unrelated queries.
  // Accept multi-line formatting; tolerate variable whitespace.
  const anchor = /pendingMissingExpectedCount[\s\S]{0,400}?commissionEntry\.count/;
  assert.match(body, anchor,
    'src/app/(dash)/commission/page.tsx MUST compute pendingMissingExpectedCount via prisma.commissionEntry.count');

  // Ensure the WHERE clause names both filters near the anchor.
  const block = body.match(/pendingMissingExpectedCount[\s\S]{0,600}?\}\)/);
  assert.ok(block, 'pendingMissingExpectedCount block MUST close within 600 chars');
  assert.match(block[0], /status\s*:\s*['"]PENDING['"]/,
    'pendingMissingExpectedCount WHERE MUST include status: "PENDING"');
  assert.match(block[0], /expectedAt\s*:\s*null/,
    'pendingMissingExpectedCount WHERE MUST include expectedAt: null (chống-im-lặng · D127b khuôn)');
});
