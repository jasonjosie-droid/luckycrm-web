// §K6-β2b-2 · V7(a) · TEST CÚ PHÁP cho PC v2 UI (D178·D179 hình A′ · D186 view-as).
//
// Ranh giới với các test khác:
//   - hàm thuần bảo mật server đã canh ở `kt-k6b2b1-view-as.test.mjs` (β2b-1
//     hành vi) + `kt-k6b1-permissions.test.mjs` (β2b-1 cú-pháp route.ts).
//   - test NÀY chỉ soi 3 BỀ MẶT UI mới: page.tsx · client.tsx · nav-data.ts +
//     card `docs/pandora/permission-console.md`. KHÔNG đụng server code.
//
// 3 BẤT BIẾN BẢO MẬT UI (khối này):
//   B1 · UI CHỈ RENDER thứ server cắt — 0 tự lọc `members`/`permKeys`/`cells`
//   B2 · Nút view-as active = so với `viewAsEffective` server trả (KHÔNG state
//        cục bộ pendingViewAs)
//   B3 · Cột tầng 1 SUY từ `canDelegateToRole` + `ROLES_LADDER` — CẤM mảng
//        3 vai gõ cứng
//
// ┌── BẢNG MỆNH ĐỀ (SÀN không TRẦN · luật 8f) ────────────────────────────
// │ U-1  · docs/pandora/permission-console.md tồn tại · owns_routes có
// │        /settings/permissions VÀ /api/permissions (đóng nợ MISSING_CARD)
// │ U-2  · page.tsx gate LEADER+ qua `requireRole('LEADER')` helper — CẤM
// │        inline hasWsRole/evaluateWsRole
// │ U-3  · nav-data.ts có item {href:'/settings/permissions', leaderOnly:true,
// │        icon:...} — cờ leaderOnly SẴN CÓ · CẤM cờ mới
// │ U-4  · client.tsx có 'use client' + import { canDelegateToRole } từ
// │        delegation.mjs (client-safe · 0 round-trip)
// │ U-5 · B1 · 🟥 client.tsx 0 lần `members.filter(` (không tự lọc dòng);
// │        0 lần dùng canDelegateToRole ĐỂ LỌC MEMBERS (chỉ dùng suy cột)
// │ U-6 · B2 · 🟥 trong VIEW-AS BAR: `active` = so với `viewAsEffective`,
// │        KHÔNG so với `pendingViewAs` (chỉ dùng disable)
// │ U-7 · B3 · 🟥 client.tsx dùng `ROLES_LADDER.filter((role) =>
// │        canDelegateToRole(...))` để suy cột; CẤM mảng gõ cứng
// │        `['FOUNDER', 'LEADER', 'STAFF']` (hoặc bất kỳ hoán vị) trong khai
// │        biến/hàm suy cột
// │ U-8 · V6 · 🟥 client.tsx 0 hex literal (#XXX/#XXXXXX/#XXXXXXXX) và 0
// │        rgba/rgb literal — chỉ dùng `var(--token)`
// │ U-9 · page.tsx 0 hex / 0 rgba (đối xứng · file mới)
// │
// │ 🟥 SÀN ĐỘT BIẾN (D177 · N mệnh đề ⇒ N đột biến làm CHÍNH NÓ đỏ):
// │   ĐB-Ⓐ · client.tsx thêm `members.filter((m) => m.role !== 'STAFF')` ⇒ U-5 ĐỎ
// │   ĐB-Ⓑ · `active` đổi từ `viewAsEffective === role` → `pendingViewAs === role` ⇒ U-6 ĐỎ
// │   ĐB-Ⓒ · thay `ROLES_LADDER.filter(...)` bằng `['FOUNDER','LEADER','STAFF']` ⇒ U-7 ĐỎ
// │   ĐB-Ⓓ · thêm 1 hex `#fff` vào client.tsx ⇒ U-8 ĐỎ
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có.
// └──────────────────────────────────────────────────────────────────────

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const PAGE_PATH = join(ROOT, 'src/app/(dash)/settings/permissions/page.tsx');
const CLIENT_PATH = join(ROOT, 'src/app/(dash)/settings/permissions/PermissionConsoleClient.tsx');
const NAV_PATH = join(ROOT, 'src/components/shell/nav-data.ts');
const CARD_PATH = join(ROOT, 'docs/pandora/permission-console.md');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/§K6-β2b-2 · PC v2 UI hình A′ — 9 sàn (B1·B2·B3 + gate + nav + card + màu)');

// ─── Helper · strip comments để check ÂM không dính chú thích ────────────
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

// ══ U-1 · Card ══════════════════════════════════════════════════════════
{
  assert(existsSync(CARD_PATH), 'U-1a · docs/pandora/permission-console.md tồn tại');
  if (existsSync(CARD_PATH)) {
    const cardSrc = readFileSync(CARD_PATH, 'utf8');
    // Đọc frontmatter YAML thô — chấp block list `  - /path` hoặc inline `[a,b]`.
    const fmMatch = cardSrc.match(/^---\s*\n([\s\S]*?)\n---/);
    assert(!!fmMatch, 'U-1b · card có frontmatter --- ... ---');
    if (fmMatch) {
      const fm = fmMatch[1];
      assert(
        /owns_routes\s*:/.test(fm),
        'U-1c · card có key `owns_routes:`',
      );
      // Block list: kiểm 2 route xuất hiện (regex chấp cả `  - /path` và `[/a,/b]`).
      assert(
        /\/settings\/permissions\b/.test(fm),
        'U-1d 🟥 · card owns_routes chứa /settings/permissions',
      );
      assert(
        /\/api\/permissions\b/.test(fm),
        'U-1e 🟥 · card owns_routes chứa /api/permissions (đóng nợ MISSING_CARD từ β2a)',
      );
    }
  }
}

// ══ U-2 · Page gate ═════════════════════════════════════════════════════
{
  assert(existsSync(PAGE_PATH), 'U-2a · page.tsx tồn tại');
  const pageSrc = readFileSync(PAGE_PATH, 'utf8');
  const pageCode = stripComments(pageSrc);
  // Import requireRole từ @/lib/auth
  assert(
    /import\s+\{[^}]*\brequireRole\b[^}]*\}\s+from\s+['"]@\/lib\/auth['"]/.test(pageCode),
    'U-2b 🟥 · page.tsx import `requireRole` từ @/lib/auth (helper cưỡng chế · §2.3)',
  );
  // Gọi await requireRole('LEADER')
  assert(
    /await\s+requireRole\s*\(\s*['"]LEADER['"]\s*\)/.test(pageCode),
    'U-2c 🟥 · page.tsx gọi `await requireRole("LEADER")` (D44 · D179/L36 STAFF không thấy)',
  );
  // CẤM inline hasWsRole / evaluateWsRole (K14z-β/γ vừa dọn)
  assert(
    !/\bhasWsRole\s*\(|\bevaluateWsRole\s*\(/.test(pageCode),
    'U-2d 🟥 · page.tsx KHÔNG viết inline hasWsRole/evaluateWsRole (§2.3 helper cưỡng chế)',
  );
}

// ══ U-3 · Nav item ══════════════════════════════════════════════════════
{
  const navSrc = readFileSync(NAV_PATH, 'utf8');
  // Item chứa cả href, leaderOnly, icon — grep gộp bằng regex (bỏ qua thứ tự thuộc tính).
  const permItemRe = /\{\s*href\s*:\s*['"]\/settings\/permissions['"][^}]*\}/;
  const permItemMatch = navSrc.match(permItemRe);
  assert(
    !!permItemMatch,
    'U-3a · nav-data.ts có item { href: "/settings/permissions", ... }',
  );
  if (permItemMatch) {
    const item = permItemMatch[0];
    assert(
      /leaderOnly\s*:\s*true/.test(item),
      'U-3b 🟥 · nav item có `leaderOnly: true` (cờ SẴN CÓ · 8 chỗ dùng · CẤM cờ mới)',
    );
    assert(
      /icon\s*:\s*['"][a-z_]+['"]/.test(item),
      'U-3c · nav item có icon (whitelist icons.tsx)',
    );
  }
}

// ══ U-4 · Client structure ═══════════════════════════════════════════════
{
  assert(existsSync(CLIENT_PATH), 'U-4a · PermissionConsoleClient.tsx tồn tại');
  const clientSrc = readFileSync(CLIENT_PATH, 'utf8');
  const clientCode = stripComments(clientSrc);
  // 'use client' directive
  assert(
    /^['"]use client['"];?\s*$/m.test(clientSrc.slice(0, 200)),
    'U-4b · client.tsx có "use client" directive ở đầu',
  );
  // Import canDelegateToRole từ delegation.mjs (client-safe)
  assert(
    /import\s+\{[^}]*\bcanDelegateToRole\b[^}]*\}\s+from\s+['"]@\/lib\/permissions\/delegation\.mjs['"]/.test(clientCode),
    'U-4c 🟥 · client.tsx import canDelegateToRole từ delegation.mjs (client-safe · 0 round-trip)',
  );
  // Import ROLES_LADDER (nguồn thang vai · dùng cho B3 suy cột)
  assert(
    /import\s+\{[^}]*\bROLES_LADDER\b[^}]*\}\s+from\s+['"]@\/lib\/role-rank\.mjs['"]/.test(clientCode),
    'U-4d 🟥 · client.tsx import ROLES_LADDER từ role-rank.mjs (nguồn thang vai · B3)',
  );
  // Import PERMISSION_META (nhãn quyền)
  assert(
    /import\s+\{[^}]*\bPERMISSION_META\b[^}]*\}\s+from\s+['"]@\/lib\/permissions\/registry['"]/.test(clientCode),
    'U-4e · client.tsx import PERMISSION_META từ registry',
  );
}

// ══ U-5 · B1 · UI 0 lọc lại `members` ═══════════════════════════════════
{
  const clientSrc = readFileSync(CLIENT_PATH, 'utf8');
  const clientCode = stripComments(clientSrc);
  // 🟥 ÂM 1 · 0 lần `<biến>.filter(` NHẮM `members` hoặc `data.members`.
  // Regex chặn cả 2 dạng: `members.filter(` và `data.members.filter(`.
  assert(
    !/\bmembers\s*\.\s*filter\s*\(/.test(clientCode),
    'U-5a 🟥 · client.tsx KHÔNG có `members.filter(` (B1 · UI 0 lọc dòng · server đã cắt D75)',
  );
  assert(
    !/\bdata\.members\s*\.\s*filter\s*\(/.test(clientCode),
    'U-5b 🟥 · client.tsx KHÔNG có `data.members.filter(` (B1 · đối xứng)',
  );
  // 🟥 ÂM 2 · canDelegateToRole KHÔNG được dùng để lọc member.role.
  // Regex bám: canDelegateToRole(..., <biến>.role) hoặc canDelegateToRole(<biến>.role, ...)
  // — nếu xuất hiện, đó là dấu hiệu client tự "ai thấy ai" thay server.
  assert(
    !/canDelegateToRole\s*\([^)]*\.role\s*[,)]/.test(clientCode),
    'U-5c 🟥 · client.tsx KHÔNG gọi canDelegateToRole với tham số `.role` của member (B1 · client không tự suy ai thấy ai · đột biến ĐB-Ⓐ)',
  );
}

// ══ U-10 · B1-Ô · visibleKeySet DERIVE TỪ SERVER permKeys (D187 · FIX-1) ═══
//
// Ca gốc D187 (MASTER chạy đột biến Ⓔ ngoài 4 đột biến worker β2b-2):
//   thay `const visibleKeySet = new Set(permKeys)` ⇒
//        `const visibleKeySet = new Set(Object.keys(PERMISSION_META))`
//   ⇒ tsc exit 0 · 28/28 XANH · nhưng panel tầng 2 render MỌI Ô kể cả ô
//   ngoài thẩm quyền caller ⇒ vi phạm D62 ("ô ngoài thẩm quyền ẨN LUÔN").
//
// Bản chất — HỞ ĐỐI XỨNG: D62 nói về Ô/CỘT, D75 nói về DÒNG. Nhóm U-5 khoá
// LỌC DÒNG (`members.filter`=0 · `canDelegateToRole` không nhận `.role`
// member) nhưng KHÔNG khoá NGUỒN của CỘT. Hai vế cùng bất biến "UI chỉ
// hiển thị thứ server đã cắt" (D175/D184), β2b-2 khoá một.
//
// Mức thật: server vẫn cắt `cells` nên ô lạ hiện rỗng, POST vẫn bị chặn
// 403 (delegation-scope). Không phải lỗ leo thang, mà là LỘ DANH SÁCH KHOÁ
// — đúng thứ D62 cấm.
//
// Khuôn `X-derive` (§K6-β2b-1 phát minh · biến thể D172/D185 ở tầng khai
// báo): trích khai báo `const <id> = new Set(<upstream>)`, verify identifier
// `<upstream>` là ĐÚNG cái đến từ `data` server (thường là `permKeys` sau
// destructure), CẤM là `PERMISSION_META`/`PERMISSIONS_ALL`/registry client.
{
  const clientSrc = readFileSync(CLIENT_PATH, 'utf8');
  const clientCode = stripComments(clientSrc);

  // Trích khai báo `const visibleKeySet = new Set(<arg>)`. Regex chấp cả
  // biểu thức có 1 tầng paren lồng (`Object.keys(PERMISSION_META)`) — nếu
  // dùng `[^\)]+?` sẽ dừng ở `)` bên trong ⇒ arg trích thiếu, forbidden
  // regex xanh oan (ca đột biến ①). Chấp `(?:[^()]|\([^()]*\))+` = 1 cấp lồng.
  const declMatch = clientCode.match(
    /const\s+visibleKeySet\s*=\s*new\s+Set\s*\(\s*((?:[^()]|\([^()]*\))+?)\s*\)/,
  );
  // 🟥 Chống XANH RỖNG E13 (đột biến ② regex-miss ⇒ ĐỎ)
  assert(
    !!declMatch,
    'U-10-decl 🟥 · client.tsx PHẢI có `const visibleKeySet = new Set(<arg>)` (chống XANH RỖNG E13 · đột biến ② regex-miss ⇒ ĐỎ · D187)',
  );

  if (declMatch) {
    const arg = declMatch[1].trim();

    // 🟥 DƯƠNG · arg là identifier ĐẾN TỪ SERVER — thường 'permKeys' (sau
    // `const { ..., permKeys = [], ... } = data;` L233). Chấp cả 2 dạng:
    // (a) identifier trần `permKeys` (sau destructure)
    // (b) property access `data.permKeys` (đọc thẳng)
    // CẤM biểu thức khác (Object.keys / call / spread từ nguồn client).
    const isPermKeysBare = /^permKeys$/.test(arg);
    const isDataPermKeys = /^data(?:\??\.\w+)*\.permKeys$/.test(arg);
    const isFromServer = isPermKeysBare || isDataPermKeys;
    assert(
      isFromServer,
      `U-10-src 🟥 · visibleKeySet DƯƠNG · new Set(<arg>) — arg PHẢI derive từ server (identifier "permKeys" hoặc "data.permKeys"). Got: "${arg}" (D187 · B1-Ô khoá NGUỒN CỘT · khuôn X-derive)`,
    );

    // 🟥 ÂM · CẤM derive từ nguồn CLIENT — Object.keys(PERMISSION_META) /
    // PERMISSIONS_ALL / PERMISSION_META spread / bất kỳ constant registry
    // client-side. Đột biến ① `new Set(Object.keys(PERMISSION_META))` ⇒ ĐỎ.
    const forbiddenSources = /Object\.keys\s*\(\s*PERMISSION_META\s*\)|\bPERMISSIONS_ALL\b|\bPERMISSIONS_METRICS\b|\bPERMISSIONS_TOOLS\b|\bPERMISSIONS_FEATURES\b|\.\.\.PERMISSION_META/;
    assert(
      !forbiddenSources.test(arg),
      `U-10-forbidden 🟥 · visibleKeySet ÂM · new Set(<arg>) — CẤM nguồn client (Object.keys(PERMISSION_META)/PERMISSIONS_ALL/PERMISSIONS_METRICS/TOOLS/FEATURES). D62 hở nếu render mọi 21 quyền. Got: "${arg}" (D187)`,
    );
  }

  // Rà rộng · KHÔNG có `visibleKeySet` khai lại NƠI KHÁC trong file với nguồn
  // client. Regex: `visibleKeySet = new Set(` + forbidden source, count > 1 = FAIL.
  const allDecls = clientCode.match(/visibleKeySet\s*=\s*new\s+Set\s*\([^\)]*(?:PERMISSION_META|PERMISSIONS_ALL|PERMISSIONS_METRICS|PERMISSIONS_TOOLS|PERMISSIONS_FEATURES)[^\)]*\)/g) || [];
  assert(
    allDecls.length === 0,
    `U-10-scan 🟥 · TOÀN FILE 0 khai báo \`visibleKeySet = new Set(<client-source>)\`. Got ${allDecls.length}: ${allDecls.slice(0, 2).join(' · ')}`,
  );
}

// ══ U-6 · B2 · Nút view-as active đọc viewAsEffective ═══════════════════
{
  const clientSrc = readFileSync(CLIENT_PATH, 'utf8');
  const clientCode = stripComments(clientSrc);
  // Trích thân function chứa nút — regex bám `active = viewAsEffective === role`
  // hoặc `active = data.viewAsEffective === role`. Chấp cả 2 dạng destructure.
  const activeAssignRe = /const\s+active\s*=\s*(?:data\.)?viewAsEffective\s*===\s*[A-Za-z_$][\w$]*/;
  assert(
    activeAssignRe.test(clientCode),
    'U-6a 🟥 · client.tsx có `const active = viewAsEffective === <role>` (B2 · đọc SỰ THẬT server · D186 · đột biến ĐB-Ⓑ)',
  );
  // 🟥 ÂM · `active` KHÔNG được đọc từ `pendingViewAs` (state cục bộ).
  // Regex chặn: `active = pendingViewAs === X` hoặc `active: pendingViewAs === X`.
  assert(
    !/(?:const\s+active\s*=|active\s*:)\s*pendingViewAs\s*===/.test(clientCode),
    'U-6b 🟥 · `active` KHÔNG được đọc `pendingViewAs === ...` (B2 · pendingViewAs CHỈ dùng disable · D186)',
  );
}

// ══ U-7 · B3 · Cột suy từ canDelegateToRole · 0 mảng gõ cứng ═══════════
{
  const clientSrc = readFileSync(CLIENT_PATH, 'utf8');
  const clientCode = stripComments(clientSrc);
  // DƯƠNG · có `ROLES_LADDER.filter((role) => canDelegateToRole(...))` — B3.
  // Regex chấp identifier trần cho role param + gọi canDelegateToRole trong body.
  const suyCotRe = /ROLES_LADDER\s*\.\s*filter\s*\(\s*\([A-Za-z_$][\w$]*\)\s*=>\s*[\s\S]{0,80}?canDelegateToRole\s*\(/;
  assert(
    suyCotRe.test(clientCode),
    'U-7a 🟥 · client.tsx có `ROLES_LADDER.filter((role) => canDelegateToRole(...))` (B3 · SUY cột, 0 gõ cứng · đột biến ĐB-Ⓒ)',
  );
  // 🟥 ÂM · 0 mảng vai gõ cứng — chặn mọi hoán vị 3 vai. Regex bám:
  //   ['FOUNDER', 'LEADER', 'STAFF'] và ['STAFF', 'LEADER', 'FOUNDER'] và
  //   ['LEADER', 'FOUNDER', 'STAFF'] ... (tất cả 6 hoán vị). Đơn giản: đếm
  //   số string literal khớp vai bên trong 1 array literal ≤ CHIỀU dài 100.
  // Regex: mảng chứa cả 3 string 'STAFF' 'LEADER' 'FOUNDER' (mọi thứ tự).
  // Cách 1: liệt kê 6 hoán vị tường minh (khối bé, chấp được).
  // Cách 2: bám 1 array literal có ≥2 vai — chống hoán vị 2-vai giả (VD
  //   `['LEADER', 'STAFF']` cho callerRole===LEADER thì HỢP LỆ ở viewAsOptions).
  //   ⇒ KHÔNG ban 2-vai, chỉ ban 3-vai (đủ đầy = chắc chắn hard-code thang).
  const permutations = [
    /\[\s*['"]FOUNDER['"]\s*,\s*['"]LEADER['"]\s*,\s*['"]STAFF['"]\s*\]/,
    /\[\s*['"]FOUNDER['"]\s*,\s*['"]STAFF['"]\s*,\s*['"]LEADER['"]\s*\]/,
    /\[\s*['"]LEADER['"]\s*,\s*['"]FOUNDER['"]\s*,\s*['"]STAFF['"]\s*\]/,
    /\[\s*['"]LEADER['"]\s*,\s*['"]STAFF['"]\s*,\s*['"]FOUNDER['"]\s*\]/,
    /\[\s*['"]STAFF['"]\s*,\s*['"]LEADER['"]\s*,\s*['"]FOUNDER['"]\s*\]/,
    /\[\s*['"]STAFF['"]\s*,\s*['"]FOUNDER['"]\s*,\s*['"]LEADER['"]\s*\]/,
  ];
  const hasHardCoded3 = permutations.some((re) => re.test(clientCode));
  assert(
    !hasHardCoded3,
    'U-7b 🟥 · client.tsx KHÔNG có mảng 3 vai gõ cứng (mọi hoán vị của [FOUNDER,LEADER,STAFF]) — B3 nguồn thang từ ROLES_LADDER',
  );
}

// ══ U-8 · Màu client.tsx · 0 hex / 0 rgba ═══════════════════════════════
{
  const clientSrc = readFileSync(CLIENT_PATH, 'utf8');
  const clientCode = stripComments(clientSrc);
  // Regex hex literal: `#` + 3-8 hex chars, boundary. Nhưng phải tránh JSX
  // fragment `<>` và section anchors. Regex: `#[0-9a-fA-F]{3,8}\b` — trong
  // TS/JSX context (không markdown), match hex color literal.
  const hexMatches = clientCode.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert(
    hexMatches.length === 0,
    `U-8a 🟥 · client.tsx 0 hex literal (chỉ dùng var(--token) · D178 màu chuẩn LKCRM · đột biến ĐB-Ⓓ). Got ${hexMatches.length}: ${hexMatches.slice(0, 3).join(', ')}`,
  );
  const rgbaMatches = clientCode.match(/\brgba?\s*\(/g) || [];
  assert(
    rgbaMatches.length === 0,
    `U-8b 🟥 · client.tsx 0 rgba/rgb literal (chỉ dùng var(--token) — kể cả overlay dùng --shadow-panel). Got ${rgbaMatches.length}`,
  );
}

// ══ U-9 · Màu page.tsx · 0 hex / 0 rgba (đối xứng · file mới) ═══════════
{
  const pageSrc = readFileSync(PAGE_PATH, 'utf8');
  const pageCode = stripComments(pageSrc);
  const hexMatches = pageCode.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert(
    hexMatches.length === 0,
    `U-9a · page.tsx 0 hex literal. Got ${hexMatches.length}`,
  );
  const rgbaMatches = pageCode.match(/\brgba?\s*\(/g) || [];
  assert(
    rgbaMatches.length === 0,
    `U-9b · page.tsx 0 rgba/rgb literal. Got ${rgbaMatches.length}`,
  );
}

console.log(`\n▶ kt/§K6-β2b-2 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
