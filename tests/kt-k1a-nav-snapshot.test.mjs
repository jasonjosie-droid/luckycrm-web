// K1a-NAV6 · SNAPSHOT GUARD (2026-08-29) — source-truth + behavioral per-role.
//
// SOURCE: plans/20260829-lkcrm-v2/PLAN.md §5-K1a · EXECUTOR §K1a V4 · BẢNG V0
// MASTER duyệt qua SendMessage 29/08. D291·D302·D067·D073·D198·D299.
//
// 5 nhóm guard:
//   (a) SOURCE · 6 key section theo THỨ TỰ ['overview','operations','finance',
//       'tools','team','admin'] — sau regroup D302.
//   (b) SOURCE · 46 item tổng (45 cũ + /management mới; xoá section 'ads' và
//       gộp 4 item vào 'operations'; move Money Guide + Mail Resources).
//   (c) SOURCE · WIRE V3 giao diện: (i) visibleSectionsForRole nhận
//       `grantedToolPermKeys` param · (ii) filter section Tools bằng
//       `tools_menu` · (iii) filter per-item bằng `hrefToToolPermKey` +
//       toolPermKeys.has(permKey); (iv) hrefToToolPermKey xuất từ features.ts;
//       (v) layout server call getGrantedPermissions + pass prop; (vi)
//       DashChrome forward prop.
//   (d) BEHAVIORAL · 5 kịch bản per-role qua mirror `visibleSectionsForRole`
//       trong test (nav-data.ts .ts + path alias `@/lib` khiến native
//       import không phân giải; parse SECTIONS từ source rồi chạy filter mirror):
//         (1) SYSTEM: 46 tổng
//         (2) FOUNDER · workspace grant full 6 tools · tick full 7 permkeys: 40
//         (3) LEADER · grant full · tick full: 31
//         (4) STAFF · KHÔNG tick nào: 13
//         (5) STAFF · tick full 7 permkeys: 19 (chứng minh D067 vế tick per-user WIRE)
//   (e) WIRE proof: /management ẨN với LEADER (kể cả grant/tick full) vì
//       founderOnly TẠM K1a (chờ K3c wave-3 upgrade sang gate 2-layer với
//       permKey activity_log).
//
// ĐỘT BIẾN (M5 · D177/D281) — chứng minh assertion đỏ đúng tên:
//   • xoá 1 item founderOnly ('/management') trong nav-data.ts ⇒ (b) 46→45
//     ĐỎ · (d)(2) FOUNDER 40→39 ĐỎ · (e) sanity ĐỎ (không thấy /management ở
//     Team dù là FOUNDER).
//   • xoá dòng filter `s.key !== 'tools'` ⇒ (c)(ii) source-truth ĐỎ · (d)(4)
//     STAFF 13→19 ĐỎ (STAFF không tick nhưng thấy section Tools 6 items).
//   • xoá `hrefToToolPermKey` khỏi filter per-item ⇒ (c)(iii) ĐỎ · (d)(5)
//     STAFF-full-tick 19→13 hoặc lệch (STAFF tick 7 nhưng vẫn ẩn 6 tools).
//   • đổi cờ '/management' từ founderOnly sang leaderOnly ⇒ (e) LEADER thấy
//     /management ĐỎ · (d)(3) LEADER 31→32 ĐỎ.
// Revert bằng backup ngoài tsc scope (memory feedback_backup_outside_tsc_scope).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const NAV_PATH   = join(ROOT, 'src', 'components', 'shell', 'nav-data.ts');
const FEAT_PATH  = join(ROOT, 'src', 'lib', 'features.ts');
const LAYOUT     = join(ROOT, 'src', 'app', '(dash)', 'layout.tsx');
const CHROME     = join(ROOT, 'src', 'components', 'shell', 'DashChrome.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const navSrc  = readFileSync(NAV_PATH, 'utf8');
const navCode = stripComments(navSrc);
const featSrc = readFileSync(FEAT_PATH, 'utf8');
const layoutSrc = readFileSync(LAYOUT, 'utf8');
const chromeSrc = readFileSync(CHROME, 'utf8');

console.log('\n▶ kt/K1a-NAV6 · SNAPSHOT GUARD · D291·D302·D067·D073·D198·D299');

// ── (a) 6 key section theo THỨ TỰ D302 ──────────────────────────────────
console.log('\n▪ (a) 6 key section D302 theo THỨ TỰ');

const EXPECTED_KEYS = ['overview', 'operations', 'finance', 'tools', 'team', 'admin'];
const keyMatches = [...navCode.matchAll(/key:\s*'([a-z_]+)'/g)].map((m) => m[1]);
assert(
  keyMatches.length === EXPECTED_KEYS.length,
  `SECTIONS có ${EXPECTED_KEYS.length} key (đếm được ${keyMatches.length})`,
);
assert(
  JSON.stringify(keyMatches) === JSON.stringify(EXPECTED_KEYS),
  `key theo thứ tự [${EXPECTED_KEYS.join(' · ')}] (thực: [${keyMatches.join(' · ')}])`,
);

// ── (b) 46 item tổng ─────────────────────────────────────────────────────
console.log('\n▪ (b) 46 item tổng (45 cũ + /management; xoá section Ads gộp Operations)');

const hrefMatches = [...navCode.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
assert(
  hrefMatches.length === 52,
  `Tổng item = 52 (§HF-NAV-RECON +/reconciliation · K-CAMPAIGN-ESTIMATOR +2 bid/revenue · D468 +/settings/identity-reveal · đếm được ${hrefMatches.length})`,
);
{
  const seen = new Set();
  const dupes = [];
  for (const h of hrefMatches) {
    if (seen.has(h)) dupes.push(h);
    seen.add(h);
  }
  assert(dupes.length === 0, `KHÔNG href trùng lặp (dupes: ${dupes.join(',') || '(none)'})`);
}
// Sanity: /management (mới) + /help/money (dời Finance) + /settings/mail-resources (dời Admin) đều có.
assert(hrefMatches.includes('/management'), '(b·sanity) /management mới có mặt (Team · founderOnly)');
assert(hrefMatches.includes('/help/money'), '(b·sanity) /help/money còn — dời Admin→Finance');
assert(hrefMatches.includes('/settings/mail-resources'), '(b·sanity) /settings/mail-resources còn — dời Operations→Admin');
// ÂM: section 'ads' đã xoá — key không xuất hiện
assert(!keyMatches.includes('ads'), '(b·ÂM) section key "ads" đã XOÁ (4 item gộp Operations)');

// ── (c) WIRE V3 giao diện — source-truth grep ──────────────────────────
console.log('\n▪ (c) WIRE V3 · signature + section-Tools gate + per-item gate + layout + chrome');

// (c-i) visibleSectionsForRole signature có param grantedToolPermKeys
assert(
  /visibleSectionsForRole\s*\(\s*role:\s*string,\s*isElevated[^)]*grantedHrefs:\s*string\[\][^)]*grantedToolPermKeys:\s*string\[\]/s.test(navCode),
  '(c-i) visibleSectionsForRole SIGNATURE có `grantedToolPermKeys: string[]` (D067 wire tick per-user)',
);

// (c-ii) filter section Tools bằng tools_menu (§5-D MASTER phán a)
assert(
  /s\.key\s*!==\s*'tools'\s*\|\|\s*isElevated\s*\|\|\s*toolPermKeys\.has\('tools_menu'\)/.test(navCode),
  '(c-ii) Section Tools ẨN cho non-SYSTEM khi vắng tools_menu permKey',
);

// (c-iii) per-item gate 2-layer với hrefToToolPermKey
assert(
  /hrefToToolPermKey\s*\(\s*it\.href\s*\)/.test(navCode),
  '(c-iii) Per-item filter dùng hrefToToolPermKey(it.href) → permKey rồi tra toolPermKeys',
);
assert(
  /toolPermKeys\.has\s*\(\s*permKey\s*\)/.test(navCode),
  '(c-iii) Per-item filter kiểm toolPermKeys.has(permKey) (D067 wire tick per-user)',
);

// (c-iv) features.ts export hrefToToolPermKey
assert(
  /export\s+function\s+hrefToToolPermKey\s*\(\s*href:\s*string\s*\)/.test(featSrc),
  '(c-iv) features.ts export function hrefToToolPermKey(href: string)',
);

// (c-v) layout.tsx call getGrantedPermissions + PERMISSIONS_TOOLS filter + pass prop
assert(
  /getGrantedPermissions\s*\(\s*session\s*\)/.test(layoutSrc),
  '(c-v) layout.tsx call getGrantedPermissions(session) (server-only)',
);
assert(
  /PERMISSIONS_TOOLS/.test(layoutSrc) && /grantedToolPermKeys\s*=\s*grantedPerms\.filter/.test(layoutSrc),
  '(c-v) layout.tsx filter grantedPerms qua PERMISSIONS_TOOLS → grantedToolPermKeys',
);
assert(
  /grantedToolPermKeys\s*=\s*\{?grantedToolPermKeys\}?/.test(layoutSrc),
  '(c-v) layout.tsx PASS prop `grantedToolPermKeys` xuống <DashChrome>',
);

// (c-vi) DashChrome forward prop
assert(
  /grantedToolPermKeys\s*=\s*\[\]/.test(chromeSrc),
  '(c-vi) DashChrome DESTRUCTURE prop `grantedToolPermKeys` với default = []',
);
assert(
  /visibleSectionsForRole\s*\(\s*session\.role,[^)]*grantedHrefs,\s*grantedToolPermKeys[\s,\w]*\)/.test(chromeSrc),
  '(c-vi) DashChrome forward `grantedToolPermKeys` vào visibleSectionsForRole (đúng vị trí param 4 · K3c-ACT-UI thêm grantedPermKeys param 5 Lối B)',
);

// ── (d) BEHAVIORAL · mirror visibleSectionsForRole để đo per-role ───────
console.log('\n▪ (d) BEHAVIORAL 5 kịch bản per-role (mirror filter · SECTIONS parsed từ source)');

// Parse SECTIONS từ navCode. Approach: mỗi section = block '{ key: X, ..., items: [ ... ], },'.
// Vì comment đã strip và items chỉ chứa `{ href: 'X', ..., },` lồng 1 cấp, dùng
// state machine tay đơn giản (đếm braces) để tách per-section items.

function parseSections(code) {
  const result = [];
  // Find `SECTIONS: NavSection[] = [` — bracket đích LÀ `=` phía sau, không phải
  // ngoặc kiểu `NavSection[]`. Regex match `= [` để cắt đúng chỗ.
  const arrM = /SECTIONS\s*:\s*NavSection\[\]\s*=\s*\[/.exec(code);
  if (!arrM) return result;
  let i = arrM.index + arrM[0].length; // ngay sau `[`
  while (i < code.length) {
    // Skip whitespace/commas
    while (i < code.length && /[\s,]/.test(code[i])) i++;
    if (code[i] === ']') break;
    if (code[i] !== '{') break;
    // Find matching brace
    let depth = 1;
    const startObj = i;
    i++;
    while (i < code.length && depth > 0) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') depth--;
      if (depth === 0) break;
      i++;
    }
    const block = code.slice(startObj, i + 1);
    i++;

    // Extract key, adminOnly, items
    const keyM = block.match(/key:\s*'([a-z_]+)'/);
    if (!keyM) continue;
    const adminM = /adminOnly:\s*true/.test(block);
    const items = [];
    // Items are inline {...} objects; simple parse per href line + optional flags
    const itemRe = /\{[^{}]*href:\s*'([^']+)'[^{}]*\}/g;
    let m;
    while ((m = itemRe.exec(block)) !== null) {
      const raw = m[0];
      const href = m[1];
      items.push({
        href,
        elevatedOnly: /elevatedOnly:\s*true/.test(raw),
        founderOnly: /founderOnly:\s*true/.test(raw),
        leaderOnly: /leaderOnly:\s*true/.test(raw),
      });
    }
    result.push({ key: keyM[1], adminOnly: adminM, items });
  }
  return result;
}

const parsed = parseSections(navCode);
assert(parsed.length === 6, `(d·parse) SECTIONS parse ra ${parsed.length} section (kỳ vọng 6)`);
const parsedItemsTotal = parsed.reduce((s, x) => s + x.items.length, 0);
assert(parsedItemsTotal === 52, `(d·parse) tổng item parsed = 52 (§HF-NAV-RECON · K-CAMPAIGN-ESTIMATOR +2 · D468 +identity-reveal · được ${parsedItemsTotal})`);

// Mirror role rank + filter — GIỮ ĐỒNG BỘ với role-rank.mjs + nav-data.ts.
const ROLE_RANK = { SYSTEM: 9, FOUNDER: 5, LEADER: 3, STAFF: 1 };
function hasAt(r, m) { return (ROLE_RANK[r] || 0) >= (ROLE_RANK[m] || 0); }
const GATED_HREFS = [
  '/campaigns/bulk-generator',
  '/ads-scanner',
  '/traffic-analysis',
  '/affiliate-programs',
  '/spy-hub',
  '/settings/discovery-schedule',
];
const HREF_TO_PERM = {
  '/campaigns/bulk-generator':    'campaigns.bulk-generator',
  '/ads-scanner':                 'metaspy.ads-scanner',
  '/traffic-analysis':            'metaspy.traffic-analysis',
  '/affiliate-programs':          'metaspy.affiliate-programs',
  '/spy-hub':                     'metaspy.spy-hub',
  '/settings/discovery-schedule': 'settings.discovery-schedule',
};

function visible(role, isElevated, grantedHrefs = [], grantedToolPermKeys = []) {
  const isLeaderOrAbove = isElevated || hasAt(role, 'LEADER');
  const isFounderOrAbove = isElevated || hasAt(role, 'FOUNDER');
  const isAdmin = isLeaderOrAbove;
  const granted = new Set(grantedHrefs);
  const gated = new Set(GATED_HREFS);
  const toolKeys = new Set(grantedToolPermKeys);
  return parsed
    .filter((s) => !s.adminOnly || isAdmin)
    .filter((s) => s.key !== 'tools' || isElevated || toolKeys.has('tools_menu'))
    .map((s) => ({
      key: s.key,
      items: s.items.filter((it) => {
        if (it.elevatedOnly && !isElevated) return false;
        if (it.founderOnly && !isFounderOrAbove) return false;
        if (it.leaderOnly && !isLeaderOrAbove) return false;
        if (gated.has(it.href) && !isElevated) {
          if (!granted.has(it.href)) return false;
          const permKey = HREF_TO_PERM[it.href];
          if (!permKey || !toolKeys.has(permKey)) return false;
        }
        return true;
      }),
    }))
    .filter((s) => s.items.length > 0);
}

function total(role, isElevated, gh, gtk) {
  return visible(role, isElevated, gh, gtk).reduce((s, x) => s + x.items.length, 0);
}

const TOOL_KEYS_FULL = ['tools_menu', ...GATED_HREFS.map((h) => HREF_TO_PERM[h])];

// (d)(1) SYSTEM: 47 tổng — bypass mọi filter (§HF-NAV-RECON +/treasury/reconciliation)
{
  const t = total('SYSTEM', true);
  assert(t === 52, `(d·1) elevated (isElevated bypass · nav UI capability): total=52 (được ${t})`);
}

// K-AFFPROFILE-MODEL M2 · 2026-09-13: +2 Operations items (Affiliate Profiles +
// Affiliate Accounts) added to nav-data · every role that sees Operations
// section gains +2 items · counts bumped 41→43 · 32→34 · 13→15 · 19→21.
// K-CAMPAIGN-ESTIMATOR · 2026-09-22 · D456: +2 STAFF-visible Operations items
// (Bid Calculator + Revenue Planner · no gating) → every role +2 again:
// 43→45 · 34→36 · 15→17 · 21→23.
// (d)(2) FOUNDER · workspace grant 6 tools + tick full 7 permkeys: 45 (M2 +2 · EST +2)
{
  const t = total('FOUNDER', false, GATED_HREFS, TOOL_KEYS_FULL);
  assert(t === 46, `(d·2) FOUNDER · grant+tick full: total=46 (D468 +/settings/identity-reveal founderOnly · được ${t})`);
}

// (d)(3) LEADER · grant full + tick full: 36 (M2 +2 · EST +2 · was 34)
{
  const t = total('LEADER', false, GATED_HREFS, TOOL_KEYS_FULL);
  assert(t === 36, `(d·3) LEADER · grant+tick full: total=36 (được ${t})`);
}

// (d)(4) STAFF · KHÔNG tick nào (workspace grant có/không không quan trọng): 17 (M2 +2 · EST +2)
{
  const t = total('STAFF', false, GATED_HREFS, []);
  assert(t === 17, `(d·4) STAFF · KHÔNG tick: total=17 (được ${t})`);
}

// (d)(5) STAFF · tick full 7 permkeys + workspace grant full: 23 (M2 +2 · EST +2 · was 21)
{
  const t = total('STAFF', false, GATED_HREFS, TOOL_KEYS_FULL);
  assert(t === 23, `(d·5) STAFF · tick full 7 permkeys: total=23 (D067 vế tick per-user WIRE · được ${t})`);
}

// ── (e) WIRE proof · /management ẨN với LEADER (founderOnly TẠM K1a) ─────
console.log('\n▪ (e) /management gate · founderOnly TẠM K1a (chờ K3c upgrade)');

{
  const secs = visible('LEADER', false, GATED_HREFS, TOOL_KEYS_FULL);
  const teamItems = (secs.find((s) => s.key === 'team')?.items || []).map((it) => it.href);
  assert(
    !teamItems.includes('/management'),
    '(e) LEADER · grant+tick full · /management VẪN ẨN (founderOnly, chờ K3c cấp permKey activity_log)',
  );
}
{
  const secs = visible('FOUNDER', false, GATED_HREFS, TOOL_KEYS_FULL);
  const teamItems = (secs.find((s) => s.key === 'team')?.items || []).map((it) => it.href);
  assert(
    teamItems.includes('/management'),
    '(e·sanity) FOUNDER · /management HIỆN (founderOnly qua)',
  );
}

// ── (f) Section counts per BẢNG V0 MASTER duyệt ─────────────────────────
console.log('\n▪ (f) Section counts hiện diện per BẢNG V0 (mỗi section · SYSTEM bypass full)');

const SYSTEM_EXPECTED = { overview: 2, operations: 10, finance: 6, tools: 6, team: 7, admin: 21 };  // M2 operations 6→8 · K-CAMPAIGN-ESTIMATOR 8→10 (+/bid-calculator +/revenue-planner · D456) · D468 admin 20→21 (+/settings/identity-reveal)
{
  const secs = visible('SYSTEM', true);
  for (const [key, expected] of Object.entries(SYSTEM_EXPECTED)) {
    const actual = secs.find((s) => s.key === key)?.items.length || 0;
    assert(actual === expected, `(f) SYSTEM section ${key} = ${expected} (được ${actual})`);
  }
}

console.log(`\n▶ kt/K1a-NAV6 · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
