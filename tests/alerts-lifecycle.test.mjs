// money-backlog · M1 (2026-08-07) — vòng đời alert.
// Source-level assertions + pure-JS mirror của logic resolve/expire.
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

console.log('\n▶ alerts-lifecycle (M1)');

const cwd = process.cwd();
const lifecycleSrc = readFileSync(resolve(cwd, 'src/lib/alerts/lifecycle.ts'), 'utf8');
const engineSrc    = readFileSync(resolve(cwd, 'src/lib/alerts/engine.ts'), 'utf8');
const rulesSrc     = readFileSync(resolve(cwd, 'src/lib/alerts/rules.ts'), 'utf8');
const cronSrc      = readFileSync(resolve(cwd, 'src/app/api/cron/alerts/route.ts'), 'utf8');

// Bỏ line-comment (bắt đầu bằng //) — tránh false-positive khi test tìm chuỗi
// xuất hiện trong docstring/comment giải thích.
function stripComments(s) {
  return s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
}
const lifecycleCode = stripComments(lifecycleSrc);
const engineCode    = stripComments(engineSrc);

// ─── [1] Bảng loại + hằng ─────────────────────────────────────────
console.log('\n▪ [1] STATE_TYPES_ACCOUNT · STATE_TYPES_CAMPAIGN · EVENT_TYPES · TTL');
for (const t of ['PAYMENT_DUE_SOON','PAYMENT_ISSUE','ACCOUNT_SUSPENDED','ACCOUNT_CANCELLED','ACCOUNT_LIMITED','ACCOUNT_NOT_SYNCED']) {
  if (lifecycleSrc.includes(`'${t}'`)) ok(`STATE_TYPES_ACCOUNT chứa ${t}`);
  else bad(`STATE_TYPES_ACCOUNT thiếu ${t}`);
}
if (lifecycleSrc.includes(`'CAMPAIGN_ENABLED_NO_SPEND'`)) ok('STATE_TYPES_CAMPAIGN chứa CAMPAIGN_ENABLED_NO_SPEND');
else bad('STATE_TYPES_CAMPAIGN thiếu CAMPAIGN_ENABLED_NO_SPEND');
for (const t of ['NEW_CAMPAIGN_DETECTED','CAMPAIGN_SPEND_SPIKE','CTR_DROP','CPC_SPIKE']) {
  if (lifecycleSrc.includes(`'${t}'`)) ok(`EVENT_TYPES chứa ${t}`);
  else bad(`EVENT_TYPES thiếu ${t}`);
}
if (/EVENT_TTL_DAYS\s*=\s*7/.test(lifecycleSrc)) ok('EVENT_TTL_DAYS = 7');
else bad('EVENT_TTL_DAYS != 7');

// ─── [2] GOOGLE_DIAGNOSTIC không nằm trong bảng nào (D-critical) ──
console.log('\n▪ [2] GOOGLE_DIAGNOSTIC · KHÔNG được đụng');
if (!lifecycleCode.includes(`'GOOGLE_DIAGNOSTIC'`)) ok('lifecycle.ts (code) KHÔNG có literal GOOGLE_DIAGNOSTIC — không lọt vào bảng loại');
else bad('lifecycle.ts CHỨA literal GOOGLE_DIAGNOSTIC ngoài comment — sẽ đụng chồng lên auto-resolve của sync');

// ─── [3] resolvedBy labels ────────────────────────────────────────
console.log('\n▪ [3] resolvedBy labels');
if (lifecycleSrc.includes(`'auto:rule-cleared'`)) ok(`resolveClearedForAccount dùng label 'auto:rule-cleared'`);
else bad('resolveClearedForAccount thiếu label auto:rule-cleared');
if (lifecycleSrc.includes(`'auto:expired-7d'`)) ok(`expireEventAlerts dùng label 'auto:expired-7d'`);
else bad('expireEventAlerts thiếu label auto:expired-7d');

// ─── [4] engine.ts wiring ─────────────────────────────────────────
console.log('\n▪ [4] engine.ts · gọi resolveClearedForAccount sau evaluate + KHÔNG dispatch khi resolve');
if (engineSrc.includes(`from './lifecycle'`) || engineSrc.includes(`from "./lifecycle"`)) ok('engine.ts import từ ./lifecycle');
else bad('engine.ts thiếu import ./lifecycle');
if (engineSrc.includes('resolveClearedForAccount(')) ok('engine.ts gọi resolveClearedForAccount');
else bad('engine.ts KHÔNG gọi resolveClearedForAccount');
// Sau khi gọi resolveClearedForAccount, phải KHÔNG dispatchAlertTelegram trong cùng block —
// dispatch chỉ trong upsertAndDispatch (nhánh create). Đảm bảo không có dispatchAlertTelegram
// đứng sau resolveClearedForAccount.
{
  // Loại comment trước khi so — comment giải thích D3 có nhắc tên hàm, dễ false-positive.
  const idx = engineCode.indexOf('resolveClearedForAccount(');
  const returnIdx = engineCode.indexOf('return candidates', idx);
  const chunk = engineCode.slice(idx, returnIdx > 0 ? returnIdx : idx + 500);
  // Match dạng gọi: tên hàm + '(' — comment chỉ nhắc tên trần, không paren.
  if (!/dispatchAlertTelegram\(|notifyAlertCreated\(/.test(chunk)) ok('engine.ts KHÔNG dispatch sau resolveClearedForAccount (D3)');
  else bad('engine.ts CÓ dispatch sau resolveClearedForAccount — vi phạm D3 (đóng không bắn)');
}

// ─── [5] engine.ts · evaluateAllAccountsForStaleness truyền computedStatus ──
console.log('\n▪ [5] evaluateAllAccountsForStaleness · select thêm computedStatus');
if (/select:\s*\{\s*id:\s*true[^}]*computedStatus:\s*true/s.test(engineSrc)) ok('select thêm computedStatus');
else bad('KHÔNG select computedStatus');
if (/ruleAccountNotSynced\(\{[^}]*computedStatus/.test(engineSrc)) ok('truyền computedStatus vào ruleAccountNotSynced');
else bad('KHÔNG truyền computedStatus');

// ─── [6] rules.ts · ruleAccountNotSynced bỏ qua CANCELLED/DEACTIVE ────
console.log('\n▪ [6] ruleAccountNotSynced · guard CANCELLED/DEACTIVE');
// Guard phải NẰM TRƯỚC check lastSyncAt, để CID DEACTIVE có lastSyncAt cũ vẫn null.
{
  const fnStart = rulesSrc.indexOf('export function ruleAccountNotSynced');
  const fnBody = rulesSrc.slice(fnStart, fnStart + 900);
  const hasGuard = /CANCELLED[^}]*DEACTIVE|DEACTIVE[^}]*CANCELLED/s.test(fnBody);
  const hasReturnNull = /return null/.test(fnBody);
  const guardIdx = fnBody.search(/computedStatus/);
  const syncIdx = fnBody.indexOf('a.lastSyncAt');
  hasGuard ? ok('body có CANCELLED + DEACTIVE') : bad('body thiếu CANCELLED/DEACTIVE');
  hasReturnNull ? ok('body có return null') : bad('body thiếu return null');
  (guardIdx > 0 && syncIdx > 0 && guardIdx < syncIdx)
    ? ok('guard đứng TRƯỚC check lastSyncAt')
    : bad('guard KHÔNG đứng trước lastSyncAt — CID DEACTIVE với lastSyncAt cũ vẫn đẻ alert');
}

// ─── [7] cron/alerts route ────────────────────────────────────────
console.log('\n▪ [7] /api/cron/alerts · checkCronToken + expireEventAlerts');
if (cronSrc.includes('checkCronToken')) ok('cron route dùng checkCronToken (khớp pattern cron khác)');
else bad('cron route thiếu checkCronToken');
if (cronSrc.includes('evaluateAllAccountsForStaleness')) ok('cron gọi evaluateAllAccountsForStaleness');
else bad('cron thiếu evaluateAllAccountsForStaleness');
if (cronSrc.includes('expireEventAlerts')) ok('cron gọi expireEventAlerts');
else bad('cron thiếu expireEventAlerts');
if (/runtime\s*=\s*'nodejs'/.test(cronSrc)) ok(`cron export runtime='nodejs'`);
else bad(`cron thiếu runtime='nodejs'`);

// ─────────────────────────────────────────────────────────────────
// Pure-JS mirror của logic — mô phỏng lifecycle.ts để test 12+ case.
// Mirror bám sát impl để nếu impl đổi ngữ nghĩa, test này KHÔNG catch được.
// Vai trò test này: đảm bảo LOGIC như thiết kế PLAN §3-M1.
// ─────────────────────────────────────────────────────────────────
const STATE_TYPES_ACCOUNT = [
  'PAYMENT_DUE_SOON','PAYMENT_ISSUE','ACCOUNT_SUSPENDED',
  'ACCOUNT_CANCELLED','ACCOUNT_LIMITED','ACCOUNT_NOT_SYNCED',
];
const STATE_TYPES_CAMPAIGN = ['CAMPAIGN_ENABLED_NO_SPEND'];
const EVENT_TYPES = ['NEW_CAMPAIGN_DETECTED','CAMPAIGN_SPEND_SPIKE','CTR_DROP','CPC_SPIKE'];
const EVENT_TTL_DAYS = 7;
const STATE_ACCOUNT_SET = new Set(STATE_TYPES_ACCOUNT);
const STATE_CAMPAIGN_SET = new Set(STATE_TYPES_CAMPAIGN);
const EVENT_SET = new Set(EVENT_TYPES);

function campaignKey(type, campaignId) {
  return `${type}::${campaignId ?? 'null'}`;
}

function resolveClearedMirror(cid, firedAccountTypes, firedCampaignKeys, openAlerts) {
  // Trả về Array các {id, status, resolvedBy}. Không đụng alert của CID khác hoặc
  // loại nằm ngoài bảng TRẠNG THÁI.
  const out = [];
  for (const a of openAlerts) {
    if (a.status !== 'OPEN') continue;
    if (a.relatedCid !== cid) continue;
    // Cấp account (relatedCampaignId null) — thuộc STATE_ACCOUNT_SET.
    if (a.relatedCampaignId == null && STATE_ACCOUNT_SET.has(a.type)) {
      if (!firedAccountTypes.has(a.type)) {
        out.push({ id: a.id, status: 'RESOLVED', resolvedBy: 'auto:rule-cleared' });
      }
      continue;
    }
    // Cấp campaign — thuộc STATE_CAMPAIGN_SET.
    if (a.relatedCampaignId != null && STATE_CAMPAIGN_SET.has(a.type)) {
      if (!firedCampaignKeys.has(campaignKey(a.type, a.relatedCampaignId))) {
        out.push({ id: a.id, status: 'RESOLVED', resolvedBy: 'auto:rule-cleared' });
      }
      continue;
    }
    // EVENT + GOOGLE_DIAGNOSTIC + gì khác → KHÔNG động vào.
  }
  return out;
}

function expireEventsMirror(nowMs, openAlerts) {
  const cutoff = nowMs - EVENT_TTL_DAYS * 24 * 60 * 60 * 1000;
  const out = [];
  for (const a of openAlerts) {
    if (a.status !== 'OPEN') continue;
    if (!EVENT_SET.has(a.type)) continue;
    if (a.lastSeenAt < cutoff) {
      out.push({ id: a.id, status: 'RESOLVED', resolvedBy: 'auto:expired-7d' });
    }
  }
  return out;
}

// Mirror ruleAccountNotSynced (chỉ phần guard + trả về type).
function ruleNotSyncedMirror(a) {
  const cs = (a.computedStatus || '').toUpperCase();
  if (cs === 'CANCELLED' || cs === 'CANCELED' || cs === 'DEACTIVE' || cs === 'DEACTIVATED') return null;
  if (!a.lastSyncAt) return null;
  const ageMs = Date.now() - new Date(a.lastSyncAt).getTime();
  if (ageMs < 60 * 60 * 1000) return null;
  return { type: 'ACCOUNT_NOT_SYNCED', relatedCid: a.cid };
}

// ─── [8] TRẠNG THÁI account hết điều kiện → resolve ──────────────
console.log('\n▪ [8] Case: TRẠNG THÁI hết → resolve');
{
  const open = [{ id: 1, type: 'PAYMENT_ISSUE', relatedCid: '123', relatedCampaignId: null, status: 'OPEN' }];
  const r = resolveClearedMirror('123', new Set(), new Set(), open);
  eq(r, [{ id: 1, status: 'RESOLVED', resolvedBy: 'auto:rule-cleared' }], 'PAYMENT_ISSUE không còn candidate → resolve');
}

// ─── [9] TRẠNG THÁI còn điều kiện → GIỮ ───────────────────────────
console.log('\n▪ [9] Case: TRẠNG THÁI còn → GIỮ NGUYÊN');
{
  const open = [{ id: 2, type: 'PAYMENT_ISSUE', relatedCid: '123', relatedCampaignId: null, status: 'OPEN' }];
  const r = resolveClearedMirror('123', new Set(['PAYMENT_ISSUE']), new Set(), open);
  eq(r, [], 'PAYMENT_ISSUE còn trong firedAccountTypes → KHÔNG resolve (chống resolve nhầm)');
}

// ─── [10] SỰ KIỆN lastSeenAt 6 ngày → giữ ────────────────────────
console.log('\n▪ [10] Case: SỰ KIỆN 6 ngày → GIỮ');
{
  const now = Date.now();
  const sixDaysAgo = now - 6 * 24 * 60 * 60 * 1000;
  const open = [{ id: 3, type: 'NEW_CAMPAIGN_DETECTED', status: 'OPEN', lastSeenAt: sixDaysAgo }];
  const r = expireEventsMirror(now, open);
  eq(r, [], 'lastSeenAt 6d < 7d → KHÔNG expire');
}

// ─── [11] SỰ KIỆN lastSeenAt 8 ngày → resolve ────────────────────
console.log('\n▪ [11] Case: SỰ KIỆN 8 ngày → resolve');
{
  const now = Date.now();
  const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;
  const open = [{ id: 4, type: 'NEW_CAMPAIGN_DETECTED', status: 'OPEN', lastSeenAt: eightDaysAgo }];
  const r = expireEventsMirror(now, open);
  eq(r, [{ id: 4, status: 'RESOLVED', resolvedBy: 'auto:expired-7d' }], 'lastSeenAt 8d > 7d → resolve auto:expired-7d');
}

// ─── [12] CAMPAIGN A hết, B còn → chỉ A bị resolve (khoá landmine) ──
console.log('\n▪ [12] Case: campaign A hết, B còn → chỉ A resolve');
{
  const open = [
    { id: 10, type: 'CAMPAIGN_ENABLED_NO_SPEND', relatedCid: '123', relatedCampaignId: 111, status: 'OPEN' },
    { id: 11, type: 'CAMPAIGN_ENABLED_NO_SPEND', relatedCid: '123', relatedCampaignId: 222, status: 'OPEN' },
  ];
  const firedCampaign = new Set([campaignKey('CAMPAIGN_ENABLED_NO_SPEND', 222)]); // B còn
  const r = resolveClearedMirror('123', new Set(), firedCampaign, open);
  eq(r, [{ id: 10, status: 'RESOLVED', resolvedBy: 'auto:rule-cleared' }], 'chỉ A (id=10, camp 111) bị resolve · B (camp 222) giữ');
}

// ─── [13] GOOGLE_DIAGNOSTIC không bị resolve dù không có trong candidates ──
console.log('\n▪ [13] Case: GOOGLE_DIAGNOSTIC KHÔNG bị đụng');
{
  const open = [{ id: 20, type: 'GOOGLE_DIAGNOSTIC', relatedCid: '123', relatedCampaignId: null, status: 'OPEN' }];
  const r = resolveClearedMirror('123', new Set(), new Set(), open);
  eq(r, [], 'GOOGLE_DIAGNOSTIC KHÔNG bị resolve (auto-resolve riêng ở sync-upsert.ts)');
}

// ─── [14] computedStatus DEACTIVE → ruleAccountNotSynced null ────
console.log('\n▪ [14] Case: computedStatus DEACTIVE → null');
{
  const oldSync = new Date(Date.now() - 24 * 60 * 60 * 1000); // 1 ngày
  const r = ruleNotSyncedMirror({ cid: '999', lastSyncAt: oldSync, computedStatus: 'DEACTIVE' });
  eq(r, null, 'DEACTIVE với lastSyncAt cũ → null (35 CID DEACTIVE prod không đẻ rác)');
}

// ─── [15] computedStatus CANCELLED → null ─────────────────────────
console.log('\n▪ [15] Case: computedStatus CANCELLED → null');
{
  const oldSync = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const r = ruleNotSyncedMirror({ cid: '999', lastSyncAt: oldSync, computedStatus: 'CANCELLED' });
  eq(r, null, 'CANCELLED với lastSyncAt cũ → null');
}

// ─── [16] computedStatus OK + lastSyncAt cũ → vẫn trả alert ──────
console.log('\n▪ [16] Case: computedStatus OK + lastSyncAt 2h → vẫn ra alert');
{
  const oldSync = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const r = ruleNotSyncedMirror({ cid: '999', lastSyncAt: oldSync, computedStatus: 'OK' });
  eq(r, { type: 'ACCOUNT_NOT_SYNCED', relatedCid: '999' }, 'OK + 2h → vẫn cảnh báo');
}

// ─── [17] Không lẫn CID khác ─────────────────────────────────────
console.log('\n▪ [17] Case: alert của CID khác KHÔNG bị đụng');
{
  const open = [
    { id: 30, type: 'PAYMENT_ISSUE', relatedCid: '123', relatedCampaignId: null, status: 'OPEN' },
    { id: 31, type: 'PAYMENT_ISSUE', relatedCid: '999', relatedCampaignId: null, status: 'OPEN' },
  ];
  const r = resolveClearedMirror('123', new Set(), new Set(), open);
  eq(r, [{ id: 30, status: 'RESOLVED', resolvedBy: 'auto:rule-cleared' }], 'chỉ CID 123 · CID 999 giữ nguyên');
}

// ─── [18] Không đụng CTR_DROP/SPIKE dù không có candidates (EVENT là kênh khác) ──
console.log('\n▪ [18] Case: EVENT (CTR_DROP) KHÔNG bị resolveCleared, chỉ expireEvents đụng');
{
  const open = [{ id: 40, type: 'CTR_DROP', relatedCid: '123', relatedCampaignId: 555, status: 'OPEN' }];
  const r = resolveClearedMirror('123', new Set(), new Set(), open);
  eq(r, [], 'CTR_DROP không nằm trong STATE_TYPES → resolveCleared KHÔNG đụng');
}

// ─── [19] Biên chính xác EVENT_TTL: đúng 7d + 1ms → resolve ──────
console.log('\n▪ [19] Case: EVENT biên đúng 7 ngày');
{
  const now = Date.now();
  const exactly7d = now - 7 * 24 * 60 * 60 * 1000;
  const just7dPlus1ms = exactly7d - 1;
  // exactly7d: lastSeenAt === cutoff, dùng `<` cutoff → không resolve.
  const rBoundary = expireEventsMirror(now, [{ id: 50, type: 'CTR_DROP', status: 'OPEN', lastSeenAt: exactly7d }]);
  eq(rBoundary, [], 'lastSeenAt = cutoff (đúng 7d) → GIỮ (biên đóng)');
  const rPast = expireEventsMirror(now, [{ id: 51, type: 'CTR_DROP', status: 'OPEN', lastSeenAt: just7dPlus1ms }]);
  eq(rPast, [{ id: 51, status: 'RESOLVED', resolvedBy: 'auto:expired-7d' }], 'lastSeenAt 7d+1ms → resolve');
}

console.log(`\n→ alerts-lifecycle.test: ${pass} pass, ${fail} fail`);
