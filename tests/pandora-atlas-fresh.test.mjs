// HF-ATLAS · pandora atlas freshness guard (2026-08-16).
//
// 🟥 VÌ SAO CÓ GUARD NÀY (Jason L35 · 16/08 · [[feedback_rule_violated_twice_becomes_a_guard]]):
// `§0.2` luật 8b viết rõ *"đổi/thêm/xoá route ⇒ chạy lại pandora:atlas"* —
// vẫn bị vi phạm 3 lần, atlas trôi **11 commit** im lặng từ `fc49114`
// (K1d) tới `8fbcdcf` (K12). Thí nghiệm đối chứng có sẵn trong repo:
//   - theme-guard.test.mjs (snapshot `__snapshots__/tailwind-selectors.txt`)
//     bắt MỌI lần trôi → không lần nào lọt.
//   - atlas.generated.json chỉ có "một dòng luật" → trôi 11 commit.
// ⇒ Codify luật 8b thành guard, khuôn theo `theme-guard.test.mjs::N2`.
//
// Cơ chế:
//   1. Chạy `scripts/pandora-atlas.mjs` với PANDORA_ATLAS_OUT trỏ vào tmp
//      ⇒ KHÔNG ghi đè file commit khi test chạy (BẪY 2 · V3 của prompt).
//   2. So bit-for-bit với `src/lib/pandora/atlas.generated.json`.
//   3. Khớp ⇒ XANH. Lệch ⇒ ĐỎ, thông điệp chỉ rõ `npm run pandora:atlas` +
//      commit; hoặc `UPDATE_ATLAS_SNAPSHOT=1 npm test` để ghi đè có chủ đích.
//
// 🟥 Phụ thuộc tính TẤT ĐỊNH của lệnh sinh: script có `commitTime()` = last
// commit HEAD time (không phải wall clock), và mọi sort() dùng localeCompare —
// cùng commit ⇒ cùng bytes. Nếu determinism gãy trong cùng commit thì phải
// sửa script, đừng nới guard — `§0.2` 8c: guard xanh vô nghĩa còn tệ hơn
// không có guard.
//
// 🟥 **Vì sao V2 (chạy 2 lần cùng HEAD, DIFF_EXIT=0) KHÔNG đủ:** hai trường
// `generatedAt` + `gitSha` **cố tình** chốt theo `HEAD` **tại thời điểm regen**.
// Cùng HEAD ⇒ giống hệt (V2 xanh). Nhưng ở commit N+1 (chính commit của
// guard), HEAD đổi ⇒ regen lại cho ra `gitSha` mới ⇒ file đã commit lệch 2
// trường đó ⇒ guard ĐỎ ngay lần chạy đầu sau commit. Đây là **hồi quy vô
// hạn**: mỗi lần amend đổi HEAD hash, atlas phải cập nhật, lại đổi HEAD,
// lại cập nhật… Giải pháp: guard so nội dung **loại 2 trường xuất xứ** khỏi
// phép so, nhưng **GIỮ nguyên** hai trường trong file để `/settings/pandora`
// còn dấu mốc "atlas này chốt ở commit nào, lúc nào". Nghiệm thu đúng =
// **`git commit --amend` TRƯỚC, rồi `npm test`** — xanh trước commit không
// chứng minh gì cho trạng thái sau commit.
//
// 🟥 **FIX-2 · CI test không có `../lucky-player-ext` sibling.** Script
// pandora-atlas fail-loud khi thiếu LPP repo (Rule 13 trong script). test.yml
// dùng `actions/checkout@v4` chỉ lấy lucky-crm; ext repo tách riêng ở
// `jasonjosie-droid/luckyplayer-ext` (private, cần `EXT_REPO_PAT` mà secret
// chưa set — cùng lý do deploy.yml WARN "Skipped atlas freshness check").
//
// Cách xử: guard **tự phát hiện LPP**. Có ⇒ full check (chỉ strip 2 origin
// fields). Thiếu ⇒ chạy script với `--allow-missing`, và strip THÊM các
// section chỉ có ở LPP (`lppFiles`, `lppColumns`, `cards`, `drift` +
// `counts.{lpp*, cards, drift}`) — vẫn bắt drift lucky-crm (100% drift
// trong kỳ này đến giờ đều ở lucky-crm), chỉ mù với drift bên LPP repo.
// Guard mù một phần **tốt hơn nhiều** guard không chạy được (SKIP hoàn toàn
// như deploy hiện tại).

import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const COMMITTED = join(ROOT, 'src', 'lib', 'pandora', 'atlas.generated.json');
const SCRIPT = join(ROOT, 'scripts', 'pandora-atlas.mjs');
const UPDATE = process.env.UPDATE_ATLAS_SNAPSHOT === '1';
const TAG = '[pandora-atlas-fresh]';

// FIX-2: khớp cách script phát hiện LPP_ROOT (scripts/pandora-atlas.mjs:22-29).
// LPP_ROOT env override được phép; mặc định `../lucky-player-ext` sibling.
const LPP_ROOT_ENV = process.env.LPP_ROOT;
const LPP_ROOT = LPP_ROOT_ENV
  ? (LPP_ROOT_ENV.startsWith('/') || /^[a-zA-Z]:/.test(LPP_ROOT_ENV) ? LPP_ROOT_ENV : join(ROOT, LPP_ROOT_ENV))
  : join(ROOT, '..', 'lucky-player-ext');
const LPP_PRESENT = existsSync(LPP_ROOT);

let pass = 0, fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ HF-ATLAS · pandora atlas freshness');

if (!existsSync(COMMITTED)) {
  bad(`atlas commit KHÔNG tồn tại tại ${COMMITTED}`);
  process.exit(1);
}
if (!existsSync(SCRIPT)) {
  bad(`script sinh KHÔNG tồn tại tại ${SCRIPT}`);
  process.exit(1);
}

const tmpDir = mkdtempSync(join(tmpdir(), 'pandora-atlas-'));
const tmpOut = join(tmpDir, 'atlas.generated.json');

console.log(`${TAG} mode: ${LPP_PRESENT ? 'FULL (LPP present)' : 'PARTIAL (LPP missing — CI test job)'} · LPP_ROOT=${LPP_ROOT}`);

try {
  const scriptArgs = LPP_PRESENT ? [SCRIPT] : [SCRIPT, '--allow-missing'];
  const res = spawnSync(process.execPath, scriptArgs, {
    cwd: ROOT,
    env: { ...process.env, PANDORA_ATLAS_OUT: tmpOut },
    encoding: 'utf8',
  });
  if (res.status !== 0) {
    bad(`sinh atlas lỗi (exit ${res.status})\nstdout: ${res.stdout}\nstderr: ${res.stderr}`);
    process.exit(1);
  }
  if (!existsSync(tmpOut)) {
    bad(`script không tạo được file output ở ${tmpOut}`);
    process.exit(1);
  }

  const fresh = readFileSync(tmpOut, 'utf8');
  const committed = readFileSync(COMMITTED, 'utf8');

  // So nội dung LOẠI trường xuất xứ + (nếu LPP thiếu) LOẠI luôn section LPP.
  // Chuẩn hoá: parse → xoá field → JSON.stringify khuôn 2-space (khớp
  // scripts/pandora-atlas.mjs cuối file). Không đụng file thật, chỉ so tầng
  // bộ nhớ.
  const freshJson = JSON.parse(fresh);
  const commitJson = JSON.parse(committed);
  function normalize(a) {
    const { generatedAt: _1, gitSha: _2, ...rest } = a;
    if (!LPP_PRESENT) {
      // FIX-2: --allow-missing sinh LPP section rỗng; phải strip cả 2 phía
      // để so, không lệch giả. Cả top-level lẫn trong counts.
      delete rest.lppFiles;
      delete rest.lppColumns;
      delete rest.cards;
      delete rest.drift;
      // K14-s1-hotfix (2026-08-19): V5b của K14-s1 thêm `unreadable[]` — khi
      // LPP_ROOT thiếu, scanner ghi `LPP_ROOT_MISSING` + `accounts-ui.js ENOENT`
      // vào unreadable (đúng ý §8.2 — CẤM continue im lặng). Local có LPP ⇒
      // unreadable rỗng; CI thiếu LPP ⇒ unreadable = 2 mục. Cùng nhóm "LPP-
      // dependent sections" nên PARTIAL cũng strip.
      delete rest.unreadable;
      // K14-s3-FIX-1 (2026-08-19): scanLppBoundaryEdges phát cạnh boundary với
      // fromType='lpp-file' — khi LPP thiếu, các cạnh này biến mất, kéo theo
      // edges count, boundary count, totalLoad {edge,total} lệch giữa local có
      // LPP và CI thiếu LPP. Nhóm "LPP-boundary-dependent": strip edges lpp-file
      // trước khi so; totalLoad + count totalLoad* biến thiên theo boundary
      // nên cũng strip. Guard vẫn bắt drift lucky-crm (import/db/http/event
      // vẫn nguyên) — chỉ mù với thay đổi boundary LPP→LKCRM (đúng đối tượng
      // guard "atlas-fresh" không phủ được).
      if (Array.isArray(rest.edges)) {
        rest.edges = rest.edges.filter((e) => !(e.kind === 'boundary' && e.fromType === 'lpp-file'));
      }
      delete rest.totalLoad;
      if (rest.counts) {
        const c = { ...rest.counts };
        delete c.lppFiles; delete c.lppBackground; delete c.lppLibs;
        delete c.lppParsers; delete c.lppColumns; delete c.cards; delete c.drift;
        delete c.unreadable;
        // K14-s3-FIX-1: nhóm boundary/totalLoad phụ thuộc LPP
        delete c.edges;
        delete c.totalLoadEdge; delete c.totalLoadGate; delete c.totalLoadTotal;
        rest.counts = c;
      }
    }
    return JSON.stringify(rest, null, 2);
  }
  const match = normalize(freshJson) === normalize(commitJson);

  if (!match && UPDATE) {
    writeFileSync(COMMITTED, fresh);
    ok(`atlas UPDATED (UPDATE_ATLAS_SNAPSHOT=1) — ${fresh.length} bytes ghi vào ${COMMITTED.replace(ROOT + '/', '')}`);
  } else if (!match) {
    const freshPages = new Set(freshJson.pages.map((p) => p.href));
    const commitPages = new Set(commitJson.pages.map((p) => p.href));
    const freshApi = new Set(freshJson.apiRoutes.map((p) => p.path));
    const commitApi = new Set(commitJson.apiRoutes.map((p) => p.path));
    const pageAdd = [...freshPages].filter((x) => !commitPages.has(x));
    const pageDel = [...commitPages].filter((x) => !freshPages.has(x));
    const apiAdd = [...freshApi].filter((x) => !commitApi.has(x));
    const apiDel = [...commitApi].filter((x) => !freshApi.has(x));
    const pageHashChg = freshJson.pages.filter((p) => {
      const prev = commitJson.pages.find((q) => q.href === p.href);
      return prev && prev.hash !== p.hash;
    }).length;
    const apiHashChg = freshJson.apiRoutes.filter((p) => {
      const prev = commitJson.apiRoutes.find((q) => q.path === p.path);
      return prev && prev.hash !== p.hash;
    }).length;

    bad('atlas.generated.json LỆCH so với source (nợ regen)');
    console.error(`\n${TAG} phân loại delta:`);
    if (pageAdd.length) console.error(`  pages thêm  (${pageAdd.length}): ${pageAdd.slice(0, 8).join(' · ')}${pageAdd.length > 8 ? ' …' : ''}`);
    if (pageDel.length) console.error(`  pages xoá   (${pageDel.length}): ${pageDel.slice(0, 8).join(' · ')}${pageDel.length > 8 ? ' …' : ''}`);
    if (apiAdd.length)  console.error(`  api thêm    (${apiAdd.length}): ${apiAdd.slice(0, 8).join(' · ')}${apiAdd.length > 8 ? ' …' : ''}`);
    if (apiDel.length)  console.error(`  api xoá     (${apiDel.length}): ${apiDel.slice(0, 8).join(' · ')}${apiDel.length > 8 ? ' …' : ''}`);
    if (pageHashChg)    console.error(`  pages đổi hash: ${pageHashChg} file (sửa nội dung tại chỗ)`);
    if (apiHashChg)     console.error(`  api đổi hash:   ${apiHashChg} file (sửa nội dung tại chỗ)`);
    console.error(`\n${TAG} sửa: npm run pandora:atlas ; git add src/lib/pandora/atlas.generated.json`);
    console.error(`${TAG} hoặc chấp nhận có chủ đích: UPDATE_ATLAS_SNAPSHOT=1 npm test`);
  } else {
    ok(`atlas commit KHỚP source (${fresh.length} bytes) — không nợ regen`);
  }
} finally {
  try { rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}

// ═══════════════════════════════════════════════════════════════════════
// §ATLAS-PATH · guard hai vế (D283 · D203 · D264) — 27/08
//
// Ca gốc: run 32991776338 (Deploy dispatch trên f0f5dcc) fail ở bước
// `Assert atlas fresh` vì `scripts/pandora-atlas.mjs:360` neo path theo
// `join(ROOT, '..')` — outlier duy nhất trong 12 lời gọi `relative(...)` ở
// file. Cùng commit sinh ra hai bản kê khác nhau tuỳ thư mục CHA của repo
// (worker `lucky-crm/` vs CI `luckycrm-web/`). D283 chốt: atlas phải tái lập
// được từ mọi thư mục checkout ⇒ neo mọi path theo ROOT.
//
// Vế DỮ LIỆU  — atlas ĐÃ commit không chứa path leak (`../`) và không path
//               nào bắt đầu bằng basename thư mục repo (chống hồi quy phía
//               dữ liệu · rẻ, chạy mỗi test).
// Vế NGUỒN    — hàm sinh không còn lời gọi `relative(join(ROOT, '..'), …)`
//               (chống hồi quy phía nguồn · quan trọng hơn vì sửa atlas mà
//               để nguyên script thì regen sau nó quay lại · D264 strip
//               comment trước khi khớp).
// ═══════════════════════════════════════════════════════════════════════
console.log('');
console.log('▶ §ATLAS-PATH · path anchor guard (D283)');
{
  const REPO_BASENAME = basename(ROOT); // 'lucky-crm' (local) hoặc 'luckycrm-web' (CI)

  // ── Vế DỮ LIỆU · quét mọi chuỗi path trong atlas.generated.json ────
  // Walk toàn cây JSON, thu mọi giá trị chuỗi ở các field mang path
  // (`file`, `path`, `from`, `to`, `href` — hạt nhân của atlas). Không đếm
  // các chuỗi khác (hash, id, description) — chúng có thể chứa `../` hợp lệ
  // hoặc trùng basename ngẫu nhiên.
  const PATH_KEYS = new Set(['file', 'path', 'from', 'to', 'href']);
  const paths = [];
  function walk(node, key = null) {
    if (node == null) return;
    if (typeof node === 'string') {
      if (key && PATH_KEYS.has(key)) paths.push(node);
      return;
    }
    if (Array.isArray(node)) { for (const v of node) walk(v, key); return; }
    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, k);
    }
  }
  // Đọc lại atlas commit (đã có `committed` string ở phạm vi trên nhưng
  // block try/finally đóng scope; đọc lại để đứng độc lập, không phụ thuộc
  // biến của kiểm trước).
  const atlasCommit = JSON.parse(readFileSync(COMMITTED, 'utf8'));
  walk(atlasCommit);

  const withDotDot = paths.filter((p) => /(?:^|\/)\.\.\//.test(p));
  assert(withDotDot.length === 0,
    `[D283-DATA] không path nào chứa "../" (found: ${withDotDot.length}${withDotDot.length ? ' — ' + withDotDot.slice(0, 3).join(' · ') : ''})`);

  const withRepoBasename = paths.filter((p) => p.startsWith(REPO_BASENAME + '/') || p === REPO_BASENAME);
  assert(withRepoBasename.length === 0,
    `[D283-DATA] không path nào bắt đầu bằng basename thư mục repo (${REPO_BASENAME}) — found: ${withRepoBasename.length}${withRepoBasename.length ? ' — ' + withRepoBasename.slice(0, 3).join(' · ') : ''}`);

  // ── Vế NGUỒN · đọc pandora-atlas.mjs, strip comment (D264), grep ────
  // Chống hồi quy: hàm sinh không còn lời gọi `relative(join(ROOT, '..'), …)`.
  // Vế này ĐỎ = nợ regen sẽ tái xuất nếu ai đó copy-paste khuôn cũ; vế dữ
  // liệu chỉ ĐỎ SAU khi regen; vế nguồn bắt sớm hơn.
  function stripComments(src) {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
  }
  const scriptSrc = readFileSync(SCRIPT, 'utf8');
  const scriptCode = stripComments(scriptSrc);
  // Bắt cả biến thể (nhiều space, `path.join`, `../`): `relative(<something
  // that contains ROOT + ..>, …)`.
  const parentRootHits = [];
  const parentRootRe = /relative\s*\(\s*(?:path\s*\.\s*)?join\s*\(\s*ROOT\s*,\s*['"`]\.\.[`'"]\s*(?:,[^)]*)?\)\s*,/g;
  let m;
  while ((m = parentRootRe.exec(scriptCode))) parentRootHits.push(m[0]);
  assert(parentRootHits.length === 0,
    `[D283-SOURCE] không lời gọi relative(join(ROOT,'..'), …) trong pandora-atlas.mjs (found: ${parentRootHits.length}${parentRootHits.length ? ' — ' + parentRootHits.slice(0, 2).join(' · ') : ''})`);

  // ─── [D283-MTIME] · vế NGUỒN · FIX-1 PHA B (27/08) ─────────────
  // `scanCards()` KHÔNG được đọc `statSync(...).mtime` — mtime không phải hàm
  // của nội dung repo (CI checkout reset mọi mtime về giờ checkout). Trước
  // FIX-1 PHA B, `let updatedAt = null; try { updatedAt = statSync(p).mtime
  // .toISOString(); } catch {}` gây drift 3 cards[].updatedAt local vs CI.
  // Sửa: `const updatedAt = null;` (bodyHash cạnh trên đủ tín hiệu STALE_CARD).
  // Guard grep TOÀN file (đã strip comment · D264) cho `statSync(...).mtime`.
  const mtimeHits = [];
  const mtimeRe = /statSync\s*\([^)]*\)\s*\.mtime\b/g;
  let mm;
  while ((mm = mtimeRe.exec(scriptCode))) mtimeHits.push(mm[0]);
  assert(mtimeHits.length === 0,
    `[D283-MTIME] pandora-atlas.mjs 0 lời gọi statSync(…).mtime — mtime không phải hàm nội dung repo (found: ${mtimeHits.length}${mtimeHits.length ? ' — ' + mtimeHits.slice(0, 2).join(' · ') : ''})`);
}

// ═══════════════════════════════════════════════════════════════════════
// §ATLAS-PATH FIX-1 PHA B · [D284-CLEAN] · vế CHẶN LỚP BỆNH — 27/08
//
// Ca gốc: hash `src/config.js` trong atlas ghi bytes của WORKING TREE bẩn
// (token live nhét vào chỗ vốn để chuỗi rỗng), khác git blob commit → CI đọc
// git blob không bao giờ khớp. Sửa 1 site (D284 PHA A: token ra khỏi cây
// tracked ext) không đóng lớp bệnh — lần sau ai đó nhét gì khác vào file
// tracked cũng tái phát. Guard này chặn tại nguồn: bản kê CHỈ HỢP LỆ khi cây
// được quét SẠCH. Chạy `git status --porcelain` trong LPP_ROOT; có file
// tracked bẩn ⇒ ĐỎ, kèm tên file.
//
// §K14-A-MERGE · vế MỞ RỘNG Q83 (MASTER quyết 27/08, ghép vào ⑤ · D287):
// vế trên chỉ đếm tracked-dirty. Một file nguồn UNTRACKED (`??`) dưới
// `LPP_ROOT/src/` với đuôi {`.js`, `.mjs`, `.ts`} vẫn được `scanLpp` duyệt
// bằng filesystem → bản kê lệch giữa máy có file / máy không có file. Cùng
// lớp bệnh D283. Nới đúng vế: `??` dưới `src/` + đuôi nguồn ⇒ ĐỎ; `??` ở
// gốc repo hoặc đuôi khác vẫn THA (đó là quyền vận hành, không ảnh hưởng
// scan). Message ĐỎ nêu file lạ + trỏ chuỗi thao tác (git-add hoặc gitignore).
//
// 🟥 Bỏ qua ÊM khi LPP_ROOT vắng (CI test job không có ext sibling · thà mù
// một vế còn hơn dựng lỗi mới ở môi trường không có ext).
// ═══════════════════════════════════════════════════════════════════════
console.log('');
console.log('▶ §ATLAS-PATH · [D284-CLEAN] · repo ext phải sạch trước khi quét');
{
  if (!LPP_PRESENT) {
    ok(`[D284-CLEAN] SKIP — LPP_ROOT vắng (${LPP_ROOT}) · guard chỉ áp môi trường có ext sibling`);
  } else {
    const res = spawnSync('git', ['status', '--porcelain'], {
      cwd: LPP_ROOT,
      encoding: 'utf8',
    });
    if (res.error || res.status !== 0) {
      bad(`[D284-CLEAN] không chạy được git status trong LPP_ROOT (${LPP_ROOT}) — status=${res.status} err=${res.error?.message || 'none'}`);
    } else {
      // `git status --porcelain` XY-format:
      //   ' M path'  = tracked & modified in worktree
      //   'MM path'  = staged + more mods
      //   '?? path'  = untracked
      //   '!! path'  = ignored (thường không xuất hiện trừ khi --ignored)
      const lines = res.stdout.split('\n').filter((l) => l.length >= 3);
      // Vế 1: tracked-dirty (mọi XY KHÔNG phải `??`/`!!`)
      const dirtyLines = lines.filter((line) => {
        const xy = line.slice(0, 2);
        return xy !== '??' && xy !== '!!';
      });
      if (dirtyLines.length === 0) {
        ok(`[D284-CLEAN] LPP_ROOT sạch (0 file tracked bẩn) — bản kê hợp lệ`);
      } else {
        bad(`[D284-CLEAN] LPP_ROOT có ${dirtyLines.length} file tracked bẩn — bản kê không tái lập được:\n    ${dirtyLines.join('\n    ')}`);
      }
      // Vế 2 (Q83 · §K14-A-MERGE 27/08): untracked NGUỒN dưới `src/`
      // XY-format `?? path`: cắt bỏ 3 ký tự đầu, unquote nếu là chuỗi có
      // dấu (git quote path chứa space/utf8).
      const untrackedSource = [];
      for (const line of lines) {
        if (line.slice(0, 2) !== '??') continue;
        let raw = line.slice(3);
        if (raw.startsWith('"') && raw.endsWith('"')) {
          try { raw = JSON.parse(raw); } catch { /* keep raw */ }
        }
        const norm = raw.replace(/\\/g, '/');
        if (!norm.startsWith('src/')) continue;
        if (!/\.(js|mjs|ts)$/i.test(norm)) continue;
        untrackedSource.push(norm);
      }
      if (untrackedSource.length === 0) {
        ok(`[D284-CLEAN] LPP_ROOT không có file nguồn untracked dưới src/ (bản kê giữa máy khớp)`);
      } else {
        bad(`[D284-CLEAN] LPP_ROOT có ${untrackedSource.length} file nguồn untracked dưới cây quét (src/**/{js,mjs,ts}) — bản kê sẽ lệch giữa máy (D283/D284 · Q83 · §K14-A-MERGE):\n    ${untrackedSource.join('\n    ')}\n  → git add (nếu là code cần tracked) hoặc .gitignore (nếu là artifact local)`);
      }
    }
  }
}

console.log('');
console.log('==================================');
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
