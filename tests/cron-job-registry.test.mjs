// money-backlog · M6 (2026-08-07) — cron registry + tickJobs mirror.
//
// Source-level assertions + pure-JS mirror của isDue/computeNextRunAt/tickJobs.
// Không mở kết nối DB.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ cron-job-registry (M6)');

const cwd = process.cwd();
const registrySrc   = readFileSync(resolve(cwd, 'src/lib/cron/job-registry.ts'), 'utf8');
const dispatcherSrc = readFileSync(resolve(cwd, 'src/lib/cron/dispatcher.ts'), 'utf8');
const tickRouteSrc  = readFileSync(resolve(cwd, 'src/app/api/cron/tick/route.ts'), 'utf8');
const scheduleRoute = readFileSync(resolve(cwd, 'src/app/api/schedule/route.ts'), 'utf8');
const settingsPage  = readFileSync(resolve(cwd, 'src/app/(dash)/settings/discovery-schedule/page.tsx'), 'utf8');
const scheduleForm  = readFileSync(resolve(cwd, 'src/app/(dash)/settings/discovery-schedule/ScheduleForm.tsx'), 'utf8');

// ─── [1] JOB_REGISTRY chứa 'alerts' + 'rollup' + toàn bộ CRAWLER_PLATFORMS ─
console.log('\n▪ [1] JOB_REGISTRY chứa alerts + rollup + crawler nhóm');
// Chấp nhận 2 dạng: `'alerts': { ... }` (object literal) hoặc `['alerts', { ... }]` (tuple entries).
if (/'alerts':\s*\{/.test(registrySrc) || /\[\s*'alerts'\s*,\s*\{/.test(registrySrc))
  ok(`registry chứa 'alerts'`);
else bad(`registry THIẾU 'alerts'`);
// kind='system' cho alerts
{
  const idx = registrySrc.indexOf(`'alerts',`);
  const chunk = registrySrc.slice(idx, idx + 400);
  if (/kind:\s*'system'/.test(chunk)) ok(`alerts kind='system'`);
  else bad(`alerts kind sai (kỳ vọng 'system')`);
}
// F5 (2026-08-11) · 'rollup' — kiến trúc M6 D13 phương án B: thêm job qua
// registry, KHÔNG thêm crontab. Ghim entry để chặn regression bỏ khỏi tick.
if (/'rollup':\s*\{/.test(registrySrc) || /\[\s*'rollup'\s*,\s*\{/.test(registrySrc))
  ok(`registry chứa 'rollup'`);
else bad(`registry THIẾU 'rollup'`);
{
  const idx = registrySrc.indexOf(`'rollup',`);
  const chunk = registrySrc.slice(idx, idx + 800);
  if (/kind:\s*'system'/.test(chunk)) ok(`rollup kind='system'`);
  else bad(`rollup kind sai (kỳ vọng 'system')`);
  if (/rollupRecent/.test(chunk)) ok(`rollup handler gọi rollupRecent`);
  else bad(`rollup handler THIẾU rollupRecent`);
  if (/runAsSystem\(/.test(chunk)) ok(`rollup handler bọc runAsSystem`);
  else bad(`rollup handler THIẾU runAsSystem (cross-workspace)`);
}
if (/CRAWLER_JOB_ENTRIES.*CRAWLER_PLATFORMS/s.test(registrySrc)) ok('nhóm crawler bê từ CRAWLER_PLATFORMS');
else bad('nhóm crawler KHÔNG bê từ CRAWLER_PLATFORMS');
if (/export function isKnownJobKey/.test(registrySrc)) ok('isKnownJobKey export');
else bad('isKnownJobKey THIẾU');
if (/export function listJobDefinitions/.test(registrySrc)) ok('listJobDefinitions export');
else bad('listJobDefinitions THIẾU');

// ─── [2] alerts handler bọc runAsSystem ───────────────────────
console.log('\n▪ [2] alerts handler bọc runAsSystem (cross-workspace)');
{
  const idx = registrySrc.indexOf(`'alerts',`);
  const chunk = registrySrc.slice(idx, idx + 1500);
  if (/runAsSystem\(/.test(chunk)) ok('runAsSystem bọc evaluateAllAccountsForStaleness');
  else bad('THIẾU runAsSystem — bug quyền cross-workspace');
  if (/evaluateAllAccountsForStaleness/.test(chunk)) ok('gọi evaluateAllAccountsForStaleness');
  else bad('THIẾU evaluateAllAccountsForStaleness');
  if (/expireEventAlerts/.test(chunk)) ok('gọi expireEventAlerts');
  else bad('THIẾU expireEventAlerts');
}

// ─── [3] dispatcher · tickJobs export + tái sử dụng isDue/computeNextRunAt ─
console.log('\n▪ [3] dispatcher · tickJobs export + tái sử dụng isDue/computeNextRunAt');
if (/export async function tickJobs/.test(dispatcherSrc)) ok('tickJobs export');
else bad('tickJobs THIẾU');
if (/export async function tickDiscoveryCron/.test(dispatcherSrc)) ok('tickDiscoveryCron GIỮ NGUYÊN (backward-compat)');
else bad('tickDiscoveryCron BỊ XOÁ — vi phạm M6.2');
if (/isDue\(/.test(dispatcherSrc)) ok('tickJobs tái dùng isDue');
else bad('tickJobs KHÔNG dùng isDue');
if (/computeNextRunAt\(/.test(dispatcherSrc)) ok('tickJobs tái dùng computeNextRunAt');
else bad('tickJobs KHÔNG dùng computeNextRunAt');

// ─── [4] dispatcher · chốt chống chạy chồng (updateMany + WHERE nextRunAt<=now) ─
console.log('\n▪ [4] dispatcher · chốt chống chạy chồng system job');
if (/updateMany\(\s*\{[^}]*where[^}]*nextRunAt:\s*\{\s*lte:\s*now/s.test(dispatcherSrc))
  ok('system job dùng updateMany với `nextRunAt <= now` (nguyên tử)');
else bad('THIẾU updateMany atomic — race window mở');
if (/raced-out/.test(dispatcherSrc)) ok('có nhãn skip `raced-out` khi count===0');
else bad('THIẾU nhãn `raced-out`');
if (/unknown-job-key/.test(dispatcherSrc)) ok('có nhãn skip `unknown-job-key` cho schedule lạ');
else bad('THIẾU nhãn `unknown-job-key`');

// ─── [5] /api/cron/tick route ─────────────────────────────────
console.log('\n▪ [5] /api/cron/tick route');
if (/checkCronToken/.test(tickRouteSrc)) ok('tick dùng checkCronToken (bê pattern heartbeat/alerts)');
else bad('tick THIẾU checkCronToken');
if (/tickJobs/.test(tickRouteSrc)) ok('tick gọi tickJobs');
else bad('tick THIẾU tickJobs');
if (/runtime\s*=\s*'nodejs'/.test(tickRouteSrc)) ok(`runtime='nodejs'`);
else bad(`runtime KHÔNG phải 'nodejs'`);
if (/maxDuration\s*=\s*120/.test(tickRouteSrc)) ok('maxDuration=120');
else bad('maxDuration khác 120');

// ─── [6] /api/schedule · mở jobKey qua isKnownJobKey ───────────
console.log('\n▪ [6] /api/schedule POST · isKnownJobKey');
if (/isKnownJobKey\(platform\)/.test(scheduleRoute)) ok('POST validate qua isKnownJobKey');
else bad('POST vẫn dùng CRAWLER_PLATFORMS.includes — chưa mở jobKey');
if (/allowed:\s*listJobKeys\(\)/.test(scheduleRoute)) ok(`response 'allowed' dùng listJobKeys`);
else bad(`response 'allowed' KHÔNG dùng listJobKeys`);
// Không còn import CRAWLER_PLATFORMS
if (!/import\s*\{[^}]*CRAWLER_PLATFORMS[^}]*\}\s*from/.test(scheduleRoute))
  ok(`import CRAWLER_PLATFORMS đã xoá (unused)`);
else bad(`CRAWLER_PLATFORMS vẫn import ở /api/schedule`);

// ─── [7] UI · page.tsx truyền jobs prop từ registry ────────────
console.log('\n▪ [7] UI · page.tsx truyền jobs prop từ registry');
if (/listJobDefinitions\(\)/.test(settingsPage)) ok('page.tsx gọi listJobDefinitions()');
else bad('page.tsx KHÔNG gọi listJobDefinitions');
if (/<ScheduleForm jobs=\{jobs\}/.test(settingsPage) || /<ScheduleForm\s+jobs=/.test(settingsPage))
  ok('page.tsx truyền jobs prop');
else bad('page.tsx KHÔNG truyền jobs prop');
if (!/const PLATFORMS =/.test(scheduleForm)) ok('ScheduleForm KHÔNG còn hardcode PLATFORMS');
else bad('ScheduleForm VẪN hardcode PLATFORMS — vi phạm M6.5');
if (/\/api\/cron\/tick/.test(scheduleForm)) ok('crontab hint sử dụng /api/cron/tick');
else bad('crontab hint vẫn trỏ /api/cron/discovery');

// ─────────────────────────────────────────────────────────────────
// Pure-JS mirror của isDue + computeNextRunAt + tickJobs (subset system).
// Bám sát source dispatcher.ts để logic test = logic prod.
// ─────────────────────────────────────────────────────────────────
function computeNextRunAtMirror(cadence, hourUtc, dayOfWeek, from) {
  const next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), hourUtc, 0, 0));
  if (cadence === 'daily') {
    if (next.getTime() <= from.getTime()) next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  const target = dayOfWeek ?? 0;
  const currentDow = next.getUTCDay();
  let deltaDays = (target - currentDow + 7) % 7;
  if (deltaDays === 0 && next.getTime() <= from.getTime()) deltaDays = 7;
  next.setUTCDate(next.getUTCDate() + deltaDays);
  return next;
}
function isDueMirror(nextRunAt, cadence, hourUtc, dayOfWeek, now) {
  if (!nextRunAt) {
    if (hourUtc == null) return false;
    if (now.getUTCHours() !== hourUtc) return false;
    if (cadence === 'weekly' && dayOfWeek != null && now.getUTCDay() !== dayOfWeek) return false;
    return now.getUTCMinutes() < 6;
  }
  return nextRunAt.getTime() <= now.getTime();
}

// ─── [8] isDue: chưa từng chạy · đúng giờ window ─────────────
console.log('\n▪ [8] isDue · chưa từng chạy (nextRunAt=null)');
// UTC 2026-08-07 03:04 — hourUtc=3, minute=4 < 6 → due
const dueWindow = new Date(Date.UTC(2026, 7, 7, 3, 4, 0));
eq(isDueMirror(null, 'daily', 3, null, dueWindow), true, 'daily 03:04 UTC + hourUtc=3 → due');
eq(isDueMirror(null, 'daily', 3, null, new Date(Date.UTC(2026, 7, 7, 3, 7, 0))), false, 'daily 03:07 UTC (out of 6-min window) → không due');
eq(isDueMirror(null, 'daily', 4, null, dueWindow), false, 'daily 03:04 UTC + hourUtc=4 (sai giờ) → không due');
// weekly: dayOfWeek phải khớp
const monday = new Date(Date.UTC(2026, 7, 3, 5, 2, 0)); // 3/8/2026 là Thứ Hai (1)
eq(isDueMirror(null, 'weekly', 5, 1, monday), true, 'weekly Mon 05:02 UTC + dayOfWeek=1 → due');
eq(isDueMirror(null, 'weekly', 5, 3, monday), false, 'weekly Mon + dayOfWeek=3 (Wed) → không due');

// ─── [9] computeNextRunAt daily/weekly biên ─────────────────
console.log('\n▪ [9] computeNextRunAt biên');
{
  // daily: từ 03:05 UTC 2026-08-07 với hourUtc=3 → hôm sau 03:00
  const from = new Date(Date.UTC(2026, 7, 7, 3, 5, 0));
  const next = computeNextRunAtMirror('daily', 3, null, from);
  eq(next.toISOString(), '2026-08-08T03:00:00.000Z', 'daily hourUtc=3 từ 03:05 → hôm sau 03:00');
}
{
  // daily: từ 02:00 UTC với hourUtc=3 → CÙNG ngày 03:00
  const from = new Date(Date.UTC(2026, 7, 7, 2, 0, 0));
  const next = computeNextRunAtMirror('daily', 3, null, from);
  eq(next.toISOString(), '2026-08-07T03:00:00.000Z', 'daily hourUtc=3 từ 02:00 cùng ngày → cùng ngày 03:00');
}
{
  // weekly Mon 3 giờ UTC từ Sun 2026-08-02 5 giờ UTC → Mon 3/8 03:00
  const from = new Date(Date.UTC(2026, 7, 2, 5, 0, 0));
  const next = computeNextRunAtMirror('weekly', 3, 1, from);
  eq(next.toISOString(), '2026-08-03T03:00:00.000Z', 'weekly Mon03 từ Sun05 → Mon 03:00');
}

// ─── [10] jobKey lạ → isKnownJobKey false ──────────────────
console.log('\n▪ [10] isKnownJobKey mirror');
const KNOWN = new Set(['alerts', 'rewardful', 'goaffpro', 'uppromote', 'google-ads-transparency']);
function isKnownJobKeyMirror(k) { return KNOWN.has(k); }
eq(isKnownJobKeyMirror('alerts'), true, 'alerts → true');
eq(isKnownJobKeyMirror('rewardful'), true, 'rewardful → true');
eq(isKnownJobKeyMirror('xxx-not-a-job'), false, 'jobKey lạ → false');
eq(isKnownJobKeyMirror(''), false, 'chuỗi rỗng → false');

// ─── [11] tickJobs mirror: schedule tắt / chưa hạn / đến hạn ─
console.log('\n▪ [11] tickJobs mirror · states');
function tickJobsMirror(schedules, now) {
  const triggered = [];
  const skipped = [];
  const state = { store: new Map() }; // id → { nextRunAt, lastRunAt }
  for (const s of schedules) state.store.set(s.id, { nextRunAt: s.nextRunAt, lastRunAt: null });
  for (const s of schedules) {
    if (!s.enabled) { skipped.push({ jobKey: s.jobKey, reason: 'not-enabled' }); continue; }
    if (!isKnownJobKeyMirror(s.jobKey)) { skipped.push({ jobKey: s.jobKey, reason: 'unknown-job-key' }); continue; }
    const cur = state.store.get(s.id);
    if (!isDueMirror(cur.nextRunAt, s.cadence, s.hourUtc, s.dayOfWeek, now)) {
      skipped.push({ jobKey: s.jobKey, reason: 'not-due' });
      continue;
    }
    // Nguyên tử: điều kiện `cur.nextRunAt === null || cur.nextRunAt <= now`
    const canClaim = cur.nextRunAt == null || cur.nextRunAt.getTime() <= now.getTime();
    if (!canClaim) { skipped.push({ jobKey: s.jobKey, reason: 'raced-out' }); continue; }
    const nextRunAt = computeNextRunAtMirror(s.cadence, s.hourUtc, s.dayOfWeek, now);
    state.store.set(s.id, { nextRunAt, lastRunAt: now });
    triggered.push(s.jobKey);
  }
  return { triggered, skipped, state };
}
// Case: schedule tắt → bỏ qua
{
  const now = new Date(Date.UTC(2026, 7, 7, 3, 4, 0));
  const r = tickJobsMirror([
    { id: 'S1', jobKey: 'alerts', enabled: false, cadence: 'daily', hourUtc: 3, dayOfWeek: null, nextRunAt: null },
  ], now);
  eq(r.triggered, [], 'tắt → không triggered');
  eq(r.skipped, [{ jobKey: 'alerts', reason: 'not-enabled' }], 'tắt → skipped not-enabled');
}
// Case: đến hạn → chạy
{
  const now = new Date(Date.UTC(2026, 7, 7, 3, 4, 0));
  const r = tickJobsMirror([
    { id: 'S2', jobKey: 'alerts', enabled: true, cadence: 'daily', hourUtc: 3, dayOfWeek: null, nextRunAt: null },
  ], now);
  eq(r.triggered, ['alerts'], 'đến hạn → triggered');
  eq(r.state.store.get('S2').nextRunAt.toISOString(), '2026-08-08T03:00:00.000Z', 'nextRunAt đẩy sang hôm sau');
}
// Case: chưa hạn → bỏ qua
{
  const now = new Date(Date.UTC(2026, 7, 7, 3, 4, 0));
  const future = new Date(Date.UTC(2026, 7, 7, 10, 0, 0));
  const r = tickJobsMirror([
    { id: 'S3', jobKey: 'alerts', enabled: true, cadence: 'daily', hourUtc: 10, dayOfWeek: null, nextRunAt: future },
  ], now);
  eq(r.triggered, [], 'chưa hạn → không triggered');
  eq(r.skipped[0].reason, 'not-due', 'chưa hạn → skipped not-due');
}
// Case: jobKey lạ trong DB → skip unknown-job-key
{
  const now = new Date(Date.UTC(2026, 7, 7, 3, 4, 0));
  const r = tickJobsMirror([
    { id: 'S4', jobKey: 'ghost-job', enabled: true, cadence: 'daily', hourUtc: 3, dayOfWeek: null, nextRunAt: null },
  ], now);
  eq(r.triggered, [], 'ghost job → không triggered');
  eq(r.skipped[0].reason, 'unknown-job-key', 'ghost job → skipped unknown-job-key');
}

// ─── [12] Gọi tick 2 lần liên tiếp → lần 2 KHÔNG chạy (raced-out) ─
console.log('\n▪ [12] tick 2 lần liên tiếp · lần 2 raced-out');
{
  const now = new Date(Date.UTC(2026, 7, 7, 3, 4, 0));
  const schedules = [
    { id: 'S5', jobKey: 'alerts', enabled: true, cadence: 'daily', hourUtc: 3, dayOfWeek: null, nextRunAt: null },
  ];
  const r1 = tickJobsMirror(schedules, now);
  eq(r1.triggered, ['alerts'], 'lần 1: chạy');
  // Cập nhật schedules mảng theo state mới (mô phỏng DB persisted)
  schedules[0].nextRunAt = r1.state.store.get('S5').nextRunAt;
  const now2 = new Date(now.getTime() + 30_000); // 30s sau
  const r2 = tickJobsMirror(schedules, now2);
  eq(r2.triggered, [], 'lần 2 (30s sau): KHÔNG chạy');
  eq(r2.skipped[0].reason, 'not-due', 'lần 2 skipped not-due (nextRunAt đã đẩy về tương lai)');
}

// ─── [13] Hồi quy nhóm crawler: hành vi cũ tickDiscoveryCron KHÔNG đổi ─
console.log('\n▪ [13] Hồi quy · tickDiscoveryCron còn nguyên trong dispatcher.ts');
if (/export async function tickDiscoveryCron[\s\S]*?crawlJob\.create/.test(dispatcherSrc))
  ok('tickDiscoveryCron còn create crawlJob (hành vi cũ)');
else bad('tickDiscoveryCron bị đổi hành vi');
if (/existing[\s\S]{0,200}crawlJob\.findFirst[\s\S]{0,200}already-running/s.test(dispatcherSrc) ||
    /crawlJob\.findFirst[\s\S]{0,200}already-running/s.test(dispatcherSrc))
  ok('nhánh crawler trong tickJobs GIỮ chốt CrawlJob findFirst → already-running');
else bad('nhánh crawler mất chốt already-running');

// ─────────────────────────────────────────────────────────────────
// M6-b (2026-08-07) — schedule-health + hướng dẫn crontab đúng.
// ─────────────────────────────────────────────────────────────────

const healthSrc = readFileSync(resolve(cwd, 'src/lib/cron/schedule-health.ts'), 'utf8');

// ─── [14] schedule-health.ts · biên ngưỡng ──────────────────
console.log('\n▪ [14] schedule-health.ts · hằng ngưỡng');
if (/DAILY_STALE_MS\s*=\s*48\s*\*\s*60\s*\*\s*60\s*\*\s*1000/.test(healthSrc))
  ok('DAILY_STALE_MS = 48h');
else bad('DAILY_STALE_MS != 48h');
if (/WEEKLY_STALE_MS\s*=\s*14\s*\*\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/.test(healthSrc))
  ok('WEEKLY_STALE_MS = 14d');
else bad('WEEKLY_STALE_MS != 14d');

// ─── [15] scheduleHealth mirror · trạng thái ───────────────
console.log('\n▪ [15] scheduleHealth mirror · states');
const DAILY_MS = 48 * 60 * 60 * 1000;
const WEEKLY_MS = 14 * 24 * 60 * 60 * 1000;
function scheduleHealthMirror(row, now = new Date()) {
  if (!row.enabled) return null;
  if (row.cadence === 'manual') return null;
  if (row.lastRunAt == null) return { level: 'error', label: 'Chưa từng chạy — kiểm cron' };
  const lastTs = row.lastRunAt instanceof Date ? row.lastRunAt.getTime() : new Date(row.lastRunAt).getTime();
  if (!Number.isFinite(lastTs)) return { level: 'error', label: 'Chưa từng chạy — kiểm cron' };
  const age = now.getTime() - lastTs;
  if (row.cadence === 'daily' && age > DAILY_MS) return { level: 'warn', label: 'Lịch có vẻ không chạy' };
  if (row.cadence === 'weekly' && age > WEEKLY_MS) return { level: 'warn', label: 'Lịch có vẻ không chạy' };
  return null;
}

const NOW = new Date(Date.UTC(2026, 7, 7, 12, 0, 0));

// enabled + lastRunAt null → 'never-ran' (error)
{
  const r = scheduleHealthMirror({ enabled: true, cadence: 'daily', lastRunAt: null }, NOW);
  eq(r, { level: 'error', label: 'Chưa từng chạy — kiểm cron' }, 'enabled + lastRunAt null → error');
}

// enabled + lastRunAt 49h + daily → 'stale' (warn)
{
  const last = new Date(NOW.getTime() - 49 * 60 * 60 * 1000);
  const r = scheduleHealthMirror({ enabled: true, cadence: 'daily', lastRunAt: last }, NOW);
  eq(r, { level: 'warn', label: 'Lịch có vẻ không chạy' }, 'daily + 49h → warn');
}

// enabled + lastRunAt 47h + daily → null (dưới ngưỡng)
{
  const last = new Date(NOW.getTime() - 47 * 60 * 60 * 1000);
  const r = scheduleHealthMirror({ enabled: true, cadence: 'daily', lastRunAt: last }, NOW);
  eq(r, null, 'daily + 47h → null');
}

// enabled + lastRunAt biên chính xác 48h + daily → null (dùng `>`, không `>=`)
{
  const last = new Date(NOW.getTime() - DAILY_MS);
  const r = scheduleHealthMirror({ enabled: true, cadence: 'daily', lastRunAt: last }, NOW);
  eq(r, null, 'daily + biên 48h chính xác → null (dùng `>` không `>=`)');
}

// enabled + weekly + 15 ngày → 'stale' (warn)
{
  const last = new Date(NOW.getTime() - 15 * 24 * 60 * 60 * 1000);
  const r = scheduleHealthMirror({ enabled: true, cadence: 'weekly', lastRunAt: last }, NOW);
  eq(r, { level: 'warn', label: 'Lịch có vẻ không chạy' }, 'weekly + 15d → warn');
}

// enabled + weekly + 13 ngày → null
{
  const last = new Date(NOW.getTime() - 13 * 24 * 60 * 60 * 1000);
  const r = scheduleHealthMirror({ enabled: true, cadence: 'weekly', lastRunAt: last }, NOW);
  eq(r, null, 'weekly + 13d → null');
}

// disabled → luôn null dù lastRunAt null
{
  const r = scheduleHealthMirror({ enabled: false, cadence: 'daily', lastRunAt: null }, NOW);
  eq(r, null, 'disabled + lastRunAt null → null');
}

// cadence 'manual' → luôn null dù enabled + lastRunAt null
{
  const r = scheduleHealthMirror({ enabled: true, cadence: 'manual', lastRunAt: null }, NOW);
  eq(r, null, `enabled + cadence='manual' → null (không có kỳ vọng chạy tự động)`);
}

// Chuỗi ISO cũng chấp nhận (JSON payload từ API)
{
  const isoOld = new Date(NOW.getTime() - 50 * 60 * 60 * 1000).toISOString();
  const r = scheduleHealthMirror({ enabled: true, cadence: 'daily', lastRunAt: isoOld }, NOW);
  eq(r, { level: 'warn', label: 'Lịch có vẻ không chạy' }, 'daily + lastRunAt là chuỗi ISO cũ → warn');
}

// ─── [16] ScheduleForm.tsx · M8 đã BỎ HOÀN TOÀN khối crontab ────
// M6-b từng viết hướng dẫn crontab an toàn (docker exec, log file, cảnh báo
// env). M8 (2026-08-07) chuyển scheduler INTO PROCESS (src/instrumentation.ts)
// → toàn bộ khối UI dạy crontab bị bỏ. Test giữ lại để chặn regression:
// nếu ai đó khôi phục dạy crontab trong ScheduleForm, các assert cấm bên dưới
// sẽ đỏ ngay.
console.log('\n▪ [16] ScheduleForm.tsx · KHÔNG còn dạy crontab (M8 chuyển in-process)');
const scheduleFormNew = readFileSync(resolve(cwd, 'src/app/(dash)/settings/discovery-schedule/ScheduleForm.tsx'), 'utf8');

// Cấm dạng cũ trong ScheduleForm — mọi thứ crontab đều đã dời sang instrumentation.
if (!/Bearer \$CRON_TOKEN/.test(scheduleFormNew))
  ok('KHÔNG có `Bearer $CRON_TOKEN` (crontab đã bỏ)');
else bad('VẪN CÓ `Bearer $CRON_TOKEN`');
if (!/>\/dev\/null 2>&1/.test(scheduleFormNew))
  ok('KHÔNG có `>/dev/null 2>&1`');
else bad('VẪN CÓ `>/dev/null 2>&1`');
if (!/docker exec luckycrm_web printenv CRON_TOKEN/.test(scheduleFormNew))
  ok('KHÔNG có `docker exec … printenv CRON_TOKEN` (khối crontab dời hết)');
else bad('VẪN dạy docker exec printenv trong UI');
if (!/http:\/\/localhost:3000\/api\/cron\/tick/.test(scheduleFormNew))
  ok('KHÔNG có `http://localhost:3000/api/cron/tick` (crontab bỏ)');
else bad('VẪN chỉ localhost:3000 curl trong UI');
if (!/\/var\/log\/luckycrm-cron-tick\.log/.test(scheduleFormNew))
  ok('KHÔNG có `/var/log/luckycrm-cron-tick.log` (khối crontab bỏ)');
else bad('VẪN dẫn file log crontab');
if (!/crontab KHÔNG kế thừa biến môi trường/.test(scheduleFormNew))
  ok('KHÔNG có câu cảnh báo crontab-env-inheritance (crontab bỏ)');
else bad('VẪN có câu cảnh báo crontab-env');
if (!/crontab/i.test(scheduleFormNew))
  ok('KHÔNG còn xuất hiện chuỗi "crontab" (case-insensitive) trong ScheduleForm');
else bad('VẪN xuất hiện "crontab" — M8 chưa gỡ sạch');

// M8 nhắc SCHEDULER_DISABLED làm cách tắt (thay thế đường crontab cũ).
if (/SCHEDULER_DISABLED/.test(scheduleFormNew))
  ok('có nhắc SCHEDULER_DISABLED (M8 · cách tắt scheduler in-process)');
else bad('THIẾU nhắc SCHEDULER_DISABLED — người dùng không biết cách tắt');

// ─── [17] ScheduleForm import scheduleHealth ─────────────
console.log('\n▪ [17] ScheduleForm import scheduleHealth');
if (/import\s*\{\s*scheduleHealth\s*\}\s*from\s*['"]@\/lib\/cron\/schedule-health['"]/.test(scheduleFormNew))
  ok('import scheduleHealth từ @/lib/cron/schedule-health');
else bad('KHÔNG import scheduleHealth');
if (/scheduleHealth\(\{[^}]*enabled/.test(scheduleFormNew))
  ok('gọi scheduleHealth({enabled, cadence, lastRunAt})');
else bad('KHÔNG gọi scheduleHealth');

console.log(`\n→ cron-job-registry.test: ${pass} pass, ${fail} fail`);
