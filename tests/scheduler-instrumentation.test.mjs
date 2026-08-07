// money-backlog · M8 (2026-08-07) — Scheduler in-process qua instrumentation.
//
// Source-level assertions + mirror hàm THUẦN cho quyết định register-or-not,
// KHÔNG setInterval thật, KHÔNG import module runtime (tránh kéo prisma).
//
// 9 nhóm case bám sát checklist M8.5.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ scheduler-instrumentation (M8)');

const cwd = process.cwd();
const instrumentationSrc  = readFileSync(resolve(cwd, 'src/instrumentation.ts'), 'utf8');
const instrumentationNode = readFileSync(resolve(cwd, 'src/instrumentation-node.ts'), 'utf8');
const scheduleFormSrc     = readFileSync(resolve(cwd, 'src/app/(dash)/settings/discovery-schedule/ScheduleForm.tsx'), 'utf8');
const tickRouteSrc        = readFileSync(resolve(cwd, 'src/app/api/cron/tick/route.ts'), 'utf8');
const nextConfigSrc       = readFileSync(resolve(cwd, 'next.config.mjs'), 'utf8');

// ─────────────────────────────────────────────────────────────────
// Mirror quyết định gọi setInterval hay không — mô phỏng đúng nhánh
// trong register(). KHÔNG re-implement hành vi trong test, chỉ chép
// đúng chuỗi if để giữ 1-1 với source.
// ─────────────────────────────────────────────────────────────────
function shouldRegister(env) {
  // Mirror EXACT nhánh trong instrumentation.ts (positive-branch pattern —
  // xem comment trong file gốc: tại sao KHÔNG dùng early-return).
  if (env.NEXT_RUNTIME === 'nodejs') {
    if (env.SCHEDULER_DISABLED === '1') return { register: false, reason: 'SCHEDULER_DISABLED=1' };
    const isProd = env.NODE_ENV === 'production';
    const force = env.SCHEDULER_FORCE === '1';
    if (!isProd && !force) return { register: false, reason: 'not prod and no force' };
    return { register: true, reason: 'ok' };
  }
  return { register: false, reason: 'non-node runtime' };
}

// ═════════════════════════════════════════════════════════════════
// [1] Runtime gating — 'edge' không đăng ký
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [1] NEXT_RUNTIME=edge → không đăng ký');
{
  const r = shouldRegister({ NEXT_RUNTIME: 'edge', NODE_ENV: 'production' });
  eq(r.register, false, 'edge runtime → register=false');
}
{
  const r = shouldRegister({ NEXT_RUNTIME: undefined, NODE_ENV: 'production' });
  eq(r.register, false, 'runtime undefined (build phase) → register=false');
}

// ═════════════════════════════════════════════════════════════════
// [2] Production + nodejs → đăng ký
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [2] NEXT_RUNTIME=nodejs + NODE_ENV=production → có đăng ký');
{
  const r = shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production' });
  eq(r.register, true, 'prod + nodejs → register=true');
}

// ═════════════════════════════════════════════════════════════════
// [3] Development mà không SCHEDULER_FORCE → KHÔNG đăng ký
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [3] NODE_ENV=development không có SCHEDULER_FORCE → không đăng ký');
{
  const r = shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'development' });
  eq(r.register, false, 'dev + no force → register=false');
}
{
  const r = shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'test' });
  eq(r.register, false, 'test env + no force → register=false');
}
{
  const r = shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'development', SCHEDULER_FORCE: '1' });
  eq(r.register, true, 'dev + SCHEDULER_FORCE=1 → register=true');
}

// ═════════════════════════════════════════════════════════════════
// [4] SCHEDULER_DISABLED=1 thắng mọi điều kiện khác
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [4] SCHEDULER_DISABLED=1 → không đăng ký (bất chấp force + prod)');
{
  const r = shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production', SCHEDULER_DISABLED: '1' });
  eq(r.register, false, 'prod + SCHEDULER_DISABLED=1 → register=false');
}
{
  const r = shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'development', SCHEDULER_FORCE: '1', SCHEDULER_DISABLED: '1' });
  eq(r.register, false, 'dev + force=1 + disabled=1 → register=false (disabled thắng)');
}

// ═════════════════════════════════════════════════════════════════
// [5] Singleton — mirror cờ `registered` module-level.
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [5] gọi register() 2 lần → chỉ 1 interval (singleton)');
{
  // Mirror EXACT: 1 cờ module-level, set true sau khi vượt tất cả guard.
  let registered = false;
  let armedCount = 0;
  function fakeRegister() {
    if (!shouldRegister({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production' }).register) return;
    if (registered) return;
    registered = true;
    armedCount++;
  }
  fakeRegister();
  fakeRegister();
  fakeRegister();
  eq(armedCount, 1, 'gọi 3 lần chỉ armed 1 interval');
}

// ═════════════════════════════════════════════════════════════════
// [6] Cờ `running` — lượt trước chưa xong thì lượt sau bỏ qua.
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [6] running=true → lượt sau skip; running=false → chạy');
{
  let running = false;
  const trace = [];
  async function tick(handlerMs) {
    if (running) { trace.push('skip'); return; }
    running = true;
    try {
      trace.push('start');
      await new Promise((r) => setTimeout(r, handlerMs));
      trace.push('end');
    } finally {
      running = false;
    }
  }
  // Kịch bản: tick1 chạy 50ms, tick2 fire ngay khi tick1 chưa xong.
  const p1 = tick(50);
  const p2 = tick(50);
  await Promise.all([p1, p2]);
  eq(trace, ['start', 'skip', 'end'], 'tick chồng lượt: [start, skip, end]');

  // Sau khi lượt 1 xong, lượt 3 chạy bình thường.
  await tick(10);
  eq(trace, ['start', 'skip', 'end', 'start', 'end'], 'lượt 3 chạy bình thường sau khi running nhả');
}

// ═════════════════════════════════════════════════════════════════
// [7] Handler ném lỗi → cờ `running` VẪN được nhả (finally không kẹt)
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [7] handler throw → running được nhả (finally)');
{
  let running = false;
  async function tick(shouldThrow) {
    if (running) return 'skip';
    running = true;
    try {
      if (shouldThrow) throw new Error('boom');
      return 'ok';
    } catch {
      return 'caught';
    } finally {
      running = false;
    }
  }
  const r1 = await tick(true);
  eq(r1, 'caught', 'handler throw → catch trong tick, không propagate');
  eq(running, false, 'sau throw + finally → running=false');
  const r2 = await tick(false);
  eq(r2, 'ok', 'lượt kế chạy được (running không kẹt)');
}

// ═════════════════════════════════════════════════════════════════
// [8] Source-level · instrumentation.ts (orchestrator) — guards + dynamic split
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [8a] source-level instrumentation.ts (orchestrator)');
if (/export\s+async\s+function\s+register\s*\(/.test(instrumentationSrc))
  ok('exports async function register()');
else bad('THIẾU export async function register()');

// M8 (2026-08-07) — positive-branch pattern: dynamic import phải NẰM TRONG
// nhánh `NEXT_RUNTIME === 'nodejs'` để webpack DefinePlugin dead-code
// eliminate cả nhánh trong edge bundle. Early-return pattern KHÔNG tree-shake
// được → edge bundle vẫn kéo Prisma → Module not found child_process.
if (/if\s*\(\s*process\.env\.NEXT_RUNTIME\s*===\s*['"]nodejs['"]\s*\)/.test(instrumentationSrc))
  ok('guard NEXT_RUNTIME === "nodejs" (positive-branch pattern, dead-code-eliminable)');
else bad('THIẾU positive-branch guard NEXT_RUNTIME === "nodejs"');

if (/SCHEDULER_DISABLED\s*===\s*['"]1['"]/.test(instrumentationSrc))
  ok('có opt-out SCHEDULER_DISABLED === "1"');
else bad('THIẾU opt-out SCHEDULER_DISABLED');

if (/NODE_ENV\s*===\s*['"]production['"]/.test(instrumentationSrc))
  ok('có branch NODE_ENV === "production"');
else bad('THIẾU branch NODE_ENV production');

if (/SCHEDULER_FORCE\s*===\s*['"]1['"]/.test(instrumentationSrc))
  ok('có opt-in SCHEDULER_FORCE === "1"');
else bad('THIẾU opt-in SCHEDULER_FORCE');

// Orchestrator dynamic-import file -node để bundler skip khỏi edge bundle.
if (/await\s+import\s*\(\s*['"]\.\/instrumentation-node['"]\s*\)/.test(instrumentationSrc))
  ok('dynamic import ./instrumentation-node (Next: chỉ bundle nhánh nodejs)');
else bad('THIẾU dynamic import ./instrumentation-node');

// Orchestrator KHÔNG import prisma/dispatcher trực tiếp.
{
  const staticImports = instrumentationSrc.match(/^import[^;]+from[^;]+;/gm) || [];
  const hasStaticDispatcher = staticImports.some((s) => /(prisma|dispatcher|@\/lib\/db)/.test(s));
  if (!hasStaticDispatcher) ok('orchestrator KHÔNG import tĩnh prisma/dispatcher');
  else bad('orchestrator CÓ import tĩnh prisma/dispatcher — sẽ vỡ edge bundle');
}

// ─────────────────────────────────────────────────────────────
// [8b] Source-level · instrumentation-node.ts (scheduler thật)
// ─────────────────────────────────────────────────────────────
console.log('\n▪ [8b] source-level instrumentation-node.ts (scheduler)');
if (/export\s+async\s+function\s+startScheduler\s*\(/.test(instrumentationNode))
  ok('exports async function startScheduler()');
else bad('THIẾU export startScheduler()');

if (/setInterval\s*\(/.test(instrumentationNode))
  ok('có setInterval');
else bad('THIẾU setInterval');

if (/\.unref\?\.\(\)/.test(instrumentationNode))
  ok('có handle.unref?.() — không giữ tiến trình sống lúc shutdown');
else bad('THIẾU unref');

// try/catch bọc handler bên trong setInterval — throw không được lộ ra ngoài.
if (/try\s*\{[\s\S]*tickJobs\s*\([\s\S]*\}\s*catch/.test(instrumentationNode))
  ok('handler tick có try/catch (không throw ra ngoài interval)');
else bad('THIẾU try/catch quanh tickJobs()');

// finally nhả cờ running.
if (/finally\s*\{[\s\S]*running\s*=\s*false/.test(instrumentationNode))
  ok('có finally { running = false } — cờ luôn nhả');
else bad('THIẾU finally reset running');

// Singleton cờ module-level.
if (/let\s+registered\s*=\s*false/.test(instrumentationNode))
  ok('có cờ module-level `registered` (singleton)');
else bad('THIẾU cờ `registered`');

// Cờ running module-level.
if (/let\s+running\s*=\s*false/.test(instrumentationNode))
  ok('có cờ module-level `running` (chống chồng lượt)');
else bad('THIẾU cờ `running`');

// Import tĩnh tickJobs — chấp nhận ở file -node vì Next chỉ bundle khi nodejs.
if (/import\s*\{\s*tickJobs\s*\}\s*from\s*['"]@\/lib\/cron\/dispatcher['"]/.test(instrumentationNode))
  ok('import tĩnh tickJobs từ @/lib/cron/dispatcher (an toàn: file này chỉ vào nodejs bundle)');
else bad('THIẾU import tickJobs');

// SCHEDULER_INTERVAL_MS mặc định 60_000.
if (/SCHEDULER_INTERVAL_MS[\s\S]*60_?000/.test(instrumentationNode))
  ok('SCHEDULER_INTERVAL_MS mặc định 60000ms');
else bad('THIẾU default 60000 cho SCHEDULER_INTERVAL_MS');

// ═════════════════════════════════════════════════════════════════
// [9] Source-level · ScheduleForm KHÔNG còn chuỗi 'crontab'
// ═════════════════════════════════════════════════════════════════
console.log("\n▪ [9] ScheduleForm.tsx · KHÔNG còn chuỗi 'crontab'");
if (!/crontab/i.test(scheduleFormSrc))
  ok(`ScheduleForm KHÔNG chứa chuỗi 'crontab' (case-insensitive)`);
else bad(`ScheduleForm vẫn có 'crontab' — chưa xoá hết`);
if (!/\/opt\/luckycrm\/cron-tick\.sh/.test(scheduleFormSrc))
  ok(`ScheduleForm KHÔNG còn đường /opt/luckycrm/cron-tick.sh`);
else bad(`ScheduleForm vẫn dẫn script /opt/luckycrm/cron-tick.sh`);
// Phải nhắc SCHEDULER_DISABLED để user biết cách tắt.
if (/SCHEDULER_DISABLED/.test(scheduleFormSrc))
  ok('ScheduleForm nhắc SCHEDULER_DISABLED (cách tắt)');
else bad('ScheduleForm THIẾU nhắc SCHEDULER_DISABLED');

// ═════════════════════════════════════════════════════════════════
// [10] Source-level · /api/cron/tick giữ nguyên + comment mới đúng
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [10] /api/cron/tick giữ endpoint, comment mới');
if (/export\s+async\s+function\s+GET/.test(tickRouteSrc))
  ok('route.ts vẫn export GET (không xoá endpoint)');
else bad('route.ts đã xoá GET — sai, M8.3 yêu cầu giữ');
if (/tickJobs\s*\(/.test(tickRouteSrc))
  ok('route.ts vẫn gọi tickJobs()');
else bad('route.ts không còn gọi tickJobs()');
if (/instrumentation\.ts/.test(tickRouteSrc))
  ok('route.ts có comment dẫn instrumentation.ts (đường tự động mới)');
else bad('route.ts THIẾU comment về instrumentation.ts');
if (/GỌI TAY|gọi tay|dò lỗi/.test(tickRouteSrc))
  ok('route.ts nói rõ mục đích: gọi tay / dò lỗi');
else bad('route.ts THIẾU giải thích mục đích thủ công');

// ═════════════════════════════════════════════════════════════════
// [10b] M8-b · nhánh catch phải log tên + code + fallback String(err)
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [10b] M8-b · nhánh catch log có nội dung khi message rỗng');

// Cấm nhánh cũ `(err as Error).message` — đã in ra dòng rỗng trên prod.
if (!/\(err as Error\)\.message/.test(instrumentationNode))
  ok('KHÔNG còn `(err as Error).message` (dòng rỗng khi message empty/undefined)');
else bad('VẪN CÓ `(err as Error).message` — chưa vá');

// Nhánh mới phải có String(err) fallback + e?.name.
if (/String\(err\)/.test(instrumentationNode))
  ok('nhánh catch có `String(err)` fallback cho message rỗng / non-Error throw');
else bad('THIẾU `String(err)` fallback');
if (/e\?\.name/.test(instrumentationNode))
  ok('nhánh catch dùng `e?.name` (in tên lớp lỗi VD "PrismaClientKnownRequestError")');
else bad('THIẾU `e?.name`');
if (/e\?\.code/.test(instrumentationNode))
  ok('nhánh catch dùng `e?.code` (in Prisma error code VD "P2022")');
else bad('THIẾU `e?.code`');

// Fallback phải dùng `||` chứ KHÔNG `??` — `??` bỏ sót chuỗi rỗng.
if (/message\s*\|\|\s*String\(err\)/.test(instrumentationNode))
  ok('dùng `||` (chuỗi rỗng rơi xuống fallback) — KHÔNG dùng `??` (chỉ null/undefined)');
else bad('KHÔNG có pattern `message || String(err)` — có thể còn dùng `??`');
// Chốt phụ: KHÔNG được có `message ??  String(err)` cho biến message.
if (!/message\s*\?\?\s*String\(err\)/.test(instrumentationNode))
  ok('KHÔNG có `message ?? String(err)` — `??` sẽ bỏ sót chuỗi rỗng');
else bad('CÓ `message ?? String(err)` — sai, phải là `||`');

// ─────────────────────────────────────────────────────────────
// Mirror pure-JS hàm dựng chuỗi log — 4 case.
// ─────────────────────────────────────────────────────────────
function buildLog(err) {
  const e = err;
  return `[scheduler] tick threw · ${e?.name ?? 'Error'} · code=${e?.code ?? '-'} · ${e?.message || String(err)}`;
}

console.log('\n▪ [10b.2] mirror hàm thuần · 4 ca log');

// Case 1 — Error thường có message
{
  const s = buildLog(new Error('connection lost'));
  if (/connection lost/.test(s) && /Error/.test(s)) ok(`Error thường → in message: "${s}"`);
  else bad(`Error thường in sai: "${s}"`);
}

// Case 2 — Error có message RỖNG (bằng chứng thật của Jason)
{
  const err = new Error('');
  const s = buildLog(err);
  // Chuỗi log KHÔNG được kết thúc bằng ` · ` (dấu hiệu trống nội dung).
  if (!/·\s*$/.test(s) && /\S/.test(s.split('·').pop())) ok(`Error message rỗng → fallback String(err), có nội dung: "${s}"`);
  else bad(`Error message rỗng → dòng log vẫn rỗng: "${s}"`);
}

// Case 3 — Prisma-style error với `code` (VD PrismaClientKnownRequestError P2022)
{
  const err = { name: 'PrismaClientKnownRequestError', code: 'P2022', message: 'The column X does not exist' };
  const s = buildLog(err);
  if (/PrismaClientKnownRequestError/.test(s) && /code=P2022/.test(s) && /column X does not exist/.test(s))
    ok(`Prisma-style → in đủ name+code+message: "${s}"`);
  else bad(`Prisma-style thiếu thành phần: "${s}"`);
}

// Case 4 — throw một CHUỖI (không phải Error)
{
  const s = buildLog('random string thrown');
  if (/random string thrown/.test(s)) ok(`throw chuỗi → in được nội dung (không nổ): "${s}"`);
  else bad(`throw chuỗi → mất nội dung: "${s}"`);
}

// Case 5 (bonus) — throw undefined (worst-case)
{
  const s = buildLog(undefined);
  // Không nổ, phải có string "undefined" ở phần fallback (String(undefined))
  if (/undefined/.test(s) && s.length > 0) ok(`throw undefined → không nổ, có nội dung: "${s}"`);
  else bad(`throw undefined nổ hoặc mất log: "${s}"`);
}

// Case 6 (bonus) — throw số 0 (falsy, dễ dính bug ||)
{
  const s = buildLog(0);
  if (/0/.test(s)) ok(`throw số 0 → String(0)="0" nằm trong log: "${s}"`);
  else bad(`throw số 0 mất nội dung: "${s}"`);
}

// ═════════════════════════════════════════════════════════════════
// [11] next.config.mjs — Next 15 KHÔNG cần experimental.instrumentationHook
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [11] next.config.mjs · không cờ experimental thừa');
if (!/instrumentationHook/.test(nextConfigSrc))
  ok('next.config.mjs KHÔNG có experimental.instrumentationHook (Next 15 STABLE, không cần)');
else bad('next.config.mjs có cờ instrumentationHook thừa');

console.log(`\n→ scheduler-instrumentation.test: ${pass} pass, ${fail} fail`);
