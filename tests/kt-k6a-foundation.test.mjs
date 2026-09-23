// K6-α · FOUNDATION & REFACTOR (2026-08-21) — 7 mệnh đề độc lập.
//
// D44 · D71 · D168b · §2.3 ARCHITECTURE_CONTRACT. Test đọc source ts file bằng
// readFileSync + regex (khuôn kt-k1b-role-tier.test.mjs · analytics-features-gate).
// TS runtime import không khả dụng trong node .mjs test runner.
//
// Cấu trúc 7 assertion:
//   M1 · Registry có 21 quyền · 3 nhóm · PERMISSION_META đủ · CẤM `netCostDebt`.
//   M2 · PERMISSIONS_TOOLS 7 khớp GATED_FEATURES 6 + tools_menu.
//   M3 · 4 helper require* (Treasury/Custody) trả Session|Response · evaluateWsRole GIỮ predicate.
//   M4 · Đột biến giả (E13/E23 SÀN): mutate registry Metrics count → guard M1a bắt được.
//   M5 · V5 baseline: 0 runtime hit isElevated||hasAtLeast(LEADER) inline (comment allowed).
//   M6 · assertRowOwnership signature accept `T | null | undefined`.
//   M7 · HELPER_LOCKS +3 entry (requireTreasuryWrite/Read + requireCustodyWrite) với ≥1 lock.
//   M8 · FIX-1 (D169) — 3 building block can* + KHOÁ LIÊN KẾT (không literal):
//        M8a-ÂM: 3 page 0 literal vai trong evaluateWsRole (regex chặn string quote).
//        M8b-DƯƠNG: 3 page import can* từ @/lib/rbac-gate + gán từ chính hàm.
//        M8c-CHÉO 🟥: can*/require* cùng cặp đọc CÙNG một hằng — so tên hằng
//                    xuất hiện trong thân 2 hàm cùng cặp (đọc source rbac-gate.ts).
//                    Đây là assertion bộ guard cũ THIẾU · đột biến MASTER (đổi hằng
//                    LEADER→FOUNDER) trước không bắt được vì mọi guard neo literal.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const REGISTRY_PATH = join(ROOT, 'src/lib/permissions/registry.ts');
const FEATURES_PATH = join(ROOT, 'src/lib/features.ts');
const RBAC_GATE_PATH = join(ROOT, 'src/lib/rbac-gate.ts');
const WORKSPACE_SCOPE_PATH = join(ROOT, 'src/app/api/treasury/_helpers/workspace-scope.ts');
const ATLAS_PATH = join(ROOT, 'scripts/pandora-atlas.mjs');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K6-α · FOUNDATION & REFACTOR · 7 assertion');

// Helper · parse array literal `[ 'a', 'b', ... ] as const` sau tên hằng.
function extractArrayLiteral(src, constName) {
  const re = new RegExp(`export const ${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`);
  const m = src.match(re);
  if (!m) return null;
  const items = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
  return items;
}

// ── M1 · Registry 21 quyền · 3 nhóm · META đủ · CẤM netCostDebt ────────
{
  const src = readFileSync(REGISTRY_PATH, 'utf8');

  const metrics = extractArrayLiteral(src, 'PERMISSIONS_METRICS');
  const tools = extractArrayLiteral(src, 'PERMISSIONS_TOOLS');
  const features = extractArrayLiteral(src, 'PERMISSIONS_FEATURES');
  assert(metrics && metrics.length === 8, `M1a · PERMISSIONS_METRICS.length === 8 (got ${metrics?.length})`);
  assert(tools && tools.length === 7, `M1b · PERMISSIONS_TOOLS.length === 7 (tools_menu + 6 · D71)`);
  assert(features && features.length === 8, `M1c · PERMISSIONS_FEATURES.length === 8 (K-TRAFFIC-V2-β D394 · +enrich-key-approve · K3c-ACT-UI +activity_log)`);
  const totalCount = (metrics?.length || 0) + (tools?.length || 0) + (features?.length || 0);
  assert(totalCount === 23, `M1d · tổng 3 nhóm = 23 (K-TRAFFIC-V2-β bump 22→23 · K3c-ACT-UI bump 21→22 · got ${totalCount})`);

  // PERMISSIONS_ALL spread khai đủ 3 array — regex neo `...PERMISSIONS_METRICS ... PERMISSIONS_TOOLS ... PERMISSIONS_FEATURES`.
  assert(
    /PERMISSIONS_ALL\s*=\s*\[[\s\S]*?\.\.\.PERMISSIONS_METRICS[\s\S]*?\.\.\.PERMISSIONS_TOOLS[\s\S]*?\.\.\.PERMISSIONS_FEATURES[\s\S]*?\]\s*as const/.test(src),
    'M1e · PERMISSIONS_ALL = [...METRICS, ...TOOLS, ...FEATURES] (spread không chép tay)',
  );

  // PERMISSION_META đủ 23 entry — đếm khoá dạng `key: 'x'` bên trong object.
  const metaBlock = src.match(/export const PERMISSION_META[\s\S]*?=\s*\{([\s\S]*?)^\};/m);
  const metaKeyCount = metaBlock ? (metaBlock[1].match(/\bkey:\s*['"][^'"]+['"]/g) || []).length : 0;
  assert(metaKeyCount === 23, `M1f · PERMISSION_META có 23 entry (K-TRAFFIC-V2-β +enrich-key-approve · K3c-ACT-UI +activity_log · got ${metaKeyCount})`);

  // §3.1 CANON v2 · CẤM key `netCostDebt` (Total Bonus là khuyến mãi · D31b).
  const allKeys = [...(metrics || []), ...(tools || []), ...(features || [])];
  assert(!allKeys.includes('netCostDebt'), 'M1g · CẤM key `netCostDebt` (D31b · hồi sinh khái niệm đã bỏ)');
  assert(allKeys.includes('totalBonus'), 'M1h · có key `totalBonus` (CANON v2)');
}

// ── M2 · TOOLS 7 khớp GATED_FEATURES 6 + tools_menu (cross-check drift) ─
{
  const regSrc = readFileSync(REGISTRY_PATH, 'utf8');
  const featSrc = readFileSync(FEATURES_PATH, 'utf8');

  const tools = new Set(extractArrayLiteral(regSrc, 'PERMISSIONS_TOOLS') || []);
  assert(tools.has('tools_menu'), 'M2a · PERMISSIONS_TOOLS chứa `tools_menu` (D71 tầng 1)');

  // GATED_FEATURES keys — quote-quoted trong `'key': { href, label }` cấu trúc.
  const gatedKeys = new Set(
    [...featSrc.matchAll(/^\s*['"]?([\w.\-]+)['"]?\s*:\s*\{/gm)]
      .map((m) => m[1])
      .filter((k) => k.includes('.') || k === 'campaigns.bulk-generator' || /metaspy|settings|campaigns/.test(k))
  );
  assert(gatedKeys.size === 6, `M2b · GATED_FEATURES 6 entry (got ${gatedKeys.size})`);

  for (const k of gatedKeys) {
    if (!tools.has(k)) bad(`M2c · GATED_FEATURES key "${k}" MISSING trong PERMISSIONS_TOOLS (drift D71)`);
  }
  if ([...gatedKeys].every((k) => tools.has(k))) {
    ok('M2c · mọi GATED_FEATURES key có trong PERMISSIONS_TOOLS (D71 khớp)');
  }

  const nonMenu = [...tools].filter((k) => k !== 'tools_menu');
  assert(nonMenu.length === 6 && nonMenu.every((k) => gatedKeys.has(k)),
    'M2d · PERMISSIONS_TOOLS - tools_menu === GATED_FEATURES (không dư item)');
}

// ── M3 · 3 helper require* trả Session|Response · evaluateWsRole GIỮ predicate ─
{
  const src = readFileSync(RBAC_GATE_PATH, 'utf8');

  const requirePattern = /export async function (requireTreasuryWrite|requireTreasuryRead|requireCustodyWrite)\([^)]*\):\s*Promise<Session\s*\|\s*Response>/g;
  const requireMatches = [...src.matchAll(requirePattern)];
  assert(requireMatches.length === 3, `M3a · 3 helper require* trả Session|Response (got ${requireMatches.length})`);

  const bodyOk = /if\s*\(\s*!allowed\s*\)\s*\{[\s\S]{0,80}return new Response\(/g;
  const bodyMatches = [...src.matchAll(bodyOk)];
  // K3c-ACT-UI (2026-08-29 · D297): +1 requireActivityDigestEdit (FOUNDER-only body
  // dùng chung shape `if (!allowed) { return new Response(...)`) ⇒ 3→4. requireActivityLogRead
  // dùng shape khác (2-lớp FOUNDER-or-LEADER+permKey) nên KHÔNG cộng thêm ở đây.
  assert(bodyMatches.length === 4, `M3b · 4 helper thân TỪ CHỐI trực tiếp bằng new Response(...) khi !allowed (§2.3 · K3c-ACT-UI +requireActivityDigestEdit)`);

  const predicateReturn = /:\s*Promise<\{\s*allowed:\s*true\s*\}\s*\|\s*\{\s*allowed:\s*false;\s*error:\s*string\s*\}>/g;
  const predMatches = [...src.matchAll(predicateReturn)];
  assert(predMatches.length === 0, `M3c · 0 helper require* còn shape predicate {allowed:true}|{allowed:false;error} (D168b nợ đã đóng)`);

  const evalPattern = /export async function evaluateWsRole\([^)]*\):\s*Promise<\{\s*allowed:\s*boolean;\s*wsRole:\s*string\s*\|\s*null\s*\}>/;
  assert(evalPattern.test(src), 'M3d · evaluateWsRole GIỮ predicate {allowed:boolean; wsRole} (building block · KHÔNG phải cửa)');
}

// ── M4 · Đột biến 2 chiều (E13/E23 SÀN không TRẦN) ─────────────────────
{
  // Đột biến: nếu ai hồi sinh predicate shape ở require* thì M3c phải kêu.
  const src = readFileSync(RBAC_GATE_PATH, 'utf8');
  const mutated = src.replace(
    /export async function requireTreasuryWrite\(session: Session\): Promise<Session \| Response>/,
    'export async function requireTreasuryWrite(session: Session): Promise<{ allowed: true } | { allowed: false; error: string }>',
  );
  const mutatedRequire3 = mutated.match(/Promise<Session\s*\|\s*Response>/g) || [];
  const mutatedPred = mutated.match(/:\s*Promise<\{\s*allowed:\s*true\s*\}\s*\|\s*\{\s*allowed:\s*false;\s*error:\s*string\s*\}>/g) || [];
  // K3c-ACT-UI: baseline 3 helpers + 2 K3c helpers (requireActivityLogRead + requireActivityDigestEdit)
  // = 5 helpers with Promise<Session | Response> sig. Mutate 1 treasury → 4 remaining.
  assert(mutatedRequire3.length === 4, `M4a · đột biến predicate 1 helper ⇒ 4/5 helper khớp shape TỪ CHỐI (K3c-ACT-UI +2 helpers · guard M3a bắt được)`);
  assert(mutatedPred.length === 1, `M4b · đột biến predicate 1 helper ⇒ 1 hit shape predicate (guard M3c bắt được)`);
}

// ── M5 · V5 baseline: 0 runtime hit isElevated||hasAtLeast(LEADER) inline ─
{
  const APP_DIRS = [join(ROOT, 'src/app/(dash)'), join(ROOT, 'src/app/api')];
  const files = [];
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  }
  for (const d of APP_DIRS) walk(d);

  function stripComments(s) {
    return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' ');
  }
  const runtimePat = /isElevated[^\n]*hasAtLeast[^\n]*LEADER|!isElevated[^\n]*!hasAtLeast/;
  const hits = [];
  for (const f of files) {
    const stripped = stripComments(readFileSync(f, 'utf8'));
    if (runtimePat.test(stripped)) hits.push(f.replace(ROOT + '/', '').replace(ROOT + '\\', ''));
  }
  assert(hits.length === 0,
    `M5 · runtime hit inline "isElevated||hasAtLeast(LEADER)" = ${hits.length} (baseline 11 → 0 · V5 hoàn tất). Còn: ${hits.join(', ') || '(none)'}`);
}

// ── M6 · assertRowOwnership signature accept null | undefined ──────────
{
  const src = readFileSync(WORKSPACE_SCOPE_PATH, 'utf8');
  const sigPattern = /assertRowOwnership<T extends \{ workspaceId: number \}>[\s\S]{0,200}row:\s*T\s*\|\s*null\s*\|\s*undefined/;
  assert(sigPattern.test(src),
    'M6a · assertRowOwnership signature accept `T | null | undefined` (K9b landmine 3 cleaner API)');
  assert(/if\s*\(\s*!row\s*\)/.test(src) && /status:\s*404/.test(src),
    'M6b · assertRowOwnership trả 404 opaque khi row null/undefined (K9a khuôn giữ)');
}

// ── M7 · HELPER_LOCKS +3 entry treasury + custody ───────────────────────
{
  const src = readFileSync(ATLAS_PATH, 'utf8');
  const bumpEntries = [
    ['requireTreasuryWrite', /requireTreasuryWrite:\s*\['authn',\s*'role'\],/],
    ['requireTreasuryRead',  /requireTreasuryRead:\s*\['authn',\s*'role'\],/],
    ['requireCustodyWrite',  /requireCustodyWrite:\s*\['authn',\s*'role'\],/],
  ];
  for (const [name, pat] of bumpEntries) {
    assert(pat.test(src), `M7 · HELPER_LOCKS entry ${name}: ['authn','role']`);
  }
  const emptyEntry = /require(Treasury(Write|Read)|CustodyWrite):\s*\[\s*\]/;
  assert(!emptyEntry.test(src), 'M7z · KHÔNG entry treasury/custody rỗng lock (§2.3 mỗi entry ≥1 lock)');
}

// ── M8 · FIX-1 (D169) · 3 can* building block + KHOÁ LIÊN KẾT ──────────
{
  const src = readFileSync(RBAC_GATE_PATH, 'utf8');

  // M8-DƯƠNG · 3 can* tồn tại · trả Promise<boolean> · nội bộ dùng evaluateWsRole
  const canPatterns = [
    ['canWriteTreasury', /export async function canWriteTreasury\(session: Session\):\s*Promise<boolean>/],
    ['canReadTreasury',  /export async function canReadTreasury\(session: Session\):\s*Promise<boolean>/],
    ['canWriteCustody',  /export async function canWriteCustody\(session: Session\):\s*Promise<boolean>/],
  ];
  for (const [name, pat] of canPatterns) {
    assert(pat.test(src), `M8-DƯƠNG · ${name} tồn tại · Promise<boolean> (§4.1 building block UI)`);
  }

  // M8-DƯƠNG · 3 page import can* + gán từ chính hàm
  const FUND_PAGE = readFileSync(join(ROOT, 'src/app/(dash)/treasury/fund/page.tsx'), 'utf8');
  const EXPENSES_PAGE = readFileSync(join(ROOT, 'src/app/(dash)/expenses/page.tsx'), 'utf8');
  const RECON_PAGE = readFileSync(join(ROOT, 'src/app/(dash)/treasury/reconciliation/page.tsx'), 'utf8');

  assert(/import\s*\{[^}]*canWriteTreasury[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(FUND_PAGE),
    'M8-DƯƠNG · treasury/fund/page.tsx import canWriteTreasury từ @/lib/rbac-gate');
  assert(/await\s+canWriteTreasury\s*\(\s*session\s*\)/.test(FUND_PAGE),
    'M8-DƯƠNG · treasury/fund/page.tsx gán từ await canWriteTreasury(session)');

  assert(/import\s*\{[^}]*canWriteTreasury[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(EXPENSES_PAGE),
    'M8-DƯƠNG · expenses/page.tsx import canWriteTreasury từ @/lib/rbac-gate');
  assert(/canWriteTreasury\s*\(\s*session\s*\)/.test(EXPENSES_PAGE),
    'M8-DƯƠNG · expenses/page.tsx gọi canWriteTreasury(session) (giữ Promise · Promise.all vế 6)');

  assert(/import\s*\{[^}]*canWriteCustody(?:\s+as\s+\w+)?[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(RECON_PAGE),
    'M8-DƯƠNG · treasury/reconciliation/page.tsx import canWriteCustody từ @/lib/rbac-gate');
  // Cho phép alias (import ... as X) — page có thể alias để tránh đụng biến local.
  assert(/await\s+canWrite(Custody|CustodyFn)\s*\(\s*session\s*\)/.test(RECON_PAGE),
    'M8-DƯƠNG · treasury/reconciliation/page.tsx gán từ await canWriteCustody(...)(session) (chấp nhận alias)');

  // M8-ÂM · 3 page 0 literal vai trong evaluateWsRole cho SÀN GHI.
  // Cụ thể: KHÔNG được có `evaluateWsRole(session, 'LEADER'|'FOUNDER')` cho canWrite/canWriteCustody.
  // Gate TRANG dùng `evaluateWsRole(session, LEADER_MIN)` (identifier, KHÔNG literal) — cho phép.
  // Regex chỉ match string literal quoted (single/double), không match identifier.
  const literalRolePat = /evaluateWsRole\s*\(\s*session\s*,\s*['"](?:LEADER|FOUNDER|STAFF|SYSTEM)['"]\s*\)/g;
  for (const [name, srcPage] of [['treasury/fund/page.tsx', FUND_PAGE], ['expenses/page.tsx', EXPENSES_PAGE], ['treasury/reconciliation/page.tsx', RECON_PAGE]]) {
    const literalHits = [...srcPage.matchAll(literalRolePat)];
    // Trừ đi gate TRANG: mỗi page có đúng 1 gate TRANG dùng identifier LEADER_MIN (không match).
    // Nên literalHits phải = 0 sau FIX-1.
    assert(literalHits.length === 0,
      `M8-ÂM · ${name}: 0 literal vai trong evaluateWsRole (hits=${literalHits.length}, sample=${literalHits.map(h=>h[0]).join('|')})`);
  }

  // M8-CHÉO 🟥 — mệnh đề TRUNG TÂM: can*/require* cùng cặp đọc CÙNG hằng.
  // Đo bằng cách extract thân từng hàm và tìm tên hằng identifier trong đó.
  function bodyOf(fnName) {
    // Extract chỉ trong {...} của hàm — brace-matching để không lấn sang hàm kế
    // (comment header của hàm sau nằm TRƯỚC `export async function` nên naive
    // slice sẽ ăn lẫn text — bệnh đã bắt được ở lần chạy đầu).
    const start = src.indexOf(`function ${fnName}(`);
    if (start < 0) return '';
    const braceOpen = src.indexOf('{', start);
    if (braceOpen < 0) return '';
    let depth = 1;
    let i = braceOpen + 1;
    while (i < src.length && depth > 0) {
      const ch = src[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    return src.slice(braceOpen, i);
  }
  const constNames = ['TREASURY_WRITE_MIN', 'TREASURY_READ_MIN', 'CUSTODY_WRITE_MIN'];
  function constUsedInBody(body) {
    return constNames.filter((c) => new RegExp(`\\b${c}\\b`).test(body));
  }
  const pairs = [
    ['requireTreasuryWrite', 'canWriteTreasury'],
    ['requireTreasuryRead',  'canReadTreasury'],
    ['requireCustodyWrite',  'canWriteCustody'],
  ];
  for (const [reqFn, canFn] of pairs) {
    const reqBody = bodyOf(reqFn);
    const canBody = bodyOf(canFn);
    const reqConsts = new Set(constUsedInBody(reqBody));
    const canConsts = new Set(constUsedInBody(canBody));
    // Cả hai phải dùng CÙNG hằng (không rỗng · giao khác trống).
    const shared = [...reqConsts].filter((c) => canConsts.has(c));
    assert(reqConsts.size > 0 && canConsts.size > 0 && shared.length > 0,
      `M8-CHÉO 🟥 · cặp (${reqFn} · ${canFn}) đọc CÙNG hằng · req=${[...reqConsts].join('|')||'∅'} can=${[...canConsts].join('|')||'∅'} shared=${shared.join('|')||'∅'}`);
    // Mạnh hơn: mỗi cặp phải dùng ĐÚNG 1 hằng chung (không lẫn 2 hằng chéo).
    assert(shared.length === 1,
      `M8-CHÉO 🟥 · cặp (${reqFn} · ${canFn}) đọc CHÍNH XÁC 1 hằng chung, không lẫn chéo · shared=${shared.join('|')}`);
  }

  // M8-CHÉO cường độ 2: KIỂM ĐỦ CẶP — cặp (W,W) dùng WRITE_MIN, (R,R) dùng READ_MIN, (C,C) dùng CUSTODY_MIN.
  // Đột biến ③ (canWriteCustody đọc nhầm TREASURY_WRITE_MIN) sẽ đỏ ở đây.
  const expectedConst = {
    'canWriteTreasury':      'TREASURY_WRITE_MIN',
    'canReadTreasury':       'TREASURY_READ_MIN',
    'canWriteCustody':       'CUSTODY_WRITE_MIN',
    'requireTreasuryWrite':  'TREASURY_WRITE_MIN',
    'requireTreasuryRead':   'TREASURY_READ_MIN',
    'requireCustodyWrite':   'CUSTODY_WRITE_MIN',
  };
  for (const [fn, expected] of Object.entries(expectedConst)) {
    const body = bodyOf(fn);
    const used = constUsedInBody(body);
    assert(used.includes(expected) && used.length === 1,
      `M8-CHÉO 🟥 · ${fn} đọc hằng ${expected} (chống đột biến đọc nhầm hằng chéo) · thấy=${used.join('|')||'∅'}`);
  }
}

// ── Kết ─────────────────────────────────────────────────────────────────
console.log(`\n=== K6-α · ${pass} pass · ${fail} fail ===\n`);
if (fail > 0) process.exit(1);
