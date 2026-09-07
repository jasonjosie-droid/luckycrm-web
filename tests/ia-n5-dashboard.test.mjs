// IA/N5 (2026-08-12 · D13) · SOURCE-TRUTH GUARD cho dashboard v2.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 5 điều (EXECUTOR §10 V4):
//
//   (a)  WHITELIST import trong DashboardV1Client — bộ widget còn lại + ExplainButton
//        (luật 23) · KHÔNG import GatewaySplitW10 (StrategyMatrixW17 file removed
//        by HF-STRATEGY-DROP 30/08 — no path to re-import; guard dropped)
//   (a2) file còn đúng 1 `<ExplainButton topic="billing-canon" ...` (dòng 67 hiện tại) —
//        đột biến xoá dòng đó phải ĐỎ (luật 23 · call-site tài sản)
//   (b)  thứ tự render: W13 → W11 → Tasks → Team → W12 → W18
//        (regex `find first occurrence`, ép offset tăng nghiêm ngặt)
//   (c)  quét toàn `dashboard/widgets/`: 0 hit `href="/treasury"` · 0 hit `href="/tasks"` ·
//        TasksCard trỏ `/employees/tasks` · CONTROL DƯƠNG (luật 26): `/alerts` > 0,
//        `/commission` > 0 (phép đo biết kêu)
//   (d)  3 label đã đổi: TopProjectsW11 "Top Offers" · NewProjectsW18 "New Offers · last 24h"
//        · TasksCard "Tasks" (bỏ "Nhiệm vụ")
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §10 V4 mẫu):
//   • SAI: thêm lại import GatewaySplitW10 → ĐỎ (a) ·
//     ĐÚNG-VIẾT-KHÁC: đổi tên biến nội bộ `const showSystemBanner =` → `const showBanner =` → XANH.
//   • SAI: xoá dòng `<ExplainButton topic="billing-canon" />` → ĐỎ (a2) ·
//     ĐÚNG-VIẾT-KHÁC: đổi `topic="billing-canon"` sang cùng nội dung khác định danh —
//     giữ literal `topic="billing-canon"` là bất biến, không mutate ĐÚNG bằng cách này.
//   • SAI: thêm lại 1 `href="/treasury"` bất kỳ vào widget → ĐỎ (c) ·
//     SAI: đổi TasksCard trỏ `/tasks` → ĐỎ (c) ·
//     ĐÚNG-VIẾT-KHÁC: đổi `href="/alerts"` → `href={'/alerts'}` — control vẫn thấy `/alerts` → XANH.
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DASH_DIR = join(ROOT, 'src', 'app', '(dash)', 'dashboard');
const WIDGETS_DIR = join(DASH_DIR, 'widgets');

const CLIENT_FILE     = join(DASH_DIR, 'DashboardV1Client.tsx');
const TOP_PROJECTS_FILE = join(WIDGETS_DIR, 'TopProjectsW11.tsx');
const NEW_PROJECTS_FILE = join(WIDGETS_DIR, 'side', 'NewProjectsW18.tsx');
const TASKS_CARD_FILE   = join(WIDGETS_DIR, 'side', 'TasksCard.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N5 · dashboard v2 source-truth guard');

// Strip block/line/JSX comments để guard đọc CODE thật, không kêu vì mô tả trong
// docstring (feedback_source_truth_guard_regex_anchors + N1b-3 mở rộng JSX).
function stripComments(src) {
  // JSX comment {/* ... */}
  let out = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  // Block /* ... */
  out = out.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  // Line // (không phải `://` protocol)
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// ─── (a) WHITELIST import DashboardV1Client ────────────────────────────────
console.log('\n▪ (a) DashboardV1Client · WHITELIST import + no W10/W17');

const clientSrc = readFileSync(CLIENT_FILE, 'utf8');
const clientCode = stripComments(clientSrc);

// Bộ widget CÒN LẠI sau D13 (bỏ GatewaySplitW10 render).
// HF-STRATEGY-DROP (30/08): StrategyMatrixW17 file removed entirely.
// K-DASH-V2-HF-α (2026-09-07 · Jason phán · Issue 3): ExplainButton REMOVED from
// dashboard (duplicate with AppBar `dv2-chrome-btn` /help/money link). Luật 23
// nút `?` là tài sản vẫn giữ Ở CÁC MÀN KHÁC (fund/net-profit/offer/etc — see
// ia-n7-explain whitelist) · chỉ dashboard drop the duplicate.
const EXPECTED_IMPORTS = [
  'TimeframeControl',
  'GranularityBadge',
  'AlertStripW15',
  'HeroBigW6',
  'HeroBigW5',
  'SubTileW3',
  'SubTileW2',
  // D215 · HF-BONUS-SURFACE · BudgetRingW9 đã xoá (bind sai unpaidUsd).
  'MonthlyPLBarsW8',
  'ExpenseChipsW13',
  'TasksCard',
  'CidRiskW12',
  'NewProjectsW18',
  'TeamActivityCard',
  'TopProjectsW11',
  'SystemLensBanner',
  'TrackPageView',
];

const FORBIDDEN_IMPORTS = ['GatewaySplitW10'];

for (const name of EXPECTED_IMPORTS) {
  const re = new RegExp(`import\\s+${name}\\s+from\\s+['"]`);
  assert(re.test(clientCode), `DashboardV1Client import ${name}`);
}

for (const name of FORBIDDEN_IMPORTS) {
  const re = new RegExp(`import\\s+${name}\\s+from\\s+['"]`);
  assert(!re.test(clientCode), `DashboardV1Client KHÔNG import ${name} (D13 bỏ render)`);
}

// Chặn thêm chuỗi identifier trong render (component render syntax `<Xxx `):
for (const name of FORBIDDEN_IMPORTS) {
  const re = new RegExp(`<${name}\\b`);
  assert(!re.test(clientCode), `DashboardV1Client KHÔNG render <${name}/> (D13)`);
}

// ─── (a2) K-DASH-V2-HF-α: DashboardV1Client KHÔNG chứa <ExplainButton ──────
// Jason phán · Issue 3 · nút `?` duplicate với AppBar help chip · drop từ dashboard.
console.log('\n▪ (a2) DashboardV1Client KHÔNG có <ExplainButton (HF-α · Issue 3)');

const explainHits = [...clientCode.matchAll(/<ExplainButton\b/g)];
assert(
  explainHits.length === 0,
  `DashboardV1Client KHÔNG có <ExplainButton (đếm=${explainHits.length} · HF-α removed · AppBar chip covers /help/money)`,
);

// ─── (b) Thứ tự render W13 → W11 → Tasks → Team → W12 → W18 ────────────────
console.log('\n▪ (b) thứ tự render W13 → W11 → Tasks → Team → W12 → W18');

const ORDER = [
  { name: 'ExpenseChipsW13', pat: /<ExpenseChipsW13\b/ },
  { name: 'TopProjectsW11',  pat: /<TopProjectsW11\b/  },
  { name: 'TasksCard',       pat: /<TasksCard\b/       },
  { name: 'TeamActivityCard',pat: /<TeamActivityCard\b/},
  { name: 'CidRiskW12',      pat: /<CidRiskW12\b/      },
  { name: 'NewProjectsW18',  pat: /<NewProjectsW18\b/  },
];

let prevIdx = -1;
let prevName = '(start)';
for (const step of ORDER) {
  const m = clientCode.match(step.pat);
  const idx = m ? clientCode.indexOf(m[0]) : -1;
  assert(idx > -1, `render <${step.name} …> xuất hiện trong DashboardV1Client`);
  assert(
    idx > prevIdx,
    `render <${step.name}> sau <${prevName}> (idx ${idx} > ${prevIdx})`,
  );
  prevIdx = idx;
  prevName = step.name;
}

// ─── (c) Link scan trong widgets/ ─────────────────────────────────────────
console.log('\n▪ (c) widgets/ link scan (vòng rà 7 · PLAN §4.5i)');

// Walk widgets/ đọc mọi .tsx, strip comment, đếm href literal.
function walkTsx(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkTsx(full));
    else if (entry.endsWith('.tsx')) out.push(full);
  }
  return out;
}

const widgetFiles = walkTsx(WIDGETS_DIR);

function countHref(literal) {
  let n = 0;
  const hits = [];
  for (const f of widgetFiles) {
    const code = stripComments(readFileSync(f, 'utf8'));
    // Neo cú pháp: href="/xxx" (double-quote) hoặc href='/xxx' (single-quote)
    const re = new RegExp(`href\\s*=\\s*["']${literal.replace(/\//g, '\\/')}["']`, 'g');
    const m = code.match(re);
    if (m) { n += m.length; hits.push(`${f.replace(ROOT, '')}: ${m.length}`); }
  }
  return { n, hits };
}

const treasury = countHref('/treasury');
assert(
  treasury.n === 0,
  `widgets/ KHÔNG có href="/treasury" (đếm=${treasury.n}${treasury.hits.length ? ' hits=' + treasury.hits.join(', ') : ''}) · PLAN §4.5i vòng rà 7`,
);

const tasksRoot = countHref('/tasks');
assert(
  tasksRoot.n === 0,
  `widgets/ KHÔNG có href="/tasks" (đếm=${tasksRoot.n}) · /tasks rời nav vòng 2`,
);

// TasksCard trỏ /employees/tasks (bản chính thức có scoping RBAC)
const tasksCardCode = stripComments(readFileSync(TASKS_CARD_FILE, 'utf8'));
assert(
  /href\s*=\s*["']\/employees\/tasks["']/.test(tasksCardCode),
  'TasksCard.tsx trỏ href="/employees/tasks" (nested tab · scoping MEMBER/LEADER)',
);

// CONTROL DƯƠNG (luật 26): phép đo biết kêu — /alerts và /commission phải > 0
const alerts = countHref('/alerts');
assert(
  alerts.n > 0,
  `(control) widgets/ có href="/alerts" (đếm=${alerts.n} · phép đo biết kêu — AlertStripW15)`,
);
const commission = countHref('/commission');
assert(
  commission.n > 0,
  `(control) widgets/ có href="/commission" (đếm=${commission.n} · phép đo biết kêu — HeroBigW6)`,
);

// ─── (d) 3 label đã đổi ────────────────────────────────────────────────────
console.log('\n▪ (d) 3 label đã đổi (D13 · Jason chốt 12/08)');

const topProjCode = stripComments(readFileSync(TOP_PROJECTS_FILE, 'utf8'));
assert(
  /Top Offers/.test(topProjCode),
  'TopProjectsW11.tsx header "Top Offers" (đổi từ "Top dự án")',
);
assert(
  !/Top dự án/.test(topProjCode),
  'TopProjectsW11.tsx KHÔNG còn "Top dự án"',
);

const newProjCode = stripComments(readFileSync(NEW_PROJECTS_FILE, 'utf8'));
// K-DASH-V2-BOTTOM · D371 §bottom-new-offers §11 partial-super D13 (per D199):
// header text is "New Offers" (no separator) + separate caption "24h qua"
// (Vietnamese time span). Old "New Offers · last 24h" concatenation retired.
assert(
  />\s*New Offers\s*</.test(newProjCode),
  'NewProjectsW18.tsx header "New Offers" (D371 §bottom-new-offers §11)',
);
assert(
  /24h qua/.test(newProjCode),
  'NewProjectsW18.tsx has "24h qua" caption (D371 §bottom-new-offers §11)',
);
assert(
  !/Dự án mới 24h/.test(newProjCode),
  'NewProjectsW18.tsx KHÔNG còn "Dự án mới 24h"',
);

const tasksCode2 = stripComments(readFileSync(TASKS_CARD_FILE, 'utf8'));
// K-DASH-V2-BOTTOM · D371 §bottom-tasks §1 partial-super D13 (per D199):
// header text is "Tasks" (H2) + separate count pill <span>{tasks.length}</span>.
// Old "Tasks (N)" paren concatenation retired.
assert(
  /Tasks\s*</.test(tasksCode2),
  'TasksCard.tsx header "Tasks" (D371 §bottom-tasks §1 · pill separate)',
);
assert(
  !/Nhiệm vụ/.test(tasksCode2),
  'TasksCard.tsx KHÔNG còn "Nhiệm vụ"',
);

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
