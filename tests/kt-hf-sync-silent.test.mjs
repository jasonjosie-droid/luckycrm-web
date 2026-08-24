// §HF-SYNC-SILENT · GUARD KHỐI (V4 + V5 + FIX-1 + FIX-2 · D203·D177·D141·D245).
//
// Đọc SOURCE THẬT (readFileSync). `upsertEnvelope` chạm Prisma ⇒ KHÔNG
// import; neo cú pháp. Assertion 5 (RULE-0) không dùng `git diff` (guard
// tuyệt đối · luật 8c · không phụ thuộc git history) — kiểm route.ts VẪN
// CHỨA `...result` spread và chữ ký response, chứng minh cửa truyền dữ liệu
// không đổi; DoD #5 dán `git diff --stat` bổ sung trong ship report.
//
// 10 ASSERTION · 7 ĐỘT BIẾN + BẢN GỐC (SÀN không TRẦN · luật 8f):
//   (1) upsertEnvelope có biến đếm `skippedByCidCollision`
//   (2) tăng biến đếm KHÔNG nằm trong `if (!opts.opaque)` — neo vị trí
//   (3) return cuối hàm chứa `skippedByCidCollision`
//   (4) nhánh SyncLog opaque tổng · source `lpp-cid-collision-opaque` ·
//       status `skipped`
//   (5) RULE-0 route.ts giữ `...result` + chữ ký response
//   (6) SYNC_ALERT_SOURCES đúng 3 source, KHÔNG có `lpp-opaque-no-token`
//   (7) DataHealthBanner: `staleCount: number` bắt buộc + `alerts?` tuỳ
//       chọn · net-profit callsite không truyền `alerts`
//   (8) readSyncAlerts24h() có `startedAt: { gte: since }` + `take:`
//   (9) FIX-1 · DataHealthBanner ở nhà chung `src/components/data-health/`,
//       0 import chéo từ `(dash)/<route>/` sang `(dash)/<route-khác>/_components/`
//       (ARCH §5 · §7 câu nghiệm thu)
//   (10) FIX-2 · dashboard/page.tsx gate `evaluateWsRole(session, 'FOUNDER')`
//       trước khi đọc `readSyncAlerts24h()` — chuông xuyên nhóm không lộ
//       cho STAFF/LEADER
//
// Đột biến (áp lên bản đã sửa):
//   ⓐ bọc bump bằng `if (!opts.opaque)` ⇒ (2) ĐỎ
//   ⓑ bỏ `skippedByCidCollision` khỏi return ⇒ (3) ĐỎ
//   ⓒ xoá nhánh log opaque V2 ⇒ (4) ĐỎ
//   ⓓ bản gốc ⇒ TẤT CẢ XANH
//   ⓔ thêm `lpp-opaque-no-token` vào SYNC_ALERT_SOURCES ⇒ (6) ĐỎ
//   ⓕ bỏ `startedAt` khỏi query V5 ⇒ (8) ĐỎ
//   ⓖ đổi `alerts?` → `alerts` (bắt buộc) ⇒ (7) ĐỎ

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, m) { cond ? ok(m) : bad(m); }

console.log('\n▶ kt/HF-SYNC-SILENT · guard 8 assertion · D203·D177·D245');

const syncSrc      = read('src/lib/sync-upsert.ts');
const alertsSrc    = read('src/lib/sync-health/alerts.ts');
const bannerSrc    = read('src/components/data-health/DataHealthBanner.tsx');
const routeSrc     = read('src/app/api/lpp/sync/route.ts');
const netProfitSrc = read('src/app/(dash)/analytics-hub/net-profit/page.tsx');
const dashboardSrc = read('src/app/(dash)/dashboard/page.tsx');

// ── (1) upsertEnvelope has counter var ────────────────────────────────
{
  const fnStart = syncSrc.indexOf('export async function upsertEnvelope(');
  assert(fnStart > -1, '(1a) `upsertEnvelope` function present');
  const declRe = /\blet\s+skippedByCidCollision\s*=\s*0\s*;/;
  const declPos = syncSrc.search(declRe);
  assert(declPos > -1 && declPos > fnStart, '(1) declares `let skippedByCidCollision = 0;` inside upsertEnvelope');
}

// ── (2) Bump is OUTSIDE `if (!opts.opaque)` inside collision gate ─────
{
  const gateAnchor = 'if (existing && opts.workspaceId != null && existing.workspaceId !== opts.workspaceId)';
  const gateStart = syncSrc.indexOf(gateAnchor);
  assert(gateStart > -1, '(2a) collision gate condition present');
  const gateEnd = syncSrc.indexOf('continue;', gateStart);
  assert(gateEnd > gateStart, '(2b) collision gate ends with `continue;`');

  const gateSlice = syncSrc.slice(gateStart, gateEnd);
  const bumpMatch = /\bskippedByCidCollision\+\+\s*;/.exec(gateSlice);
  assert(bumpMatch != null, '(2c) `skippedByCidCollision++;` present inside collision gate');
  const bumpAbs = bumpMatch != null ? gateStart + bumpMatch.index : -1;

  const opaqueRe = /\bif\s*\(\s*!\s*opts\.opaque\s*\)\s*\{/;
  const opaqueMatch = opaqueRe.exec(gateSlice);
  assert(opaqueMatch != null, '(2d) `if (!opts.opaque) {` present inside collision gate');
  const opaqueAbs = opaqueMatch != null ? gateStart + opaqueMatch.index : -1;

  assert(
    bumpAbs > -1 && opaqueAbs > -1 && bumpAbs < opaqueAbs,
    '(2) bump POSITIONED BEFORE `if (!opts.opaque)` — not wrapped by opaque check',
  );
}

// ── (3) Return of upsertEnvelope contains counter ─────────────────────
{
  const fnStart = syncSrc.indexOf('export async function upsertEnvelope(');
  const returnPos = syncSrc.lastIndexOf('return {');
  assert(returnPos > fnStart, '(3a) last `return {` located after function start');
  const fnEnd = syncSrc.indexOf('\n}', returnPos);
  const returnBlock = syncSrc.slice(returnPos, fnEnd);
  assert(/\bskippedByCidCollision\b/.test(returnBlock), '(3) upsertEnvelope return block contains `skippedByCidCollision`');
}

// ── (4) V2 opaque total SyncLog branch present ────────────────────────
{
  const condRe = /\bif\s*\(\s*opts\.opaque\s*&&\s*skippedByCidCollision\s*>\s*0\s*\)\s*\{/;
  const condPos = syncSrc.search(condRe);
  assert(condPos > -1, '(4a) V2 condition `if (opts.opaque && skippedByCidCollision > 0) {` present');
  const blockEnd = syncSrc.indexOf('}).catch(() => {});', condPos);
  assert(blockEnd > condPos, '(4b) V2 block closes with `.catch(() => {});`');
  const v2 = syncSrc.slice(condPos, blockEnd);
  assert(/source:\s*'lpp-cid-collision-opaque'/.test(v2), '(4c) V2 SyncLog source is `lpp-cid-collision-opaque`');
  assert(/status:\s*'skipped'/.test(v2), '(4) V2 SyncLog has `status: \'skipped\'`');
}

// ── (5) RULE-0 — route.ts still spreads `...result` (0 delta proxy) ────
{
  assert(/\.\.\.result\b/.test(routeSrc), '(5a) route `.../lpp/sync/route.ts` still contains `...result` spread');
  assert(
    /workspaceId,\s*opaque,\s*\.\.\.result/.test(routeSrc),
    '(5) route response signature `workspaceId, opaque, ...result` preserved — counter self-surfaces via route with 0 delta',
  );
}

// ── (6) SYNC_ALERT_SOURCES · 3 sources · NO 'no-token' ─────────────────
{
  const arrRe = /export\s+const\s+SYNC_ALERT_SOURCES\s*=\s*\[([\s\S]*?)\]\s*as\s+const\s*;/;
  const m = arrRe.exec(alertsSrc);
  assert(m != null, '(6a) `export const SYNC_ALERT_SOURCES = [...] as const;` present');
  const body = m ? m[1] : '';
  assert(/'lpp-opaque-revoked-token'/.test(body), '(6b) contains `lpp-opaque-revoked-token`');
  assert(/'lpp-opaque-invalid-token'/.test(body), '(6c) contains `lpp-opaque-invalid-token`');
  assert(/'lpp-cid-collision-opaque'/.test(body), '(6d) contains `lpp-cid-collision-opaque`');
  assert(!/'lpp-opaque-no-token'/.test(body), '(6) does NOT contain `lpp-opaque-no-token` (D243 · GLOSSARY §5 · stealth SYSTEM healthy)');
}

// ── (7) DataHealthBanner — staleCount required, alerts? optional ───────
{
  const typeRe = /type\s+Props\s*=\s*\{([\s\S]*?)\}\s*;/;
  const m = typeRe.exec(bannerSrc);
  assert(m != null, '(7a) `type Props = { ... };` present in DataHealthBanner');
  const body = m ? m[1] : '';
  const staleRequired = /\bstaleCount\s*:\s*number\b/.test(body) && !/\bstaleCount\s*\?\s*:/.test(body);
  assert(staleRequired, '(7b) `staleCount: number` is REQUIRED (no `?`) — callsite cũ giữ contract');
  const alertsOptional = /\balerts\s*\?\s*:\s*SyncAlert\[\]/.test(body);
  assert(alertsOptional, '(7) `alerts?: SyncAlert[]` OPTIONAL — đột biến ⓖ xoá `?` sẽ khiến callsite net-profit ĐỎ');

  const callRe = /<DataHealthBanner[\s\S]{0,400}?\/>/;
  const callMatch = callRe.exec(netProfitSrc);
  assert(callMatch != null, '(7d) net-profit callsite `<DataHealthBanner ... />` present');
  const callText = callMatch ? callMatch[0] : '';
  assert(/staleCount=\{/.test(callText), '(7e) net-profit callsite passes `staleCount={...}`');
  assert(!/\balerts\s*=/.test(callText), '(7f) net-profit callsite does NOT pass `alerts` prop (0 delta)');
}

// ── (8) readSyncAlerts24h has time gate + take ─────────────────────────
{
  const fnStart = alertsSrc.indexOf('export async function readSyncAlerts24h(');
  assert(fnStart > -1, '(8a) `readSyncAlerts24h` present');
  const fnBody = alertsSrc.slice(fnStart);
  assert(/prisma\.syncLog\.findMany\(\s*\{/.test(fnBody), '(8b) uses `prisma.syncLog.findMany({...})`');
  assert(/startedAt\s*:\s*\{\s*gte\s*:\s*since\s*\}/.test(fnBody), '(8c) query has `startedAt: { gte: since }` time gate');
  assert(/\btake\s*:\s*\w+/.test(fnBody), '(8) query has explicit `take: <limit>` (D211 tinh thần — truy vấn có biên)');
}

// ── (9) FIX-1 · Banner ở NHÀ CHUNG · 0 import chéo _components/ ────────
{
  assert(existsSync(join(ROOT, 'src/components/data-health/DataHealthBanner.tsx')),
    '(9a) FIX-1 · banner đã dời sang `src/components/data-health/DataHealthBanner.tsx`');
  assert(!existsSync(join(ROOT, 'src/app/(dash)/analytics-hub/_components/DataHealthBanner.tsx')),
    '(9b) FIX-1 · file cũ ở `analytics-hub/_components/` đã bị dọn');

  // 2 caller đều dùng alias nhà chung, KHÔNG dùng relative path `_components/`
  const bannerAlias = "from '@/components/data-health/DataHealthBanner'";
  assert(dashboardSrc.includes(bannerAlias),
    "(9c) dashboard/page.tsx import banner qua alias `@/components/data-health/DataHealthBanner`");
  assert(netProfitSrc.includes(bannerAlias),
    "(9d) analytics-hub/net-profit/page.tsx import banner qua alias `@/components/data-health/DataHealthBanner`");

  // NEGATIVE (ARCH §5 · §7 câu nghiệm thu): dashboard KHÔNG import gì từ
  // `analytics-hub/_components/` (route hàng xóm). Neo cả relative lẫn alias.
  const crossRouteRe = /from\s+['"](?:\.\.\/)+analytics-hub\/_components\/|from\s+['"]@\/app\/\(dash\)\/analytics-hub\/_components\//;
  assert(!crossRouteRe.test(dashboardSrc),
    '(9) dashboard/page.tsx KHÔNG có import chéo `analytics-hub/_components/` (ARCH §5 · §7 — cạnh page→page trái luật)');
}

// ── (10) FIX-2 · dashboard gate FOUNDER+ TRƯỚC readSyncAlerts24h ────────
{
  const evalRe = /evaluateWsRole\s*\(\s*session\s*,\s*['"]FOUNDER['"]\s*\)/;
  const readRe = /readSyncAlerts24h\s*\(\s*\)/;
  const evalPos = dashboardSrc.search(evalRe);
  const readPos = dashboardSrc.search(readRe);
  assert(evalPos > -1, "(10a) dashboard/page.tsx có `evaluateWsRole(session, 'FOUNDER')` (FIX-2 gate FOUNDER+)");
  assert(readPos > -1, "(10b) dashboard/page.tsx có gọi `readSyncAlerts24h()`");
  // §K1 rbac-gate: `evaluateWsRole` là BUILDING BLOCK trả predicate, cửa
  // kiểm bằng `allowed`. Neo LIÊN KẾT ĐỐI SỐ (D172 · D182): kết quả
  // `evaluateWsRole` phải được DÙNG (dạng `allowed:` destructure hoặc
  // `allowed &&`) trước khi `readSyncAlerts24h` được gọi — nếu chỉ có lời
  // gọi mà không tiêu thụ, gate là giả (đột biến kiểu `void ladder;` D182).
  const usageRe = /\ballowed\b[^=]*=[\s\S]*?\bevaluateWsRole\s*\(|allowed[\s\S]{0,60}\?[\s\S]*?readSyncAlerts24h/;
  assert(usageRe.test(dashboardSrc),
    "(10c) kết quả `evaluateWsRole` phải được TIÊU THỤ qua `allowed` trước khi đọc alerts (D182 pair guard-call ↔ result-consumption)");
  assert(evalPos < readPos,
    '(10) `evaluateWsRole(FOUNDER)` NẰM TRƯỚC `readSyncAlerts24h()` — gate mới hiệu lực');
}

console.log(`\n▶ kt/HF-SYNC-SILENT · pass=${pass} fail=${fail}\n`);
