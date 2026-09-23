// K3c-ACT-UI · kt-k3c-activity-log-permkey — 2026-08-29 · D297·D301·D307·D308·D310
//
// Source-truth guard (feedback_test_guard_reads_source HARD): mọi assertion đọc
// từ file source (fs.readFileSync + regex), không import runtime — tránh guard
// "xanh xuống địa ngục" khi consumer đổi shape mà test cứ pass. Kiểu Ⓜ D177/
// D281: mỗi assertion Aⁿ có đột biến Ⓜⁿ giáng vào ARTIFACT THẬT ⇒ red-turn
// đúng câu lỗi (proof pattern).
//
// Assertions:
//   A1 · registry.ts CÓ 'activity_log' trong PERMISSIONS_FEATURES
//   A2 · defaults.ts FOUNDER_DEFAULTS chứa 'activity_log'; LEADER + STAFF KHÔNG
//   A3 · nav-data.ts /management có `overrideByPermKey: 'activity_log'` (Lối B)
//   A4 · nav-data.ts visibleSectionsForRole check overrideByPermKey qua grantedPermKeys
//   A5 · management/page.tsx gate 2-layer + audit('activity_log_viewed')

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

function read(rel) {
  return readFileSync(resolve(ROOT, rel), 'utf8');
}

let pass = 0;
let fail = 0;
function ok(msg) { pass++; console.log(`✅ ${msg}`); }
function bad(msg) { fail++; console.error(`❌ ${msg}`); }
function assert(cond, msg) { if (cond) ok(msg); else bad(msg); }

// ─── A1 · registry.ts feature list contains 'activity_log' ──────────────
{
  const src = read('src/lib/permissions/registry.ts');
  // PERMISSIONS_FEATURES array must contain 'activity_log' as literal.
  const featuresMatch = src.match(/export const PERMISSIONS_FEATURES\s*=\s*\[([\s\S]*?)\]\s*as const/);
  assert(
    !!featuresMatch,
    'A1a · registry.ts declares `export const PERMISSIONS_FEATURES = [...] as const`',
  );
  const featuresBlock = featuresMatch ? featuresMatch[1] : '';
  assert(
    /['"]activity_log['"]/.test(featuresBlock),
    "A1b · PERMISSIONS_FEATURES contains 'activity_log' literal (K3c-ACT-UI bump 21→22)",
  );
  // PERMISSION_META entry present
  assert(
    /activity_log:\s*\{\s*key:\s*'activity_log',\s*group:\s*'features'/.test(src),
    "A1c · PERMISSION_META has activity_log entry with group='features'",
  );
}

// ─── A2 · defaults.ts FOUNDER only ──────────────────────────────────────
{
  const src = read('src/lib/permissions/defaults.ts');
  const founderMatch = src.match(/const FOUNDER_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
  assert(!!founderMatch, 'A2a · defaults.ts declares FOUNDER_DEFAULTS array');
  const founderBlock = founderMatch ? founderMatch[1] : '';
  assert(
    /['"]activity_log['"]/.test(founderBlock),
    "A2b · FOUNDER_DEFAULTS contains 'activity_log' (K3c-ACT-UI seed FOUNDER only)",
  );
  const leaderMatch = src.match(/const LEADER_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
  const leaderBlock = leaderMatch ? leaderMatch[1] : '';
  assert(
    !/['"]activity_log['"]/.test(leaderBlock),
    'A2c · LEADER_DEFAULTS does NOT contain activity_log (LEADER via tick per D067)',
  );
  const staffMatch = src.match(/const STAFF_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
  const staffBlock = staffMatch ? staffMatch[1] : '';
  assert(
    !/['"]activity_log['"]/.test(staffBlock),
    'A2d · STAFF_DEFAULTS does NOT contain activity_log (D307 no staff notice)',
  );
}

// ─── A3 · nav-data.ts /management item has overrideByPermKey Lối B ─────
{
  const src = read('src/components/shell/nav-data.ts');
  // Type declaration
  assert(
    /overrideByPermKey\?:\s*string/.test(src),
    'A3a · NavItem type declares `overrideByPermKey?: string` (Lối B MASTER phán)',
  );
  // /management entry has founderOnly:true AND overrideByPermKey:'activity_log'
  const mgmtLineMatch = src.match(/\{\s*href:\s*['"]\/management['"][^}]*\}/);
  assert(!!mgmtLineMatch, 'A3b · nav-data.ts has /management entry');
  const mgmtLine = mgmtLineMatch ? mgmtLineMatch[0] : '';
  assert(
    /founderOnly:\s*true/.test(mgmtLine),
    'A3c · /management KEEPS founderOnly:true (Lối B preserves count 9 · 0 landed test scope-widen)',
  );
  assert(
    /overrideByPermKey:\s*['"]activity_log['"]/.test(mgmtLine),
    "A3d · /management has overrideByPermKey:'activity_log' (K3c-ACT-UI D067 2-layer gate)",
  );
}

// ─── A4 · visibleSectionsForRole check overrideByPermKey ────────────────
{
  const src = read('src/components/shell/nav-data.ts');
  // Function signature must accept grantedPermKeys param
  assert(
    /grantedPermKeys:\s*string\[\]\s*=\s*\[\]/.test(src),
    'A4a · visibleSectionsForRole signature accepts `grantedPermKeys: string[] = []`',
  );
  // Gate logic uses overrideByPermKey via pre-computed overrideOpen flag
  // (preserves K1b founderOnly branch shape · feedback_source_truth_guard_regex_anchors).
  assert(
    /overrideOpen\s*=\s*!!\(it\.overrideByPermKey\s*&&\s*permKeys\.has\(it\.overrideByPermKey\)\)/.test(src),
    'A4b · pre-compute `overrideOpen = !!(it.overrideByPermKey && permKeys.has(it.overrideByPermKey))` flag',
  );
  // AND the branch consumes it
  assert(
    /it\.founderOnly\s*&&\s*!isFounderOrAbove\s*&&\s*!overrideOpen/.test(src),
    'A4c · founderOnly branch consumes `!overrideOpen` (Lối B override) — return false',
  );
}

// ─── A5 · /management page 2-layer gate (via rbac-gate helpers) + audit ─
{
  const src = read('src/app/(dash)/management/page.tsx');
  // Gate qua helper (K6-α M5 khuôn · 0 inline `isElevated||hasAtLeast(LEADER)`)
  assert(
    /canReadActivityLog\(session\)/.test(src),
    "A5a · management/page.tsx calls `canReadActivityLog(session)` (rbac-gate helper · 2-layer FOUNDER+LEADER+permKey)",
  );
  assert(
    /audit\(session,\s*\{[\s\S]*action:\s*['"]activity_log_viewed['"]/.test(src),
    "A5b · management/page.tsx emits audit('activity_log_viewed') on view (V6 §C3 · RULE-3 no dual-write ActivityEvent)",
  );
  assert(
    /import\s+\{[^}]*canReadActivityLog[^}]*\}\s+from\s+['"]@\/lib\/rbac-gate['"]/.test(src),
    "A5c · management/page.tsx imports canReadActivityLog from '@/lib/rbac-gate' (ARCH §5 nhà chung · K6-α M5)",
  );
  // A5d: rbac-gate helper itself must import hasPermission (permKey source of truth chain)
  const gateSrc = read('src/lib/rbac-gate.ts');
  assert(
    /import\s+\{\s*hasPermission\s*\}\s+from\s+['"]\.\/permissions\/server['"]/.test(gateSrc),
    "A5d · rbac-gate.ts imports hasPermission from './permissions/server' (permKey chain source)",
  );
  assert(
    /hasPermission\(session,\s*['"]activity_log['"]\)/.test(gateSrc),
    "A5e · rbac-gate.ts uses hasPermission(session, 'activity_log') inside canReadActivityLog helper",
  );
}

console.log(`\n▶ kt/K3c-ACT-UI · activity_log permKey + Lối B nav + rbac-gate + audit self-view · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
