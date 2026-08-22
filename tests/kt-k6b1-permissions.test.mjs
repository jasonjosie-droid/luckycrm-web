// K6-β1 · TEST HÀNH VI + ĐỘT BIẾN — SÀN, không TRẦN (luật 8f · E23)
//
// D44 · D170 · D171 · V5. Đọc source ts bằng readFileSync + regex (khuôn
// kt-k6a-foundation.test.mjs · TS runtime import không khả dụng trong node
// .mjs test runner · Prisma model chưa generate trước migration).
//
// Sàn 7 mệnh đề bắt buộc (prompt V5) — mỗi mệnh đề PHẢI có ≥1 đột biến làm
// nó ĐỎ; mệnh đề không dựng nổi khai thẳng cuối file. `okLog` KHÔNG dùng
// (E13). Assertion so vị trí trong cùng thân hàm cho mệnh đề THỨ TỰ (E23 ·
// luật 8f · "so vị trí không so 'có gọi'").
//
// ┌── BẢNG MỆNH ĐỀ per V (worker tự sinh · SÀN không TRẦN · luật 8f) ─────
// │ V   Mệnh đề                                             Đột biến ĐỎ
// │ V1  P1a · Model Permission có `permKey String`           đổi thành `permKey Int`
// │     P1b · Khoá @@unique 3 cột (ws,user,permKey)          gỡ userId khỏi unique
// │     P1c · Index @@index([workspaceId, userId])           gỡ index
// │     P1d · KHÔNG cột `enabled Boolean` ở Permission       thêm `enabled Boolean`
// │     P1e · `grantedBy Int?` (label ai cấp · D44)          bỏ grantedBy
// │     P1f · FK cascade onDelete cho workspace + user       đổi Cascade → NoAction
// │ V2  P2a · server.ts HÀNG ĐẦU `import 'server-only'`      xoá dòng import
// │     P2b · hasPermission KHÔNG nhận `wsId?` param         thêm optional param
// │     P2c · hasPermissionForWorkspace nhận `wsId:number`   xoá cửa 2 hoàn toàn
// │     P2d · CỬA 2: Membership check TRƯỚC compute          đảo thứ tự
// │     P2e · Cả 3 cửa wrap `cache(...)`                     bỏ wrap của 1 cửa
// │     P2f · SYSTEM bypass return true SỚM                  xoá `if(isSystem)`
// │     P2g · fail-safe `!wsId → false`, KHÔNG `→ true`      đổi return false→true
// │     P2h · KHÔNG có `getGrantedPermissions ... wsId` param
// │ V3  P3a · ROLE_DEFAULT_GRANTS có 3 key STAFF/LEADER/FOUNDER  xoá 1
// │     P3b · STAFF_DEFAULTS = ∅                             thêm 1 quyền
// │     P3c · FOUNDER default có tools_menu (D67·D71)        xoá tools_menu
// │     P3d · CẤM SYSTEM là key trong ROLE_DEFAULT_GRANTS   thêm SYSTEM key
// │ V4  P4a · GET dùng checkApiRole('LEADER') CẤM inline    inline `hasWsRole`
// │     P4b · POST kiểm delegation TRƯỚC upsert (thứ tự)     đảo hasPermission↔upsert
// │     P4c · POST kiểm isPermissionKey TRƯỚC upsert         bỏ isPermissionKey
// │     P4d · grantedBy = session.sub KHÔNG body             body.grantedBy
// │     P4e · DELETE cùng luật delegation                    bỏ hasPermission ở DELETE
// │     P4f · CẤM caller-supplied workspaceId (body/query)   thêm body.workspaceId parse
// │ V5  P5  · file test tồn tại + 7 sàn ①-⑦ trên            xoá 1 sàn
// │ V6  P6  · atlas + K14 chain reaction ghi file MỚI        (thuộc V6 · guard riêng)
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có — mọi mệnh đề trên đều có đột
// │ biến khai được từ đọc source (guard cú pháp). Về hành vi thật (Prisma
// │ query · Membership fetch) thuộc integration test — báo cáo §PERF ghi:
// │ CI Deploy log `Applying migration 20260821000000_kt_k6_beta1_...` là
// │ nghiệm hành vi Prisma tại DB thật (§0.2 luật 2c).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const SCHEMA_PATH = join(ROOT, 'prisma/schema.prisma');
const MIGRATION_PATH = join(
  ROOT,
  'prisma/migrations/20260821000000_kt_k6_beta1_permission_model/migration.sql',
);
const SERVER_PATH = join(ROOT, 'src/lib/permissions/server.ts');
const DEFAULTS_PATH = join(ROOT, 'src/lib/permissions/defaults.ts');
const REGISTRY_PATH = join(ROOT, 'src/lib/permissions/registry.ts');
const API_ROUTE_PATH = join(ROOT, 'src/app/api/permissions/route.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K6-β1 · PERMISSION MODEL + HELPER + API — 7 sàn + bảng V');

// Helper · brace-match extract thân function (khuôn kt-k6a M8-CHÉO).
function extractBlockAfter(src, headerRegex) {
  const m = src.match(headerRegex);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 0;
  let started = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') { depth++; started = true; }
    else if (ch === '}') {
      depth--;
      if (started && depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

// Helper · brace-match extract model body trong schema.prisma.
function extractModelBody(src, name) {
  const re = new RegExp(`model\\s+${name}\\s*\\{`);
  const m = src.match(re);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 1;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i);
    }
  }
  return null;
}

// ══ V1 · Prisma model Permission + migration ══════════════════════════════
{
  const schema = readFileSync(SCHEMA_PATH, 'utf8');
  const body = extractModelBody(schema, 'Permission');
  assert(body !== null, 'V1-P1 · model Permission tồn tại trong schema.prisma');

  if (body) {
    // P1a · permKey String (không Int, không enum lạ)
    assert(
      /^\s*permKey\s+String\b/m.test(body),
      'V1-P1a · `permKey String` (khai chuỗi, isPermissionKey chặn ở tầng ứng dụng)',
    );

    // P1b · @@unique 3 cột đúng thứ tự
    assert(
      /@@unique\(\s*\[\s*workspaceId\s*,\s*userId\s*,\s*permKey\s*\]/.test(body),
      'V1-P1b · @@unique([workspaceId, userId, permKey]) — §3.3 Grant scope PER-WORKSPACE × PER-USER',
    );

    // P1c · @@index([workspaceId, userId]) — vé 6 Tối Ưu Tốc Độ (bắt buộc)
    assert(
      /@@index\(\s*\[\s*workspaceId\s*,\s*userId\s*\]/.test(body),
      'V1-P1c · @@index([workspaceId, userId]) — mọi hasPermission tra đúng index',
    );

    // P1d · CẤM cột `enabled Boolean` (D170 · một trạng thái một cách diễn đạt)
    assert(
      !/^\s*enabled\s+Boolean/m.test(body),
      'V1-P1d · KHÔNG cột `enabled Boolean` — vắng hàng = TỪ CHỐI (§2.3)',
    );

    // P1e · grantedBy Int? (label · D44)
    assert(
      /^\s*grantedBy\s+Int\?/m.test(body),
      'V1-P1e · grantedBy Int? — D44 label ai cấp',
    );

    // P1f · Cascade cho cả workspace và user (khuôn FeatureGrant)
    const workspaceRel = body.match(/workspace\s+Workspace[^\n]+/);
    const userRel = body.match(/user\s+User[^\n]+/);
    assert(
      !!(workspaceRel && /onDelete:\s*Cascade/.test(workspaceRel[0])),
      'V1-P1f-ws · workspace relation onDelete: Cascade',
    );
    assert(
      !!(userRel && /onDelete:\s*Cascade/.test(userRel[0])),
      'V1-P1f-user · user relation onDelete: Cascade',
    );
  }

  // Reverse relations phải khai ở Workspace + User
  assert(
    /\bpermissions\s+Permission\[\]/.test(
      extractModelBody(schema, 'Workspace') || '',
    ),
    'V1-P1g · Workspace.permissions Permission[] (quan hệ ngược)',
  );
  assert(
    /\bpermissions\s+Permission\[\]/.test(
      extractModelBody(schema, 'User') || '',
    ),
    'V1-P1h · User.permissions Permission[] (quan hệ ngược)',
  );

  // Migration SQL tồn tại + có 2 index bắt buộc + KHÔNG cột enabled
  const migSql = readFileSync(MIGRATION_PATH, 'utf8');
  assert(
    /CREATE\s+TABLE\s+"Permission"/i.test(migSql),
    'V1-P1i · migration CREATE TABLE "Permission"',
  );
  assert(
    /CREATE\s+UNIQUE\s+INDEX[\s\S]{0,80}"Permission"[\s\S]{0,120}"workspaceId",\s*"userId",\s*"permKey"/i.test(migSql),
    'V1-P1j · migration có UNIQUE INDEX (workspaceId, userId, permKey)',
  );
  assert(
    /CREATE\s+INDEX[\s\S]{0,80}"Permission"[\s\S]{0,120}"workspaceId",\s*"userId"/i.test(migSql),
    'V1-P1k · migration có INDEX (workspaceId, userId)',
  );
  // Strip line comments trước khi check (comment giải thích E31 có nhắc chữ
  // enabled của AiKeyGrant — không phải cột thật của Permission)
  const migSqlSansComment = migSql
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n');
  assert(
    !/\benabled\b/i.test(migSqlSansComment),
    'V1-P1l · migration KHÔNG có cột `enabled` (comment stripped)',
  );
}

// ══ V2 · server.ts — hai cửa hai tên · server-only · cache · thứ tự ══════
{
  const src = readFileSync(SERVER_PATH, 'utf8');

  // P2a · `import 'server-only'` XUẤT HIỆN Ở ĐẦU FILE (trước mọi export)
  const firstExportIdx = src.search(/^\s*export\s/m);
  const serverOnlyIdx = src.search(/^\s*import\s+['"]server-only['"]/m);
  assert(
    serverOnlyIdx >= 0 && (firstExportIdx < 0 || serverOnlyIdx < firstExportIdx),
    "V2-P2a · `import 'server-only'` xuất hiện TRƯỚC export đầu tiên (M3 §4.2)",
  );

  // P2b · hasPermission chỉ nhận (session, permKey) — KHÔNG có wsId? optional
  const hasPermSig = src.match(
    /export\s+const\s+hasPermission\s*=\s*cache\(\s*async\s*\(([^)]*)\)/,
  );
  assert(!!hasPermSig, 'V2-P2b-sig · hasPermission export const = cache(async (...))');
  if (hasPermSig) {
    const params = hasPermSig[1];
    assert(
      /session\s*:\s*Session/.test(params) && /permKey\s*:\s*PermissionKey/.test(params),
      'V2-P2b-params · hasPermission(session: Session, permKey: PermissionKey)',
    );
    assert(
      !/wsId/.test(params),
      'V2-P2b-nowsid · hasPermission KHÔNG nhận wsId (D171 · optional bị loại)',
    );
  }

  // P2c · hasPermissionForWorkspace tồn tại + nhận wsId: number
  const hasPermForWsSig = src.match(
    /export\s+const\s+hasPermissionForWorkspace\s*=\s*cache\(\s*async\s*\(([^)]*)\)/,
  );
  assert(!!hasPermForWsSig, 'V2-P2c-sig · hasPermissionForWorkspace = cache(async(...))');
  if (hasPermForWsSig) {
    assert(
      /wsId\s*:\s*number/.test(hasPermForWsSig[1]),
      'V2-P2c-wsid · hasPermissionForWorkspace nhận wsId: number (không optional)',
    );
  }

  // P2d · Trong thân hasPermissionForWorkspace, Membership check TRƯỚC
  // computeEffectivePermissions (mệnh đề thứ tự · luật 8f · E23 · V5 sàn ⑦)
  const forWsBody = extractBlockAfter(
    src,
    /export\s+const\s+hasPermissionForWorkspace\s*=\s*cache\(\s*async\s*\([^)]*\)\s*:\s*[^{]*/,
  );
  assert(!!forWsBody, 'V2-P2d-body · trích được thân hasPermissionForWorkspace');
  if (forWsBody) {
    const idxMembership = forWsBody.search(/prisma\.membership\.findUnique/);
    const idxCompute = forWsBody.search(/computeEffectivePermissions/);
    const idxMembershipGuard = forWsBody.search(/if\s*\(\s*!\s*membership\s*\)\s*return\s+false/);
    assert(
      idxMembership >= 0 && idxCompute >= 0 && idxMembership < idxCompute,
      'V2-P2d-order · Membership.findUnique TRƯỚC computeEffectivePermissions (SÀN ⑦)',
    );
    assert(
      idxMembershipGuard >= 0 && idxMembershipGuard < idxCompute,
      'V2-P2d-guard · `if (!membership) return false` NẰM GIỮA (fail-safe đa-ws · D171)',
    );

    // ── V2-P2d-ĐỐI-SỐ 🟥 · MỆNH ĐỀ TRUNG TÂM D172 (FIX-1) ────────────
    // Khuôn K6-α FIX-1 M8-CHÉO — khoá LIÊN KẾT ĐỐI SỐ, không hình dạng.
    // P2d-order/P2d-guard chỉ khoá THỨ TỰ câu lệnh — MASTER đột biến ⑧ (giữ
    // thứ tự + `if(!membership)`, đổi `workspaceId: sessionWsId ?? wsId`,
    // giữ compute nguyên) → guard cũ XANH nhưng lỗ D171 sống lại (member ở
    // ws A pass, tra quyền ws B). D172 chốt: mệnh đề ⑦ = "kiểm Membership
    // ở ĐÚNG workspace mà sau đó tra quyền" — khoá bằng SO IDENTIFIER
    // truyền vào `workspaceId:` (findUnique) với arg wsId của compute và
    // tên tham số hàm; cả BA phải trùng.
    const sigMatch = src.match(
      /export\s+const\s+hasPermissionForWorkspace\s*=\s*cache\(\s*async\s*\(([\s\S]*?)\)\s*:/,
    );
    assert(!!sigMatch, 'V2-P2d-ĐỐI-SỐ-sig · trích được signature hasPermissionForWorkspace');
    const paramsRaw = sigMatch ? sigMatch[1] : '';
    const paramNames = paramsRaw
      .split(',')
      .map((s) => s.trim().split(':')[0].trim())
      .filter(Boolean);
    assert(
      paramNames.length === 3,
      `V2-P2d-ĐỐI-SỐ-params · signature có 3 tham số (got ${paramNames.length})`,
    );
    const wsParamName = paramNames[2] || '';
    assert(
      wsParamName === 'wsId',
      `V2-P2d-ĐỐI-SỐ-name · tham số 3 tên 'wsId' (got '${wsParamName}')`,
    );

    // Identifier truyền vào `workspaceId:` trong Membership.findUnique — regex
    // đòi identifier TRẦN + sau đó là `,` hoặc `}`. Chặn expression như
    // `sessionWsId ?? wsId` (sau `sessionWsId` là ` ?` — không match `[,}]`).
    const membershipArgMatch = forWsBody.match(
      /workspaceId\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]/,
    );
    assert(
      !!membershipArgMatch,
      "V2-P2d-ĐỐI-SỐ-membership · `workspaceId: <identifier trần>` trong Membership.findUnique (chặn expression 'X ?? Y' của đột biến ⑧)",
    );
    const membershipArg = membershipArgMatch ? membershipArgMatch[1] : '';
    assert(
      membershipArg === wsParamName,
      `V2-P2d-ĐỐI-SỐ-link-membership 🟥 · workspaceId: '${membershipArg}' phải TRÙNG tham số hàm '${wsParamName}' (đột biến ⑧ D172 bị chặn tại đây)`,
    );

    // Arg 2 của computeEffectivePermissions — cũng identifier trần.
    // Regex `[^,()]+` cho arg 1 (session · không chứa `,` hay ngoặc), rồi
    // `,` + whitespace + identifier arg 2 + `,`.
    const computeCallMatch = forWsBody.match(
      /computeEffectivePermissions\s*\(\s*[^,()]+,\s*([A-Za-z_$][\w$]*)\s*,/,
    );
    assert(
      !!computeCallMatch,
      'V2-P2d-ĐỐI-SỐ-compute-sig · computeEffectivePermissions(session, <identifier>, ...) — arg 2 identifier trần',
    );
    const computeArg = computeCallMatch ? computeCallMatch[1] : '';
    assert(
      computeArg === wsParamName,
      `V2-P2d-ĐỐI-SỐ-link-compute 🟥 · computeEffectivePermissions arg 2 = '${computeArg}' phải TRÙNG tham số hàm '${wsParamName}' — chống đột biến trục ngược (compute lệch wsId)`,
    );

    // Mệnh đề TRUNG TÂM — đóng vòng khoá: identifier ở Membership lookup
    // TRÙNG identifier ở Compute. Đột biến ⑧ vỡ vòng: Membership dùng
    // `sessionWsId ?? wsId` (fail-safe-membership sai ws), Compute vẫn `wsId`
    // — lỗ D171.
    assert(
      membershipArg === computeArg,
      `V2-P2d-ĐỐI-SỐ-link-both 🟥 · Membership lookup wsId ('${membershipArg}') và Compute wsId ('${computeArg}') PHẢI trùng — D172 mệnh đề trung tâm "kiểm Membership ở ĐÚNG workspace mà sau đó tra quyền"`,
    );
  }

  // P2e · Cả 3 cửa đều wrap cache(...) — dedupe intra-request (D163 vé 6)
  const cacheWraps = (src.match(/=\s*cache\(\s*async/g) || []).length;
  assert(cacheWraps >= 3, `V2-P2e · ≥3 cửa wrap cache() (found ${cacheWraps})`);

  // P2f · SYSTEM bypass sớm trong hasPermission (return true trước fetch)
  const hpBody = extractBlockAfter(
    src,
    /export\s+const\s+hasPermission\s*=\s*cache\(\s*async\s*\([^)]*\)\s*:\s*[^{]*/,
  );
  assert(!!hpBody, 'V2-P2f-body · trích được thân hasPermission');
  if (hpBody) {
    const idxSys = hpBody.search(/if\s*\(\s*session\.isSystem\s*\)\s*return\s+true/);
    const idxGet = hpBody.search(/getEffectiveRole/);
    assert(
      idxSys >= 0 && (idxGet < 0 || idxSys < idxGet),
      'V2-P2f-order · SYSTEM bypass return true TRƯỚC getEffectiveRole',
    );
  }

  // P2g · fail-safe `if (!wsId) return false` — KHÔNG có `return true` cho !wsId
  if (hpBody) {
    assert(
      /if\s*\(\s*!wsId\s*\)\s*return\s+false/.test(hpBody),
      'V2-P2g-fail-safe · hasPermission: `if (!wsId) return false`',
    );
    assert(
      !/if\s*\(\s*!wsId\s*\)\s*return\s+true/.test(hpBody),
      'V2-P2g-noleak · KHÔNG có `if (!wsId) return true` (chống "thấy tất cả" khi thiếu ws)',
    );
  }

  // P2h · getGrantedPermissions signature (session) — KHÔNG wsId
  const ggpSig = src.match(
    /export\s+const\s+getGrantedPermissions\s*=\s*cache\(\s*async\s*\(([^)]*)\)/,
  );
  assert(!!ggpSig, 'V2-P2h-sig · getGrantedPermissions export');
  if (ggpSig) {
    assert(
      /session/.test(ggpSig[1]) && !/wsId/.test(ggpSig[1]),
      'V2-P2h-nowsid · getGrantedPermissions(session) không nhận wsId (khớp cửa 1)',
    );
  }

  // ── V2-P2i-BẤT-BIẾN 🟥 · KHOÁ CẢ MIỀN (FIX-2 · D173) ──────────────
  // Mệnh đề TRẢI BA CHẶNG: wsId đi hasPermForWs → compute → loadGrantedRows
  // → prisma.permission.findMany. FIX-1 khoá chặng 1 (liên kết đối số hàm);
  // MASTER đột biến ⑨ (bỏ workspaceId khỏi loadGrantedRows.where) xuyên
  // thủng chặng cuối — CẢ HAI CỬA nhiễm leak chéo tenant (§3.3).
  //
  // Khoá BẤT BIẾN CẢ MIỀN (E15 · chống cả HỌ đột biến, không đuổi chặng):
  //   Mọi lời gọi prisma.<permission|membership>.<method>(...) trong
  //   server.ts phải có `workspaceId` trong WHERE clause.
  //
  // Chống XANH RỖNG (E13): assertion count ≥1 — regex miss ⇒ ĐỎ, không
  // "chứng minh rỗng".
  //
  // membership áp cùng bất biến vì chi phí = 0 dòng thêm (regex đã bao
  // cả 2 model · D173 gợi ý). Chặng cuối của hasPermissionForWorkspace
  // (`prisma.membership.findUnique`) đã có `userId_workspaceId` compound
  // key — chuỗi `workspaceId` khớp regex.
  {
    const methods =
      'findMany|findUnique|findFirst|findFirstOrThrow|findUniqueOrThrow|' +
      'create|createMany|update|updateMany|upsert|delete|deleteMany|' +
      'count|aggregate|groupBy';
    const callRe = new RegExp(
      `prisma\\.(permission|membership)\\.(${methods})\\s*\\(`,
      'g',
    );
    const calls = [];
    let m;
    while ((m = callRe.exec(src)) !== null) {
      // Brace/paren-match từ '(' kế tiếp
      let i = m.index + m[0].length;
      let parenDepth = 1;
      const start = i;
      while (i < src.length && parenDepth > 0) {
        const ch = src[i];
        if (ch === '(') parenDepth++;
        else if (ch === ')') parenDepth--;
        i++;
      }
      const argText = src.slice(start, i - 1);
      calls.push({ model: m[1], method: m[2], args: argText });
    }

    // Chống XANH RỖNG (E13 · đột biến ② của MASTER): regex miss ⇒ count=0 ⇒ ĐỎ
    assert(
      calls.length >= 1,
      `V2-P2i-BẤT-BIẾN-count 🟥 · ≥1 lời gọi prisma.<permission|membership>.<method> trong server.ts (found ${calls.length}) — chống xanh rỗng E13`,
    );

    // Brace-match trích WHERE block (chặn bypass `select: { workspaceId }`)
    function extractWhereBlock(argText) {
      const idx = argText.search(/\bwhere\s*:\s*\{/);
      if (idx < 0) return null;
      const braceOpen = argText.indexOf('{', idx);
      let depth = 1;
      let j = braceOpen + 1;
      while (j < argText.length && depth > 0) {
        const ch = argText[j];
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
        j++;
      }
      return argText.slice(braceOpen, j);
    }

    for (const c of calls) {
      const whereBlock = extractWhereBlock(c.args);
      assert(
        !!whereBlock,
        `V2-P2i-BẤT-BIẾN-where · prisma.${c.model}.${c.method} PHẢI có 'where' clause`,
      );
      if (whereBlock) {
        // Regex \bworkspaceId\b bao cả (a) key trực tiếp `workspaceId:` và
        // (b) compound `userId_workspaceId: { …, workspaceId: … }`.
        // Đột biến ⑨ MASTER (loadGrantedRows: `where: { userId }`) không
        // chứa `workspaceId` ở đâu trong whereBlock → ĐỎ.
        assert(
          /\bworkspaceId\b/.test(whereBlock),
          `V2-P2i-BẤT-BIẾN-ws 🟥 · prisma.${c.model}.${c.method} PHẢI có workspaceId trong WHERE (§3.3 chống leak chéo tenant · đột biến ⑨ D173)`,
        );

        // ── P2i-BẤT-BIẾN-ws-real 🟥 · FIX-3 · D174 · CA CUỐI TRỤC REGEX ─
        // Đột biến ⑩ MASTER: `where: { workspaceId: undefined, userId }` —
        // Prisma coi `undefined` = BỎ filter (idiom chuẩn) ⇒ lỗ ⑨ quay lại
        // y hệt, nhưng chữ `workspaceId` VẪN nằm trong WHERE nên guard `ws`
        // xanh. Siết: `workspaceId:` KHÔNG được theo bởi literal `undefined`
        // hoặc `null` — value phải là identifier có ràng buộc thật.
        //
        // Chống đỏ oan compound key `userId_workspaceId: { userId, workspaceId: wsId }`
        // — value là identifier `wsId`, không match `(undefined|null)`.
        //
        // 🟥 TUYÊN BỐ TRẦN (D174): sau ca này, `tsc` chặn ca "biến runtime
        // undefined" (`wsId: number` không nhận undefined). Bất biến TĨNH
        // HOÀN TẤT. Ca thứ 5 xuất hiện ⇒ DỪNG, khai landmine (luật 8f/8d ·
        // E32) — CẤM chồng regex vô hạn.
        const nullishMatch = whereBlock.match(/\bworkspaceId\s*:\s*(undefined|null)\b/);
        assert(
          !nullishMatch,
          `V2-P2i-BẤT-BIẾN-ws-real 🟥 · prisma.${c.model}.${c.method}: workspaceId KHÔNG được là '${nullishMatch?.[1] ?? ''}' (Prisma coi = BỎ filter · leak chéo tenant · đột biến ⑩ D174)`,
        );
      }
    }
  }
}

// ══ V3 · defaults.ts — dữ liệu ══════════════════════════════════════════
{
  const src = readFileSync(DEFAULTS_PATH, 'utf8');

  // P3a · Record<Role, ...> có 3 key STAFF/LEADER/FOUNDER
  const rec = src.match(
    /ROLE_DEFAULT_GRANTS\s*:\s*Record<Role,[^>]*>\s*=\s*\{([\s\S]*?)\};/,
  );
  assert(!!rec, 'V3-P3a-sig · ROLE_DEFAULT_GRANTS: Record<Role, …>');
  if (rec) {
    const bodyStr = rec[1];
    assert(
      /\bSTAFF\s*:/.test(bodyStr) &&
        /\bLEADER\s*:/.test(bodyStr) &&
        /\bFOUNDER\s*:/.test(bodyStr),
      'V3-P3a-keys · 3 key STAFF · LEADER · FOUNDER (K11)',
    );

    // P3d · KHÔNG có key SYSTEM (SYSTEM là bypass, không hàng dữ liệu)
    assert(
      !/\bSYSTEM\s*:/.test(bodyStr),
      'V3-P3d · KHÔNG có key SYSTEM (§2.3 luật ÂM · bypass trong V2, không data)',
    );
  }

  // §HF-GRANT-MODEL · V7(b) · ĐỔI HÀNH VI CÓ CHỦ ĐÍCH theo D184 (Jason chốt 22/08):
  // STAFF nay có 5 seed ô (perCid · totalBonus · totalAds · totalPay · create_offer).
  // ⑤⑥ kiểm VẮNG MẶT của `commission_entry` (D184 điểm 2 · hoãn tới §DATA-*)
  // và `edit_offer` (D184 điểm 3 · Leader tick thêm khi cần).
  const staffBlock = src.match(
    /STAFF_DEFAULTS\s*:\s*readonly[^=]*=\s*\[([\s\S]*?)\]\s*as\s+const/,
  );
  assert(!!staffBlock, 'V3-P3b-block 🟥 · STAFF_DEFAULTS mảng literal (D184 · 5 ô)');
  if (staffBlock) {
    const staffKeys = [...staffBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
    assert(
      staffKeys.length === 5,
      `V3-P3b-count 🟥 · STAFF_DEFAULTS = 5 ô (D184 · Jason chốt 22/08) — got ${staffKeys.length}`,
    );
    const staffSet = new Set(staffKeys);
    const expectedStaff = ['perCid', 'totalBonus', 'totalAds', 'totalPay', 'create_offer'];
    for (const k of expectedStaff) {
      assert(staffSet.has(k), `V3-P3b-key · STAFF_DEFAULTS chứa '${k}' (D184)`);
    }
    // Ca ⑤⑥ · kiểm VẮNG MẶT (kiểm chống khôi phục vô tình)
    assert(
      !staffSet.has('commission_entry'),
      'V3-P3b-no-commission-entry 🟥 · STAFF_DEFAULTS KHÔNG có `commission_entry` (D184 điểm 2 · hoãn tới §DATA-*)',
    );
    assert(
      !staffSet.has('edit_offer'),
      'V3-P3b-no-edit-offer 🟥 · STAFF_DEFAULTS KHÔNG có `edit_offer` (D184 điểm 3 · Leader tick thêm)',
    );
  }

  // P3c · FOUNDER default chứa 'tools_menu' (D67 · D71)
  const founderBlock = src.match(
    /FOUNDER_DEFAULTS\s*:\s*readonly[^=]*=\s*\[([\s\S]*?)\]\s*as\s+const/,
  );
  assert(!!founderBlock, 'V3-P3c-block · FOUNDER_DEFAULTS mảng literal');
  if (founderBlock) {
    assert(
      /['"]tools_menu['"]/.test(founderBlock[1]),
      'V3-P3c-tools_menu · FOUNDER default có tools_menu (D67·D71)',
    );
    const founderKeys = [...founderBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map(
      (m) => m[1],
    );
    assert(
      founderKeys.length === 21,
      `V3-P3c-full · FOUNDER default = 21 quyền (D67 "FOUNDER LUÔN THẤY 6 công cụ" · D45 toàn quyền) — got ${founderKeys.length}`,
    );
  }
}

// ══ V4 · API route.ts — GET/POST/DELETE + delegation ═══════════════════
{
  const src = readFileSync(API_ROUTE_PATH, 'utf8');

  // P4a · Cả 3 handler dùng checkApiRole('LEADER')
  const handlers = ['GET', 'POST', 'DELETE'];
  for (const h of handlers) {
    const body = extractBlockAfter(
      src,
      new RegExp(`export\\s+async\\s+function\\s+${h}\\s*\\(`),
    );
    assert(!!body, `V4-P4a-${h} · handler ${h} tồn tại`);
    if (body) {
      assert(
        /checkApiRole\(\s*['"]LEADER['"]\s*\)/.test(body),
        `V4-P4a-${h}-gate · ${h} dùng checkApiRole('LEADER') (§2.3 helper cưỡng chế)`,
      );
      // CẤM inline `hasWsRole` / `evaluateWsRole` (K14z-β/γ vừa dọn)
      assert(
        !/hasWsRole\(|evaluateWsRole\(/.test(body),
        `V4-P4a-${h}-noInline · ${h} KHÔNG viết inline hasWsRole/evaluateWsRole`,
      );
    }
  }

  // P4b · POST — hasPermission TRƯỚC prisma.permission.upsert (thứ tự · luật 8f)
  const postBody = extractBlockAfter(
    src,
    /export\s+async\s+function\s+POST\s*\(/,
  );
  if (postBody) {
    const idxHasPerm = postBody.search(/await\s+hasPermission\s*\(\s*session\s*,\s*permKey\s*\)/);
    const idxUpsert = postBody.search(/prisma\.permission\.upsert/);
    assert(
      idxHasPerm >= 0 && idxUpsert >= 0 && idxHasPerm < idxUpsert,
      'V4-P4b · POST: hasPermission TRƯỚC prisma.permission.upsert (delegation ngăn ghi)',
    );

    // P4c · parseTargetInput (chứa isPermissionKey) TRƯỚC upsert.
    // Refactor: 5 dup blocks nội file (POST/DELETE validation) gom vào helper
    // `parseTargetInput` — script pandora-baseline chỉ dẫn "sửa code cho hết
    // trước, hoặc mở D-decision" khi thêm mục ngoài baseline. Chọn sửa code
    // (KISS · giữ mệnh đề thứ tự: parseTargetInput TRƯỚC hasPermission TRƯỚC
    // upsert). Helper thân KHÓA riêng ở P4c-helper.
    const idxParse = postBody.search(/parseTargetInput\s*\(/);
    assert(
      idxParse >= 0 && idxParse < idxUpsert,
      'V4-P4c · POST: parseTargetInput TRƯỚC upsert (validate input · thứ tự)',
    );
    // parseTargetInput CHỨA isPermissionKey — đọc helper thân
    const parseBody = extractBlockAfter(src, /function\s+parseTargetInput\s*\([^)]*\)\s*:\s*[^{]*/);
    assert(
      !!parseBody && /isPermissionKey\s*\(\s*permKey\s*\)/.test(parseBody),
      'V4-P4c-helper · parseTargetInput chứa isPermissionKey(permKey) (registry là nguồn duy nhất)',
    );

    // P4d · grantedBy = session.sub (KHÔNG body)
    assert(
      /grantedBy\s*:\s*session\.sub/.test(postBody),
      'V4-P4d-session · POST: grantedBy: session.sub (từ PHIÊN)',
    );
    assert(
      !/grantedBy\s*:\s*body/.test(postBody),
      'V4-P4d-nobody · POST: KHÔNG grantedBy từ body',
    );

    // P4f · CẤM body.workspaceId — wsId từ getEffectiveRole
    assert(
      !/body\?\.workspaceId|body\.workspaceId/.test(postBody),
      'V4-P4f · POST: KHÔNG đọc body.workspaceId (§2.3 luật ÂM · từ phiên)',
    );
    assert(
      /getEffectiveRole\s*\(\s*session\s*\)/.test(postBody),
      'V4-P4f-ws · POST: wsId phân giải qua getEffectiveRole(session)',
    );
  }

  // P4e · DELETE cùng luật delegation
  const delBody = extractBlockAfter(
    src,
    /export\s+async\s+function\s+DELETE\s*\(/,
  );
  if (delBody) {
    const idxHasPerm = delBody.search(/await\s+hasPermission\s*\(\s*session\s*,\s*permKey\s*\)/);
    const idxDelete = delBody.search(/prisma\.permission\.deleteMany/);
    assert(
      idxHasPerm >= 0 && idxDelete >= 0 && idxHasPerm < idxDelete,
      'V4-P4e · DELETE: hasPermission TRƯỚC prisma.permission.deleteMany',
    );
    assert(
      !/(url|params)\.searchParams.*workspaceId|body\.workspaceId/.test(delBody),
      'V4-P4e-noqueryws · DELETE: KHÔNG đọc workspaceId từ query/body',
    );
  }

  // ── V4-HF-DELEG-LADDER 🟥 · D180 · D179/L36 · §3.3 · D181 ────────────
  // Sàn cú pháp cho §HF-DELEG-LADDER trong CÙNG FILE guard route.ts (D176):
  // ba mệnh đề — (a) import canDelegateToRole · (b) helper `checkTargetLadder`
  // gói targetMembership+ladder+select role+reason · (c) POST/DELETE gọi
  // helper TRƯỚC upsert/deleteMany. Helper gộp POST/DELETE để tránh dup nội
  // file (khuôn `parseTargetInput` gom 5 dup K6-β1 · atlas duplicateBlocks).
  //
  //   Mệnh đề                                                Đột biến ĐỎ
  //   ─────────────────────────────────────────────────      ─────────────────
  //   POST checkTargetLadder TRƯỚC upsert (thứ tự)           đảo helper↔upsert
  //   DELETE checkTargetLadder TRƯỚC deleteMany (thứ tự)     đảo helper↔delete
  //   Helper body có findUnique + role:true + canDeleg      xoá 1 trong 3
  //   Helper body có reason='ladder-scope'                   xoá reason
  //   route.ts có import canDelegateToRole từ delegation.mjs  xoá import
  //
  // Test HÀNH VI của HÀM canDelegateToRole ở file riêng
  // `tests/kt-hf-deleg-ladder.test.mjs` (khuôn D176 · tách hành-vi ↔ cú-pháp).
  {
    // ── DƯƠNG · route.ts import canDelegateToRole ──────────────────────
    // E13 chống XANH RỖNG: xoá import ⇒ đỏ ở đây (không phải TypeError runtime).
    assert(
      /import\s+\{\s*canDelegateToRole\s*\}\s+from\s+['"]@\/lib\/permissions\/delegation\.mjs['"]/.test(src),
      'V4-HF-LADDER-import · route.ts import canDelegateToRole từ @/lib/permissions/delegation.mjs (§HF-DELEG-LADDER)',
    );
  }

  // ── HELPER · checkTargetLadder gộp targetMembership + canDelegateToRole ──
  {
    // Khuôn `parseTargetInput`: async function trả `LadderCheck` gói ok/resp.
    // Trích thân helper (async function). Regex nới thoáng: chấp `async function`
    // hoặc bên trong nếu tên đổi.
    const helperBody = extractBlockAfter(
      src,
      /async\s+function\s+checkTargetLadder\s*\([^)]*\)\s*:\s*[^{]*/,
    );
    assert(
      !!helperBody,
      'V4-HF-LADDER-helper-body · route.ts có định nghĩa async function checkTargetLadder(...) (§HF · gộp POST/DELETE)',
    );
    if (helperBody) {
      // (V) DƯƠNG · helper đọc `prisma.membership.findUnique` với `select.role: true`
      assert(
        /prisma\.membership\.findUnique\s*\(/.test(helperBody),
        'V4-HF-LADDER-helper-findUnique 🟥 · checkTargetLadder body có prisma.membership.findUnique (đọc bậc target · D180)',
      );
      assert(
        /select\s*:\s*\{[^}]*\brole\s*:\s*true\b/.test(helperBody),
        'V4-HF-LADDER-helper-select-role · checkTargetLadder select có `role: true` (D180 · đọc bậc target)',
      );

      // (V) DƯƠNG · helper gọi canDelegateToRole với SYSTEM branch
      assert(
        /canDelegateToRole\s*\(/.test(helperBody),
        'V4-HF-LADDER-helper-canDeleg 🟥 · checkTargetLadder body gọi canDelegateToRole (D180 · một luật một chỗ · D169)',
      );
      // SYSTEM bypass đi QUA hàm (D181 · phương án ii · ROLE_RANK.SYSTEM=9)
      assert(
        /session\.isSystem\s*\?\s*['"]SYSTEM['"]/.test(helperBody),
        'V4-HF-LADDER-helper-system-branch · checkTargetLadder: `session.isSystem ? "SYSTEM" : ...` (D181 phương án ii · một luật một chỗ)',
      );

      // (V) DƯƠNG · helper trả reason 'ladder-scope' (máy đọc được)
      assert(
        /reason\s*:\s*['"]ladder-scope['"]/.test(helperBody),
        'V4-HF-LADDER-helper-reason · checkTargetLadder: 403 kèm `reason: "ladder-scope"` (máy đọc được · D180)',
      );

      // THỨ TỰ (luật 8f · trong THÂN HELPER) · findUnique TRƯỚC canDelegateToRole
      const idxTM = helperBody.search(/prisma\.membership\.findUnique\s*\(/);
      const idxCanDeleg = helperBody.search(/canDelegateToRole\s*\(/);
      assert(
        idxTM >= 0 && idxCanDeleg >= 0 && idxTM < idxCanDeleg,
        'V4-HF-LADDER-helper-fetch-order · checkTargetLadder: findUnique TRƯỚC canDelegateToRole (đọc bậc rồi mới kiểm)',
      );
    }
  }

  // ── POST · thứ tự checkTargetLadder TRƯỚC upsert ───────────────────────
  {
    const postBodyHF = extractBlockAfter(
      src,
      /export\s+async\s+function\s+POST\s*\(/,
    );
    assert(
      !!postBodyHF,
      'V4-HF-LADDER-POST-body · trích được thân POST (chống XANH RỖNG E13)',
    );
    if (postBodyHF) {
      // THỨ TỰ · checkTargetLadder(...) TRƯỚC upsert (luật 8f · so vị trí).
      // Đột biến đảo helper↔upsert ⇒ đỏ đúng.
      const idxLadder = postBodyHF.search(/checkTargetLadder\s*\(/);
      const idxUpsert = postBodyHF.search(/prisma\.permission\.upsert/);
      assert(
        idxLadder >= 0 && idxUpsert >= 0 && idxLadder < idxUpsert,
        'V4-HF-LADDER-POST-order 🟥 · POST: checkTargetLadder(...) TRƯỚC prisma.permission.upsert (mệnh đề THỨ TỰ · D180 · luật 8f)',
      );
    }
  }

  // ── DELETE · thứ tự checkTargetLadder TRƯỚC deleteMany ─────────────────
  {
    const delBodyHF = extractBlockAfter(
      src,
      /export\s+async\s+function\s+DELETE\s*\(/,
    );
    assert(
      !!delBodyHF,
      'V4-HF-LADDER-DELETE-body · trích được thân DELETE (chống XANH RỖNG E13)',
    );
    if (delBodyHF) {
      // THỨ TỰ · checkTargetLadder(...) TRƯỚC deleteMany (đối xứng POST).
      // Đột biến đảo helper↔delete ⇒ đỏ đúng.
      const idxLadder = delBodyHF.search(/checkTargetLadder\s*\(/);
      const idxDelete = delBodyHF.search(/prisma\.permission\.deleteMany/);
      assert(
        idxLadder >= 0 && idxDelete >= 0 && idxLadder < idxDelete,
        'V4-HF-LADDER-DELETE-order 🟥 · DELETE: checkTargetLadder(...) TRƯỚC prisma.permission.deleteMany (mệnh đề THỨ TỰ · D180 · luật 8f)',
      );
    }
  }

  // ── V4-HF-LADDER-CONSUME 🟥🟥 · FIX-1 D182 · KHOÁ TIÊU THỤ KẾT QUẢ ────
  //
  // Ca gốc D182: đột biến ⑬ MASTER — giữ nguyên lời gọi + thứ tự, chỉ bỏ
  // dùng kết quả (`void ladder`) ⇒ tsc 0 + kt-k6b1 89 pass 0 fail ⇒ lỗ D180
  // sống lại. Guard hiện có (import + thứ tự + helper body) đều XANH dưới ⑬
  // vì không ai canh khoảng giữa "có gọi" và "kết quả có tác dụng".
  //
  // Đây là D177 lặp lần 2 cùng miền (D177 = gọi redact nhưng response raw ·
  // D182 = gọi checkTargetLadder nhưng bỏ kết quả). Cơ chế mới D182: mỗi
  // assertion khoá "có gọi hàm gác X" PHẢI kèm assertion khoá "kết quả X
  // được TIÊU THỤ" — có return/throw/rẽ luồng phụ thuộc giá trị trả về,
  // trong cùng thân hàm, trước hành động ghi.
  //
  // MASTER phán phạm vi (bản mới prompt FIX-1):
  //   (a) V4-GET-CALLS-REDACT ĐỦ — argument binding là tiêu thụ mạnh hơn
  //       rẽ luồng (giá trị trả về CHÍNH LÀ output gửi ra ngoài).
  //   (b) 🟥 P4b/P4e (hasPermission) LỖ THẬT CÙNG LOẠI — thêm 2 assertion.
  //   (c) V4-HF-LADDER-helper-* KHÔNG cần — canDelegateToRole gọi thẳng
  //       trong if(...), không có biến trung gian.
  //
  // ⇒ Phạm vi = 4 assertion: checkTargetLadder consume × 2 + hasPermission
  // consume × 2. Khuôn kiểm (D182 nguyên văn):
  //   1. Trích thân handler (extractBlockAfter · khuôn P2i)
  //   2. Lấy định danh nhận kết quả: `const <id> = await <FUNC>(...)`
  //   3. Assert có biểu thức đọc <id> dẫn tới return, TRƯỚC action ghi
  //   4. E13 chống XANH RỖNG: không trích thân/lời gọi ⇒ ĐỎ

  // Helper · assert CONSUME kết quả hàm gác trong CÙNG thân handler (D182).
  // Mỗi cửa gác = **1 assertion tổng hợp** (không nở 3-4 sub) — MASTER prompt
  // phạm vi rõ = *"2 assertion (POST/DELETE) checkTargetLadder + 2 hasPermission"*
  // (DoD #2/#3/#3b · 4 assertion). E13 chống XANH RỖNG được đảm bảo bởi:
  // (1) `-body` assertion đứng ngoài, (2) `assert.ok(callMatch)` nội hàm.
  //
  // `funcName` = tên hàm gác (`checkTargetLadder` | `hasPermission`)
  // `writeRe`  = regex action ghi TRƯỚC (upsert | deleteMany)
  // `readShape` = 'ok' (LadderCheck `!<id>.ok`) | 'bool' (`!<id>`)
  // Trả về `{ ok, reason }` — caller assert 1 dòng với message ghi rõ đột biến.
  function checkConsume(handlerBody, funcName, writeRe, readShape) {
    const callRe = new RegExp(`const\\s+(\\w+)\\s*=\\s*await\\s+${funcName}\\s*\\(`);
    const callMatch = handlerBody.match(callRe);
    if (!callMatch) return { ok: false, reason: `KHÔNG trích được \`const <id> = await ${funcName}(...)\`` };

    const idName = callMatch[1];
    const escId = idName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Chấp `if (!<id>...)` và biến thể `if (<id>[.ok] === false)` — khoá
    // KẾT QUẢ (đọc <id> rồi return sớm), không khoá CÁCH LÀM (E15/E17).
    const readShapeRe = readShape === 'ok'
      ? new RegExp(`if\\s*\\(\\s*!${escId}\\.ok\\s*\\)|if\\s*\\(\\s*${escId}\\.ok\\s*===\\s*false\\s*\\)`)
      : new RegExp(`if\\s*\\(\\s*!${escId}\\s*\\)|if\\s*\\(\\s*${escId}\\s*===\\s*false\\s*\\)`);

    const readMatch = readShapeRe.exec(handlerBody);
    if (!readMatch) return { ok: false, reason: `KHÔNG có \`if (!${idName}${readShape === 'ok' ? '.ok' : ''}) ...\` — kết quả ${funcName} bị bỏ (đột biến ⑬ \`void ${idName}\`)` };

    // `return` phải xuất hiện trong nhánh (sau `if`, TRƯỚC action ghi).
    const afterRead = handlerBody.slice(readMatch.index);
    const retInBranch = afterRead.search(/\breturn\b/);
    const idxWriteInAfter = afterRead.search(writeRe);
    if (retInBranch < 0 || (idxWriteInAfter >= 0 && retInBranch >= idxWriteInAfter)) {
      return { ok: false, reason: `nhánh \`if (!${idName}...)\` KHÔNG có \`return\` TRƯỚC action ghi (đột biến: xoá return sau if)` };
    }

    // THỨ TỰ tổng thể: `if` đọc <id> phải TRƯỚC action ghi.
    const idxWrite = handlerBody.search(writeRe);
    if (idxWrite >= 0 && readMatch.index >= idxWrite) {
      return { ok: false, reason: `\`if (!${idName}...)\` NẰM SAU action ghi (đột biến: đặt if xuống dưới upsert/deleteMany)` };
    }

    return { ok: true, reason: `consume qua \`if (!${idName}${readShape === 'ok' ? '.ok' : ''})...return\` TRƯỚC ${writeRe.source}` };
  }

  // ── POST · CONSUME `checkTargetLadder` + `hasPermission` (DoD #2 + #3b) ─
  {
    const postBodyC = extractBlockAfter(
      src,
      /export\s+async\s+function\s+POST\s*\(/,
    );
    assert(
      !!postBodyC,
      'V4-HF-LADDER-CONSUME-POST-body · trích được thân POST (chống XANH RỖNG E13 · D182)',
    );
    if (postBodyC) {
      // DoD #2 · checkTargetLadder consume ở POST — 1 assertion tổng hợp
      // (call + if !<id>.ok + return + THỨ TỰ trước upsert). Đột biến ①:
      // `void ladder;` (bỏ `if (!ladder.ok) return ladder.resp`) ⇒ ĐỎ.
      const postLadder = checkConsume(
        postBodyC,
        'checkTargetLadder',
        /prisma\.permission\.upsert/,
        'ok',
      );
      assert(
        postLadder.ok,
        `V4-HF-LADDER-CONSUME-POST-ladder 🟥 · POST TIÊU THỤ kết quả checkTargetLadder (D182 · đột biến ① \`void ladder\` phải ĐỎ) — ${postLadder.reason}`,
      );

      // DoD #3b · hasPermission consume ở POST (MASTER phán (b) — P4b LỖ THẬT
      // cùng loại D177/D182: bỏ `if (!canDelegate) return 403` ⇒ mọi người
      // cấp được mọi quyền · nặng hơn D180). Đột biến ③: `void canDelegate;`.
      const postHasPerm = checkConsume(
        postBodyC,
        'hasPermission',
        /prisma\.permission\.upsert/,
        'bool',
      );
      assert(
        postHasPerm.ok,
        `V4-HF-LADDER-CONSUME-POST-hasPerm 🟥 · POST TIÊU THỤ kết quả hasPermission (D182 · MASTER phán (b) · đột biến ③ \`void canDelegate\` phải ĐỎ) — ${postHasPerm.reason}`,
      );
    }
  }

  // ── DELETE · CONSUME `checkTargetLadder` + `hasPermission` (DoD #3 + #3b) ─
  {
    const delBodyC = extractBlockAfter(
      src,
      /export\s+async\s+function\s+DELETE\s*\(/,
    );
    assert(
      !!delBodyC,
      'V4-HF-LADDER-CONSUME-DELETE-body · trích được thân DELETE (chống XANH RỖNG E13 · D182)',
    );
    if (delBodyC) {
      // DoD #3 · checkTargetLadder consume ở DELETE (đối xứng POST · đột biến ②)
      const delLadder = checkConsume(
        delBodyC,
        'checkTargetLadder',
        /prisma\.permission\.deleteMany/,
        'ok',
      );
      assert(
        delLadder.ok,
        `V4-HF-LADDER-CONSUME-DELETE-ladder 🟥 · DELETE TIÊU THỤ kết quả checkTargetLadder (D182 · đột biến ② \`void ladder\` phải ĐỎ) — ${delLadder.reason}`,
      );

      // DoD #3b · hasPermission consume ở DELETE (MASTER phán (b): P4e cùng loại · đột biến ④)
      const delHasPerm = checkConsume(
        delBodyC,
        'hasPermission',
        /prisma\.permission\.deleteMany/,
        'bool',
      );
      assert(
        delHasPerm.ok,
        `V4-HF-LADDER-CONSUME-DELETE-hasPerm 🟥 · DELETE TIÊU THỤ kết quả hasPermission (D182 · MASTER phán (b) · đột biến ④ \`void canDelegate\` phải ĐỎ) — ${delHasPerm.reason}`,
      );
    }
  }

  // ── V4-GET-CALLS-REDACT 🟥 · FIX-1 D176 · CỬA GET GỌI HÀM THUẦN redact ─
  // Mệnh đề β2a DoD #5: GET trả kết quả `redact(...)`, không `memberships.map`
  // — khoá LIÊN KẾT ĐỐI SỐ ở CỬA (route.ts), không ở hàm thuần (redact.mjs).
  //
  // MASTER đột biến ⑪ (bỏ hẳn redact khỏi GET, trả memberships.map + PERMISSIONS_ALL):
  // kt-k6b2a-redact 26/0 xanh (test redact.mjs, không đụng route.ts), kt-k6b1
  // hiện tại (trước FIX-1) 70/0 xanh — LỖ D62/D75 sống nguyên vì không guard
  // nào ở CỬA khoá liên kết GET↔redact. D176 cơ chế: bằng chứng cùng LOẠI +
  // cùng FILE với mệnh đề — assertion phải ở đây (kt-k6b1-permissions guard
  // cú pháp cho route.ts), không ở kt-k6b2a-redact (thuần hành vi cho redact).
  //
  // Khuôn P2i-BẤT-BIẾN (β1-FIX-2 · brace-match extract + regex trong thân):
  {
    // ── Trích thân GET (brace-match). E13 chống XANH RỖNG: trích fail ⇒ ĐỎ.
    const getBody = extractBlockAfter(
      src,
      /export\s+async\s+function\s+GET\s*\(/,
    );
    assert(
      !!getBody,
      'V4-GET-CALLS-REDACT-body · trích được thân GET (chống XANH RỖNG E13)',
    );

    if (getBody) {
      // ── Tên định danh kết quả `redact(...)` (thường 'redacted'). Regex chấp
      // nhận biến thể `const <id> = redact(...)` hoặc `const <id> = await redact(...)`.
      // E13 chống XANH RỖNG lần 2: 0 lời gọi `redact(` ⇒ ĐỎ.
      const redactCallMatch = getBody.match(
        /const\s+(\w+)\s*=\s*(?:await\s+)?redact\s*\(/,
      );
      assert(
        !!redactCallMatch,
        'V4-GET-CALLS-REDACT-invoke 🟥 · thân GET PHẢI có `const <id> = redact(...)` (D175 · D176 chống đột biến ⑪)',
      );

      if (redactCallMatch) {
        const redactedId = redactCallMatch[1];

        // ── DƯƠNG · NextResponse.json trong thân GET PHẢI nhận `permKeys` VÀ
        // `members` từ CÙNG định danh `<redactedId>.permKeys` / `.members`.
        // Regex khớp cả 2 field trong cùng object literal.
        const permKeysRe = new RegExp(
          `permKeys\\s*:\\s*${redactedId}\\.permKeys\\b`,
        );
        const membersRe = new RegExp(
          `members\\s*:\\s*${redactedId}\\.members\\b`,
        );
        assert(
          permKeysRe.test(getBody),
          `V4-GET-CALLS-REDACT-permKeys 🟥 · GET NextResponse.json phải nhận \`permKeys: ${redactedId}.permKeys\` (liên kết đối số · D175 D62)`,
        );
        assert(
          membersRe.test(getBody),
          `V4-GET-CALLS-REDACT-members 🟥 · GET NextResponse.json phải nhận \`members: ${redactedId}.members\` (liên kết đối số · D175 D75)`,
        );

        // ── Trích block ARGUMENTS của `return NextResponse.json(...)` CUỐI GET
        // (paren-match). Đây là RESPONSE THẬT — regex ÂM chỉ áp đây, không
        // toàn thân GET (memberships.map trong INPUT của redact({...}) là HỢP LỆ).
        //
        // 🟥 FIX-2 D177: dùng `matchAll` lấy phần tử CUỐI, không `.match` (lấy đầu).
        // GET β2a có 2 `return NextResponse.json(`:
        //   ~L103 nhánh lỗi 400 (`no-workspace`) — KHÔNG phải response thật
        //   ~L164 response thật với `redacted.*` — cái này mới cần soi
        // Bản đầu FIX-1 dùng `.match` (single) ⇒ lấy L103 nhánh lỗi ⇒
        // 2 assertion ÂM (no-raw-map/no-raw-keys) không bao giờ đỏ được
        // = xanh vô nghĩa (E13). Đột biến ⑫ MASTER (GIỮ redact, response cuối
        // trả raw) lộ vấn đề: 2 DƯƠNG ĐỎ đúng nhưng 2 ÂM XANH oan.
        function extractResponseBlock(body) {
          const matches = [...body.matchAll(/return\s+NextResponse\.json\s*\(/g)];
          if (matches.length === 0) return null;
          const m = matches[matches.length - 1]; // 🟥 match CUỐI
          const start = m.index + m[0].length;
          let depth = 1;
          let j = start;
          while (j < body.length && depth > 0) {
            const ch = body[j];
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            j++;
          }
          return body.slice(start, j - 1);
        }
        const responseBlock = extractResponseBlock(getBody);
        assert(
          !!responseBlock,
          'V4-GET-CALLS-REDACT-response-block · trích được block `return NextResponse.json(...)` cuối GET (chống XANH RỖNG E13)',
        );

        if (responseBlock) {
          // ── ÂM · Response block KHÔNG được trả thẳng `memberships.map(`
          // (đột biến ⑪). Regex chặn `members: memberships.map(` và spread.
          assert(
            !/memberships\.map\s*\(/.test(responseBlock),
            'V4-GET-CALLS-REDACT-no-raw-map 🟥 · Response block KHÔNG được có `memberships.map(` — phải qua redact (D62/D75 vỡ nếu trả thẳng · đột biến ⑪)',
          );

          // ── ÂM 2 · KHÔNG được trải `permKeys: [...PERMISSIONS_ALL]` thẳng
          // (β1 shape cũ · trước β2a). Phải cắt qua redact.permKeys.
          assert(
            !/permKeys\s*:\s*\[\s*\.\.\.\s*PERMISSIONS_ALL\s*\]/.test(responseBlock),
            'V4-GET-CALLS-REDACT-no-raw-keys 🟥 · Response block KHÔNG được trả `permKeys: [...PERMISSIONS_ALL]` — D62 cắt qua redact.permKeys',
          );
        }
      }
    }
  }
}

// ══ §K6-β2b-1 · V3(b) · CÚ PHÁP cho V2 route.ts — viewAs chỉ hạ, không nâng ═
//
// D186 · §2.3 luật ÂM tối thượng · D172/D185 LIÊN KẾT ĐỐI SỐ · D182 TIÊU THỤ ·
// D176 bằng chứng cùng LOẠI + cùng FILE với mệnh đề.
//
// Ranh giới với V3(a): `tests/kt-k6b2b1-view-as.test.mjs` là test HÀNH VI cho
// hàm thuần `resolveViewAs`; khối này là test CÚ PHÁP cho `route.ts` — soi
// việc GET GỌI + TIÊU THỤ + LIÊN KẾT ĐỐI SỐ, và ÂM POST/DELETE không đọc
// `viewAs` (D176: mệnh đề về route.ts ⇒ bằng chứng ở đây, không ở view-as
// test — E13 chống XANH RỖNG lặp lại).
//
// ┌── BẢNG MỆNH ĐỀ (SÀN không TRẦN · luật 8f) ────────────────────────────
// │ V-①  · route.ts import resolveViewAs từ @/lib/permissions/view-as.mjs
// │ V-②  · GET có `const viewAsEffective = resolveViewAs(<callerId>, <rawId>)`
// │ V-③  · GET có `const <callerId> = ...isSystem ? 'SYSTEM' : ...` (callerRoleReal)
// │ V-④  · GET response NextResponse.json có field `callerRole: <callerId>`
// │ V-⑤  · GET response có field `viewAsEffective` (khai lại chính định danh)
// │ V-⑥  · TIÊU THỤ D182: `viewAsEffective` xuất hiện ở nhánh dùng `isSystemView`
// │        (`const isSystemView = viewAsEffective === 'SYSTEM'`) HOẶC ở roleView
// │        — grep count ≥ 2 (khai + dùng + response) trong thân GET
// │ V-⑦  · LIÊN KẾT ĐỐI SỐ D172/D185: redact({ caller: { role: roleView, ... } })
// │        — roleView derive TỪ viewAsEffective, KHÔNG từ callerRoleReal trực tiếp
// │ V-⑧  · ÂM POST: thân POST 0 lần `viewAs` (bất kể case) — viết theo vai THẬT
// │ V-⑨  · ÂM DELETE: thân DELETE 0 lần `viewAs` — đối xứng POST
// │
// │ 🟥 SÀN đột biến để MASTER chạy (nếu ai đó phá D186):
// │   ĐB-Ⓐ bỏ resolveViewAs, dùng thẳng `req.url.searchParams.get('viewAs')`
// │        ⇒ V-② ĐỎ (không có lời gọi resolveViewAs)
// │   ĐB-Ⓑ redact({ caller: { role: callerRoleReal, ... } }) — nhận vai THẬT
// │        thay kết quả viewAsEffective ⇒ V-⑦ ĐỎ (bỏ TIÊU THỤ)
// │   ĐB-Ⓒ POST body đọc `viewAs` (const viewAs = new URL(...).searchParams
// │        .get('viewAs')) ⇒ V-⑧ ĐỎ (viewAs chỉ áp cho ĐỌC · D186)
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có — V-①→⑨ đều có ĐB làm chính assertion
// │ đỏ (D176 · N mệnh đề ⇒ N đột biến).
// └──────────────────────────────────────────────────────────────────────
{
  const src = readFileSync(API_ROUTE_PATH, 'utf8');

  // V-① · import resolveViewAs
  assert(
    /import\s+\{\s*resolveViewAs\s*\}\s+from\s+['"]@\/lib\/permissions\/view-as\.mjs['"]/.test(src),
    'V-① 🟥 · route.ts import { resolveViewAs } from "@/lib/permissions/view-as.mjs" (D186 · sidecar khuôn delegation/redact)',
  );

  const getBody = extractBlockAfter(src, /export\s+async\s+function\s+GET\s*\(/);
  assert(!!getBody, 'V-BODY-GET · trích được thân GET (chống XANH RỖNG E13 · GET(req: Request))');

  if (getBody) {
    // V-② · resolveViewAs được GỌI trong GET, trả về định danh `<viewAsId>`
    // (thường 'viewAsEffective'). LIÊN KẾT ĐỐI SỐ (D172/D185): arg 1 = định
    // danh callerRoleReal (từ V-③), arg 2 = URL.searchParams.get('viewAs').
    const rvaCall = getBody.match(
      /const\s+([A-Za-z_$][\w$]*)\s*=\s*resolveViewAs\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*\)/,
    );
    assert(
      !!rvaCall,
      'V-② 🟥 · GET có `const <viewAsId> = resolveViewAs(<callerId>, <rawId>)` — identifier trần, chặn expression fallback (ĐB-Ⓐ bỏ resolveViewAs ⇒ ĐỎ)',
    );
    const viewAsId = rvaCall ? rvaCall[1] : '';
    const callerRealArg = rvaCall ? rvaCall[2] : '';

    // V-③ · callerRoleReal — định danh từ session.isSystem ternary. KHOÁ
    // §2.3 luật ÂM: callerRoleReal đến từ PHIÊN, không caller-supplied.
    // Regex bám `const <id> ...= session.isSystem ? 'SYSTEM' :`
    // (bỏ qua type annotation `: 'STAFF' | 'LEADER' | ...` phía trước).
    const callerRealDecl = getBody.match(
      /const\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=]+)?=\s*session\.isSystem\s*\?\s*['"]SYSTEM['"]\s*:/,
    );
    assert(
      !!callerRealDecl,
      'V-③ 🟥 · GET có `const <callerId> = session.isSystem ? "SYSTEM" : ...` (§2.3 · callerRoleReal TỪ PHIÊN)',
    );
    const callerRealId = callerRealDecl ? callerRealDecl[1] : '';

    // V-③b · resolveViewAs arg 1 PHẢI trùng callerRealId (LIÊN KẾT ĐỐI SỐ ·
    // D172/D185). Đột biến: nếu ai đó gọi `resolveViewAs('LEADER', ...)`
    // hằng thay biến ⇒ ĐỎ (không có identifier khai từ session).
    if (rvaCall && callerRealDecl) {
      assert(
        callerRealArg === callerRealId,
        `V-③b 🟥 · resolveViewAs arg1 PHẢI = định danh callerRoleReal ("${callerRealId}"), không hằng/biến khác (D172/D185 · LIÊN KẾT ĐỐI SỐ). Got "${callerRealArg}"`,
      );
    }

    // V-⑦ · TIÊU THỤ D182 + LIÊN KẾT ĐỐI SỐ D172/D185 · KHOÁ TRUNG TÂM D186
    // Cần: (a) redact({ caller: { role: <roleViewId>, ... } })
    //     (b) <roleViewId> derive TỪ viewAsEffective (KHÔNG từ callerRoleReal
    //         trực tiếp — nếu vậy thì mọi request đều thấy vai thật, viewAs
    //         vô nghĩa · D186 vỡ).
    //
    // Cách kiểm: paren-match trích `redact({...})` block → lấy `role: <id>`
    // → verify <id> KHÔNG phải callerRealId + verify có `<id>` được khai từ
    // viewAsEffective (isSystemView || cast từ viewAsEffective).
    let redactCallBlock = null;
    {
      const rHeader = getBody.match(/redact\s*\(\s*\{/);
      if (rHeader) {
        const start = rHeader.index + rHeader[0].length - 1; // position of '{'
        let depth = 0;
        let started = false;
        for (let i = start; i < getBody.length; i++) {
          const ch = getBody[i];
          if (ch === '{') { depth++; started = true; }
          else if (ch === '}') {
            depth--;
            if (started && depth === 0) { redactCallBlock = getBody.slice(start, i + 1); break; }
          }
        }
      }
    }
    assert(
      !!redactCallBlock,
      'V-⑦-body · trích được block `redact({ ... })` (chống XANH RỖNG E13)',
    );

    if (redactCallBlock) {
      // Lấy identifier truyền vào `role:` — chặn expression fallback bằng
      // regex identifier trần (khuôn V4-HF-p4-newRole-link-arg).
      const roleArgMatch = redactCallBlock.match(
        /role\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]/,
      );
      assert(
        !!roleArgMatch,
        'V-⑦-role · redact({ caller: { role: <id> } }) — identifier trần (chặn fallback · D172/D185)',
      );
      const roleArgId = roleArgMatch ? roleArgMatch[1] : '';

      // 🟥 TRUNG TÂM D186 · roleArgId KHÔNG được là callerRealId (vai thật).
      // Đột biến ĐB-Ⓑ: redact({ caller: { role: callerRoleReal } }) ⇒ ĐỎ.
      assert(
        roleArgId !== callerRealId,
        `V-⑦ 🟥 · redact.caller.role PHẢI KHÁC callerRoleReal ("${callerRealId}") — nếu bằng thì viewAs vô nghĩa, D186 vỡ (ĐB-Ⓑ). Got "${roleArgId}"`,
      );

      // <roleViewId> phải có định nghĩa derive từ viewAsId. Chấp cả hai khuôn:
      //   const <roleViewId> = isSystemView ? ... : (viewAsEffective as ...)
      //   const <roleViewId> = viewAsEffective === 'SYSTEM' ? ... : viewAsEffective
      // Sườn tối thiểu: định nghĩa <roleViewId> phải chứa chuỗi `viewAsId`.
      const roleViewDefRe = new RegExp(
        `const\\s+${roleArgId}\\b[\\s\\S]{0,300}?${viewAsId}\\b`,
      );
      assert(
        viewAsId && roleViewDefRe.test(getBody),
        `V-⑦-derive 🟥 · định nghĩa \`const ${roleArgId} ...\` PHẢI tham chiếu "${viewAsId}" (kết quả resolveViewAs · TIÊU THỤ D182)`,
      );

      // isSystem của caller (song song với role) — TIÊU THỤ song song
      const isSystemArgMatch = redactCallBlock.match(
        /isSystem\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]/,
      );
      assert(
        !!isSystemArgMatch,
        'V-⑦-isSystem · redact({ caller: { isSystem: <id> } }) — identifier trần (song song role)',
      );
      const isSystemArgId = isSystemArgMatch ? isSystemArgMatch[1] : '';
      // isSystemView cũng phải derive từ viewAsEffective — KHÔNG được là
      // `session.isSystem` trực tiếp (đó là vai thật, không phải góc view).
      // Chấp: `const isSystemView = viewAsEffective === 'SYSTEM'`
      const isSystemViewDefRe = new RegExp(
        `const\\s+${isSystemArgId}\\b[\\s\\S]{0,200}?${viewAsId}\\b`,
      );
      assert(
        viewAsId && isSystemViewDefRe.test(getBody),
        `V-⑦-isSystem-derive 🟥 · định nghĩa \`const ${isSystemArgId} ...\` PHẢI tham chiếu "${viewAsId}" (KHÔNG session.isSystem trực tiếp · D186)`,
      );
    }

    // V-④ · V-⑤ · Response block có `callerRole` VÀ `viewAsEffective`.
    // Dùng cùng extractResponseBlock khuôn V4-GET-CALLS-REDACT-response-block
    // (D177 · match CUỐI, tránh soi nhánh lỗi 400 "no-workspace" ở đầu).
    function extractResponseBlockLast(body) {
      const matches = [...body.matchAll(/return\s+NextResponse\.json\s*\(/g)];
      if (matches.length === 0) return null;
      const m = matches[matches.length - 1];
      const start = m.index + m[0].length;
      let depth = 1;
      let j = start;
      while (j < body.length && depth > 0) {
        const ch = body[j];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        j++;
      }
      return body.slice(start, j - 1);
    }
    const responseBlock = extractResponseBlockLast(getBody);
    assert(
      !!responseBlock,
      'V-④⑤-body · trích được response block CUỐI GET (khuôn V4-GET-CALLS-REDACT · D177)',
    );

    if (responseBlock) {
      const callerRoleRe = new RegExp(
        `callerRole\\s*:\\s*${callerRealId}\\b`,
      );
      assert(
        callerRealId && callerRoleRe.test(responseBlock),
        `V-④ 🟥 · response có \`callerRole: ${callerRealId}\` (β2b-2 tầng 1 D179 cần biết caller quản vai nào)`,
      );

      // V-⑤ · viewAsEffective — chấp cả `viewAsEffective: <viewAsId>` VÀ
      // shorthand `viewAsEffective,` nếu viewAsId === 'viewAsEffective'.
      const viewAsShortRe = /viewAsEffective\s*[,}]/;
      const viewAsExplicitRe = new RegExp(
        `viewAsEffective\\s*:\\s*${viewAsId}\\b`,
      );
      assert(
        viewAsId && (viewAsShortRe.test(responseBlock) || viewAsExplicitRe.test(responseBlock)),
        'V-⑤ 🟥 · response có `viewAsEffective` (β2b-2 biết góc thực sự đang áp · nút bấm phản ánh SỰ THẬT server, không client mong muốn)',
      );
    }
  }

  // V-⑧ · V-⑨ · ÂM · POST + DELETE 0 lần `viewAs` — viết theo vai THẬT (D186).
  // Đột biến ĐB-Ⓒ: POST đọc `viewAs` ⇒ V-⑧ ĐỎ. Dùng match toàn thân, chấp
  // bất kỳ case (viewAs, viewas, view_as, viewAsEffective, resolveViewAs).
  // 🟥 Regex ÂM chặn cả 4 biến thể để chống bypass: `viewAs`, `viewas`,
  //   `view_as`, `view-as`. `resolveViewAs` cũng chứa `viewAs` ⇒ CẤM luôn.
  const postBodyAll = extractBlockAfter(src, /export\s+async\s+function\s+POST\s*\(/);
  const delBodyAll = extractBlockAfter(src, /export\s+async\s+function\s+DELETE\s*\(/);

  assert(!!postBodyAll, 'V-⑧-body · trích được thân POST (chống XANH RỖNG E13)');
  assert(!!delBodyAll, 'V-⑨-body · trích được thân DELETE (chống XANH RỖNG E13)');

  if (postBodyAll) {
    assert(
      !/view[-_]?as/i.test(postBodyAll),
      'V-⑧ 🟥 · POST 0 lần `view[-_]?as` (bất kể case) — viewAs CHỈ áp cho ĐỌC · D186 (ĐB-Ⓒ POST đọc viewAs ⇒ ĐỎ)',
    );
  }
  if (delBodyAll) {
    assert(
      !/view[-_]?as/i.test(delBodyAll),
      'V-⑨ 🟥 · DELETE 0 lần `view[-_]?as` (bất kể case) — đối xứng POST · D186',
    );
  }
}

// ══ §HF-GRANT-MODEL · V7(b) · cú pháp cho V1 · V4 · V6 (D183·D184) ═══════
//
// Bảng mệnh đề (SÀN không TRẦN · luật 8f):
//   V1-HF · server.ts KHÔNG import/dùng ROLE_DEFAULT_GRANTS (bỏ phép ∪ default)
//   V4-HF · 4 điểm gắn seed dùng CÙNG helper seedPermissionsForMembership (RULE-3)
//   V4-HF · điểm 3 wrap $transaction · audit NGOÀI tx (phương án A)
//   V4-HF · điểm 4 wrap $transaction · before fetch · reset khi vai đổi · audit ngoài
//   V4-HF · TIÊU THỤ (D182) · `await` propagates rollback trên lỗi
//   V6-HF · redact.mjs BỎ tham số roleDefaults · route.ts GET KHÔNG truyền
//   Writer · seed-writer.ts import seedPermissionsForRole (RULE-3) · reset order

// Helper · strip line + block comments để check ÂM không dính chú thích
// (server.ts + redact.mjs còn nhắc ROLE_DEFAULT_GRANTS/defaultsSet trong
// comment lịch sử — CODE thật đã bỏ).
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

// Helper · trích thân function xử lý:
//   (a) tham số có `{...}` destructure/generics (extractBlockAfter cũ bắt nhầm)
//   (b) return type annotation có `Promise<{...}>` (khối {} trong return type)
// Bằng cách: paren-match skip params, track `<>` template depth, tìm `{` ở
// depth 0 rồi brace-match body.
function extractFnBody(src, headerRe) {
  const m = src.match(headerRe);
  if (!m) return null;
  let i = m.index + m[0].length;
  // Paren-match skip params (đã ở NGAY sau `(` đầu tiên)
  let pDepth = 1;
  while (i < src.length && pDepth > 0) {
    const ch = src[i];
    if (ch === '(') pDepth++;
    else if (ch === ')') pDepth--;
    i++;
  }
  // Skip return type — track template `<>` depth, tìm `{` ở tpl-depth 0
  let tplDepth = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '<') tplDepth++;
    else if (ch === '>' && tplDepth > 0) tplDepth--;
    else if (ch === '{' && tplDepth === 0) break;
    i++;
  }
  if (i >= src.length || src[i] !== '{') return null;
  const bodyStart = i;
  let depth = 1;
  i++;
  while (i < src.length && depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(bodyStart, i);
}

// ── V1-HF · server.ts CHỈ đọc Permission rows (bỏ ROLE_DEFAULT_GRANTS) ────
{
  const src = readFileSync(SERVER_PATH, 'utf8');
  const code = stripComments(src);
  assert(
    !/ROLE_DEFAULT_GRANTS/.test(code),
    'V1-HF-GRANT-MODEL 🟥 · server.ts CODE KHÔNG dùng ROLE_DEFAULT_GRANTS (comment lịch sử OK · D183·D184 · quyền hiệu dụng = chỉ hàng Permission)',
  );
  assert(
    !/const\s+defaults\s*=\s*ROLE_DEFAULT_GRANTS/.test(code),
    'V1-HF-no-defaults-const 🟥 · server.ts KHÔNG có `const defaults = ROLE_DEFAULT_GRANTS[...]`',
  );
}

// ── V6-HF · redact.mjs BỎ tham số roleDefaults ────────────────────────────
{
  const redactSrc = readFileSync(join(ROOT, 'src/lib/permissions/redact.mjs'), 'utf8');
  const redactCode = stripComments(redactSrc);
  const redactDts = readFileSync(join(ROOT, 'src/lib/permissions/redact.d.mts'), 'utf8');
  const routeSrc = readFileSync(API_ROUTE_PATH, 'utf8');

  // .mjs: destructure KHÔNG có roleDefaults
  const destructureMatch = redactCode.match(
    /const\s*\{\s*([^}]+?)\s*\}\s*=\s*input;/,
  );
  assert(!!destructureMatch, 'V6-HF-destructure · redact.mjs destructure input');
  if (destructureMatch) {
    assert(
      !/\broleDefaults\b/.test(destructureMatch[1]),
      'V6-HF-no-roleDefaults-destruct 🟥 · redact.mjs KHÔNG destructure `roleDefaults` (D183·D184 · bỏ tham số)',
    );
  }
  assert(
    !/\bdefaultsSet\b/.test(redactCode),
    'V6-HF-no-defaultsSet 🟥 · redact.mjs CODE KHÔNG có `defaultsSet` (comment lịch sử OK · nhánh default-by-role đã bỏ)',
  );

  // .d.mts: RedactInput KHÔNG có field roleDefaults
  const inputTypeMatch = redactDts.match(
    /export\s+type\s+RedactInput\s*=\s*\{([\s\S]*?)\};/,
  );
  assert(!!inputTypeMatch, 'V6-HF-input-type · redact.d.mts RedactInput tồn tại');
  if (inputTypeMatch) {
    assert(
      !/^\s*roleDefaults\s*:/m.test(inputTypeMatch[1]),
      'V6-HF-no-roleDefaults-type 🟥 · RedactInput KHÔNG có field `roleDefaults` (D184)',
    );
  }

  // route.ts GET: KHÔNG import ROLE_DEFAULT_GRANTS + KHÔNG truyền roleDefaults
  assert(
    !/from\s+['"]@\/lib\/permissions\/defaults['"]/.test(routeSrc),
    'V6-HF-route-no-import 🟥 · route.ts KHÔNG import từ @/lib/permissions/defaults (D184)',
  );
  const getBody = extractBlockAfter(routeSrc, /export\s+async\s+function\s+GET\s*\(/);
  if (getBody) {
    assert(
      !/roleDefaults\s*:/.test(getBody),
      'V6-HF-route-no-pass 🟥 · route.ts GET KHÔNG truyền `roleDefaults:` vào redact (D184)',
    );
  }
}

// ── V4-HF · Writer helper (RULE-3 · một hàm một chỗ) ──────────────────────
{
  const writerSrc = readFileSync(
    join(ROOT, 'src/lib/permissions/seed-writer.ts'),
    'utf8',
  );
  assert(
    /import\s+\{\s*seedPermissionsForRole\s*\}\s+from\s+['"]\.\/seed\.mjs['"]/.test(writerSrc),
    'V4-HF-writer-import 🟥 · seed-writer.ts import seedPermissionsForRole từ ./seed.mjs (RULE-3)',
  );
  assert(
    /export\s+async\s+function\s+seedPermissionsForMembership\s*\(/.test(writerSrc),
    'V4-HF-writer-seed-export · seedPermissionsForMembership export',
  );
  assert(
    /export\s+async\s+function\s+resetPermissionsForRoleChange\s*\(/.test(writerSrc),
    'V4-HF-writer-reset-export · resetPermissionsForRoleChange export (D183 vế 2)',
  );
  // Reset: deleteMany TRƯỚC seedPermissionsForMembership (nguyên tử atomic).
  // extractFnBody xử lý return type `Promise<{...}>` (extractBlockAfter cũ
  // bắt nhầm object trong return type làm function body).
  const resetBody = extractFnBody(
    writerSrc,
    /export\s+async\s+function\s+resetPermissionsForRoleChange\s*\(/,
  );
  assert(!!resetBody, 'V4-HF-writer-reset-body · trích được thân resetPermissionsForRoleChange');
  if (resetBody) {
    const idxDel = resetBody.search(/tx\.permission\.deleteMany/);
    const idxSeed = resetBody.search(/seedPermissionsForMembership\s*\(/);
    assert(
      idxDel >= 0 && idxSeed >= 0 && idxDel < idxSeed,
      'V4-HF-writer-reset-order 🟥 · reset: deleteMany TRƯỚC seedPermissionsForMembership (nguyên tử · D183 vế 2)',
    );
  }
  // Idempotent · createMany với skipDuplicates (KHÔNG đè grantedBy khác NULL)
  assert(
    /skipDuplicates\s*:\s*true/.test(writerSrc),
    'V4-HF-writer-skipDup 🟥 · createMany skipDuplicates: true (idempotent · KHÔNG đè grant tay)',
  );
  // grantedBy: null cho seed (D183 · seed = NULL, cấp tay = có giá trị)
  assert(
    /grantedBy\s*:\s*null/.test(writerSrc),
    'V4-HF-writer-grantedBy-null 🟥 · seed dùng grantedBy: null (D183·D184 · phân biệt seed vs cấp tay qua Permission.grantedBy)',
  );
}

// ── V4-HF · 4 điểm gắn seed dùng cùng helper (RULE-3) ────────────────────
{
  const p1Path = join(ROOT, 'src/app/api/invites/[code]/accept/route.ts');
  const p2Path = join(ROOT, 'src/app/api/invites/[code]/accept-with-password/route.ts');
  const p34Path = join(ROOT, 'src/app/api/workspaces/[id]/members/route.ts');
  const p1Src = readFileSync(p1Path, 'utf8');
  const p2Src = readFileSync(p2Path, 'utf8');
  const p34Src = readFileSync(p34Path, 'utf8');

  // Cả 4 file phải import từ CÙNG helper (RULE-3)
  const importRe = /from\s+['"]@\/lib\/permissions\/seed-writer['"]/;
  for (const [label, src] of [
    ['điểm 1 · accept', p1Src],
    ['điểm 2 · accept-with-password', p2Src],
    ['điểm 3+4 · members', p34Src],
  ]) {
    assert(
      importRe.test(src),
      `V4-HF-import-${label} 🟥 · import từ @/lib/permissions/seed-writer (RULE-3 · một helper một chỗ)`,
    );
  }

  // ── Điểm 1 · accept · trong tx sẵn có ─────────────────────────────────
  // TIÊU THỤ (D182): `const seeded = await seedPermissionsForMembership(tx, ...)`
  // hoặc `await seedPermissionsForMembership(tx, ...)` — await propagate lỗi
  // ra ngoài callback, transaction rollback nếu seed lỗi.
  assert(
    /await\s+seedPermissionsForMembership\s*\(\s*tx\s*,/.test(p1Src),
    'V4-HF-p1-seed-in-tx 🟥 · điểm 1 · accept: `await seedPermissionsForMembership(tx, ...)` trong CÙNG tx với tx.membership.create (D182)',
  );

  // ── Điểm 2 · accept-with-password · trong tx sẵn có ───────────────────
  assert(
    /await\s+seedPermissionsForMembership\s*\(\s*tx\s*,/.test(p2Src),
    'V4-HF-p2-seed-in-tx 🟥 · điểm 2 · accept-with-password: `await seedPermissionsForMembership(tx, ...)` trong CÙNG tx (D182)',
  );

  // ── Điểm 3 · members POST · wrap $transaction + audit NGOÀI tx ───────
  // extractFnBody: xử lý destructure param `{ params }: { params: Promise<{id:string}> }`
  // (extractBlockAfter cũ bắt nhầm block `{ params }` làm function body).
  const postBody = extractFnBody(p34Src, /export\s+async\s+function\s+POST\s*\(/);
  assert(!!postBody, 'V4-HF-p3-body · trích được thân POST members');
  if (postBody) {
    assert(
      /prisma\.\$transaction\s*\(\s*async\s*\(\s*tx\s*\)\s*=>/.test(postBody),
      'V4-HF-p3-tx 🟥 · điểm 3 · members POST wrap prisma.$transaction (phương án A · MASTER phán)',
    );
    assert(
      /await\s+seedPermissionsForMembership\s*\(\s*tx\s*,/.test(postBody),
      'V4-HF-p3-seed 🟥 · điểm 3 · members POST gọi seedPermissionsForMembership(tx, ...) TRONG tx (RULE-3)',
    );
    // audit NGOÀI tx — audit call TRƯỚC $transaction block đầu tiên? KHÔNG,
    // audit phải NẰM SAU $transaction. Chấp `$transaction(...)....await audit(`
    // theo vị trí: idx audit > idx cuối của $transaction block.
    const txStart = postBody.search(/prisma\.\$transaction\s*\(/);
    const auditIdx = postBody.search(/await\s+audit\s*\(/);
    assert(
      txStart >= 0 && auditIdx > txStart,
      'V4-HF-p3-audit-outside 🟥 · điểm 3 · POST · audit(...) NẰM SAU $transaction (audit ngoài tx · phương án A)',
    );
  }

  // ── Điểm 4 · members PATCH · wrap $transaction + reset khi vai đổi ────
  // extractFnBody: xử lý destructure param (khuôn điểm 3).
  const patchBody = extractFnBody(p34Src, /export\s+async\s+function\s+PATCH\s*\(/);
  assert(!!patchBody, 'V4-HF-p4-body · trích được thân PATCH members');
  if (patchBody) {
    assert(
      /prisma\.\$transaction\s*\(\s*async\s*\(\s*tx\s*\)\s*=>/.test(patchBody),
      'V4-HF-p4-tx 🟥 · điểm 4 · members PATCH wrap prisma.$transaction (D183 vế 2 · reset nguyên tử)',
    );
    // fetch before (role: true) TRƯỚC update — DoD #5c
    assert(
      /tx\.membership\.findUnique\s*\([\s\S]*?select\s*:\s*\{[^}]*\brole\s*:\s*true/.test(patchBody),
      'V4-HF-p4-before 🟥 · điểm 4 · PATCH fetch `before` (findUnique select role) TRONG tx TRƯỚC update (DoD #5c)',
    );
    // Guard: chỉ reset khi (data.role có) VÀ (vai thực sự đổi)
    assert(
      /if\s*\(\s*data\.role\s*&&\s*before\s*&&\s*before\.role\s*!==\s*(?:m|updated)\.role\s*\)/.test(patchBody),
      'V4-HF-p4-guard 🟥 · guard `if (data.role && before && before.role !== m.role)` (DoD #5c · CHỈ reset khi vai THỰC SỰ đổi · đột biến ⑤: bỏ điều kiện ⇒ đỏ)',
    );
    // Reset call
    assert(
      /await\s+resetPermissionsForRoleChange\s*\(\s*tx\s*,/.test(patchBody),
      'V4-HF-p4-reset 🟥 · điểm 4 · PATCH gọi resetPermissionsForRoleChange(tx, ...) khi vai đổi (D183 vế 2 · TIÊU THỤ D182)',
    );
    // audit ngoài tx
    const txStart = patchBody.search(/prisma\.\$transaction\s*\(/);
    const auditIdx = patchBody.search(/await\s+audit\s*\(/);
    assert(
      txStart >= 0 && auditIdx > txStart,
      'V4-HF-p4-audit-outside 🟥 · điểm 4 · PATCH · audit NẰM SAU $transaction (audit ngoài tx)',
    );

    // ── V4-HF-p4-newRole-link 🟥🟥 · FIX-1 D185 · KHOÁ LIÊN KẾT ĐỐI SỐ ────
    // Ca gốc D185: MASTER chạy đột biến ⑭ — trong tx điểm 4, đổi
    //   newRole: m.role  →  newRole: before.role
    // ⇒ tsc exit 0 · kt-k6b1 134/0 · toàn suite chỉ pandora-atlas-fresh đỏ
    // (guard tươi atlas, không phải guard bảo mật). Hậu quả THẬT: ca HẠ VAI
    // (LEADER→STAFF) sẽ xoá quyền cũ rồi seed LẠI 10 ô LEADER (theo before) ⇒
    // người vừa bị hạ giữ nguyên quyền Leader (lỗ quyền, không chỉ phiền).
    //
    // Nguồn hụt: nhóm V4-HF-p4-* khoá "có gọi · trong tx · điều kiện `before
    // .role !== m.role` · kết quả được await (D182)". KHÔNG khoá đối số
    // `newRole` lấy từ đâu — mà `before.role` và `m.role` đều là định danh
    // hợp lệ, tsc xanh như nhau. Đây là D172 tái phát ở call-site mới.
    //
    // Luật mở rộng D172 (KHÔNG cơ chế mới): khi một hàm nhận tham số mang
    // nghĩa "trạng thái SAU thay đổi", guard phải khoá nó đọc từ KẾT QUẢ
    // của chính phép thay đổi, không từ ẢNH CHỤP TRƯỚC — dù cả hai đều là
    // định danh hợp lệ và tsc xanh như nhau.
    //
    // Khuôn: `V2-P2d-ĐỐI-SỐ` (K6-β1-FIX-1 · dòng 258-325) đã dựng đúng cơ
    // chế này cho `hasPermissionForWorkspace`. FIX-1 sao khuôn: brace-match
    // trích block $transaction → lấy định danh nhận kết quả `tx.membership
    // .update(...)` → lấy định danh truyền vào `newRole:` của
    // `resetPermissionsForRoleChange(...)` → assert `newRole` = `<id>.role`
    // và ÂM: `newRole` KHÔNG được là `before.role`.
    //
    // E13 chống XANH RỖNG: không trích được block/lời gọi ⇒ ĐỎ, không "chứng
    // minh rỗng". Đột biến ② (regex-miss: đổi tên hàm/khoá tìm) làm tăng
    // niềm tin đây không phải guard `okLog`.

    // Brace-match trích block $transaction callback (khuôn V2-P2i extract
    // brace-match). Chấp `prisma.$transaction(async (tx) => { ... })`.
    let txBlock = null;
    {
      const txHeaderRe = /prisma\.\$transaction\s*\(\s*async\s*\(\s*tx\s*\)\s*=>\s*\{/;
      const m = patchBody.match(txHeaderRe);
      if (m) {
        const start = m.index + m[0].length - 1; // position of '{'
        let depth = 0;
        let started = false;
        for (let i = start; i < patchBody.length; i++) {
          const ch = patchBody[i];
          if (ch === '{') { depth++; started = true; }
          else if (ch === '}') {
            depth--;
            if (started && depth === 0) { txBlock = patchBody.slice(start, i + 1); break; }
          }
        }
      }
    }
    assert(
      !!txBlock,
      'V4-HF-p4-newRole-link-body 🟥 · trích được block $transaction callback trong PATCH (chống XANH RỖNG E13 · D185)',
    );

    if (txBlock) {
      // (a) Định danh nhận kết quả `tx.membership.update(...)` — thường là `m`
      // hoặc `updated`. Regex bám `const <id> = await tx.membership.update(`.
      const updateCallMatch = txBlock.match(
        /const\s+([A-Za-z_$][\w$]*)\s*=\s*await\s+tx\.membership\.update\s*\(/,
      );
      assert(
        !!updateCallMatch,
        'V4-HF-p4-newRole-link-update 🟥 · thân tx PHẢI có `const <id> = await tx.membership.update(...)` (chống XANH RỖNG · đột biến ② regex-miss)',
      );
      const updateIdName = updateCallMatch ? updateCallMatch[1] : '';

      // (b) Định danh truyền vào `newRole:` của `resetPermissionsForRoleChange(...)`.
      // Regex bám `newRole:\s*<id>\.<prop>` — <id> phải là identifier trần
      // (chặn expression fallback như `X ?? Y` của họ đột biến ⑧/⑭).
      const newRoleArgMatch = txBlock.match(
        /newRole\s*:\s*([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*[,}]/,
      );
      assert(
        !!newRoleArgMatch,
        'V4-HF-p4-newRole-link-arg 🟥 · thân tx PHẢI có `newRole: <id>.<prop>` với identifier trần (chặn expression fallback · đột biến ② regex-miss)',
      );
      const newRoleIdName = newRoleArgMatch ? newRoleArgMatch[1] : '';
      const newRolePropName = newRoleArgMatch ? newRoleArgMatch[2] : '';

      // (c) MỆNH ĐỀ TRUNG TÂM D185 · DƯƠNG: `newRole` = `<id kết quả update>.role`
      // Đột biến ⑭: `newRole: before.role` → newRoleIdName='before' ≠ updateIdName='m' ⇒ ĐỎ.
      assert(
        newRoleIdName === updateIdName,
        `V4-HF-p4-newRole-link-src 🟥 · newRole PHẢI lấy từ kết quả update (id='${updateIdName}'), không từ ảnh chụp TRƯỚC (đột biến ⑭ D185: 'before.role' làm assert ĐỎ). Got id='${newRoleIdName}'`,
      );
      assert(
        newRolePropName === 'role',
        `V4-HF-p4-newRole-link-prop · thuộc tính đọc phải là '.role' (không '.roleName' hay khác). Got '.${newRolePropName}'`,
      );

      // (d) ÂM tường minh: newRole KHÔNG được là `before.role` (hay bất kỳ
      // ảnh chụp TRƯỚC nào có prefix `before`). Redundant với (c) nhưng
      // giữ ÂM riêng để error message chỉ thẳng vào ca D185.
      assert(
        newRoleIdName !== 'before',
        'V4-HF-p4-newRole-link-not-before 🟥 · ÂM · newRole KHÔNG được đọc từ `before.role` (ảnh chụp TRƯỚC update · D185 · mở rộng D172 luật LIÊN KẾT ĐỐI SỐ)',
      );
    }
  }
}

// ══ SÀN 7 mệnh đề — mapping từ prompt V5 ════════════════════════════════
console.log('\n▶ SÀN 7 mệnh đề (V5 prompt · CẤM bỏ):');
console.log('  ① vắng hàng ⇒ hasPermission=false        → V2-P2g-fail-safe');
console.log('  ② delegation cấp khoá mình không có ⇒ 403 → V4-P4b + V4-P4e');
console.log('  ③ thiếu wsId KHÔNG "thấy tất cả"          → V2-P2g-noleak');
console.log('  ④ permKey lạ ⇒ từ chối tại cửa ghi       → V4-P4c + registry.isPermissionKey');
console.log('  ⑤ default-by-role đổi 1 dòng dữ liệu     → V3-P3c-full + V2 merge');
console.log('  ⑥ server-only còn nguyên ở cửa server    → V2-P2a');
console.log('  ⑦ ĐA WORKSPACE: ForWorkspace(B) từ ws A → 403 → V2-P2c + P2d');

console.log(`\n▶ kt/K6-β1 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
