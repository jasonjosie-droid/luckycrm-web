// HF-SNAPSHOT-DEDUPE-FIX-1 · GUARD scripts-prod-imports (D144 · luật 11 · 18/08).
//
// Ca gốc: `dedupe-billing-snapshots.mjs` import `../src/lib/billing-snapshot/
// dedupe.mjs` chạy chết trên droplet với `ERR_MODULE_NOT_FOUND`. Dockerfile
// runner copy `.next · public · node_modules · package.json · prisma · scripts
// · next.config.mjs` — KHÔNG có `src/`. Ứng dụng chạy được vì logic ở dạng
// bundle trong `.next`; script đứng NGOÀI bundle nên `import '../src/lib/…'`
// không phân giải được.
//
// 🟥 Là HỌ, không phải ca lẻ — đo được 3 script cùng bệnh:
//   · scripts/build-offer-tree-from-topads.mjs → src/lib/offers/parent-note.mjs
//   · scripts/dedupe-billing-snapshots.mjs     → src/lib/billing-snapshot/dedupe.mjs
//   · scripts/import-research-sheet.mjs        → src/lib/domain-normalize.mjs + src/lib/offers/parent-note.mjs
// ⇒ Luật 11: vá 1 chỗ rồi đi tiếp là chờ nó cắn lần thứ 4. Cơ chế = guard này.
//
// BẤT BIẾN neo:
//   (α) DƯƠNG · Dockerfile runner có dòng `COPY --from=builder ...:.../src/lib ./src/lib`.
//   (β) ÂM   · KHÔNG script nào import từ `../src/app/…` hay `../src/components/…`.
//              CHỈ được import từ `../src/lib/…` (đường được đóng gói).
//   (γ) ĐỘ PHỦ (khuôn (l) K4c / (h) K7c-α) · Đếm MỌI `scripts/*.mjs` có import
//       tương đối ra khỏi scripts/; số script tồn tại == số script được chấm.
//       Cấm `continue` im lặng — thêm script mới mà quên list ⇒ không phân
//       loại được.
//
// 2 đột biến bắt buộc (V2 · dán RAW):
//   ① thêm script `scripts/mut-*.mjs` với `import from '../src/app/…'` ⇒ ĐỎ (β)
//   ② xoá dòng COPY src/lib khỏi Dockerfile                            ⇒ ĐỎ (α)

import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SCRIPTS_DIR = resolve(ROOT, 'scripts');
const DOCKERFILE = resolve(ROOT, 'Dockerfile');

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => cond ? okLog(msg) : badLog(msg);
const read = (p) => readFileSync(p, 'utf8');

// stripComments — cùng khuôn với các guard khác (giữ vị trí ký tự).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// (α) DƯƠNG · Dockerfile runner copy src/lib
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(α) DƯƠNG · Dockerfile runner COPY src/lib');

{
  const df = read(DOCKERFILE);
  // Neo cả hai vế: từ builder, đích ./src/lib. Không dùng `\b` sau `/lib` — `/`
  // là non-word. Neo bằng khoảng trắng/kết dòng ở vế đích.
  const copyLibRe = /COPY\s+--from=builder[^\n]*\/app\/src\/lib\s+\.\/src\/lib(\s|$)/;
  assert(copyLibRe.test(df), 'Dockerfile có dòng COPY /app/src/lib ./src/lib ở runner');
  // ÂM: KHÔNG copy src/app hoặc src/components (đóng gói dư thừa bề mặt).
  const badApp = /COPY\s+--from=builder[^\n]*\/app\/src\/app\s+/;
  const badComp = /COPY\s+--from=builder[^\n]*\/app\/src\/components\s+/;
  assert(!badApp.test(df), 'ÂM · Dockerfile KHÔNG copy src/app (script không cần, mở bề mặt)');
  assert(!badComp.test(df), 'ÂM · Dockerfile KHÔNG copy src/components (script không cần)');
  // ÂM · CẤM copy nguyên `/app/src` (bao gồm cả app/components).
  const badAllSrc = /COPY\s+--from=builder[^\n]*\/app\/src\s+\.\/src(\s|$)/;
  assert(!badAllSrc.test(df), 'ÂM · Dockerfile KHÔNG copy toàn bộ /app/src (chỉ /app/src/lib)');
}

// ─────────────────────────────────────────────────────────────────────────────
// (β) + (γ) · ĐỘ PHỦ + import chỉ từ src/lib
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(β)+(γ) · MỌI scripts/*.mjs · import chỉ từ ../src/lib/');

const allScripts = readdirSync(SCRIPTS_DIR)
  .filter((f) => f.endsWith('.mjs'))
  .sort();
assert(allScripts.length > 0, `SCRIPTS_DIR có ít nhất 1 script (đo: ${allScripts.length})`);

// Trích MỌI import tương đối ra khỏi scripts/ (bắt đầu bằng `../`). Không
// dùng regex bừa — neo dạng thật của `import ... from '../...'` sau khi bỏ
// comment (import ở đầu file thường, không có `import()` dynamic trong scripts).
function extractRelativeParentImports(src) {
  const stripped = stripComments(src);
  const out = [];
  // Bắt cả `import x from '..'` và `import '..'` (side-effect). Không bắt
  // dynamic import (scripts hiện có 0 case).
  const re = /import\s+(?:[\w*{}\s,]+\s+from\s+)?['"](\.\.\/[^'"]+)['"]/g;
  let m;
  while ((m = re.exec(stripped)) !== null) out.push(m[1]);
  return out;
}

// Phân loại từng script: có import cha (`../…`) hay không; nếu có, mọi
// đường dẫn phải nằm dưới `../src/lib/` (đường được đóng gói).
const analyzed = [];
const violators = [];
for (const name of allScripts) {
  const src = read(resolve(SCRIPTS_DIR, name));
  const parentImports = extractRelativeParentImports(src);
  analyzed.push(name);
  if (parentImports.length === 0) continue;
  for (const imp of parentImports) {
    // Chuẩn: `../src/lib/…`. Bất cứ gì khác đều là vi phạm β.
    if (!imp.startsWith('../src/lib/')) {
      violators.push({ script: name, importPath: imp });
    }
  }
}

// (γ) ĐỘ PHỦ — số script phân tích == số script tồn tại (thêm script mới mà
// quên phân loại ⇒ không thể lọt).
assert(analyzed.length === allScripts.length,
  `ĐỘ PHỦ · script phân tích=${analyzed.length} = script tồn tại=${allScripts.length}`);

// (β) 0 vi phạm — mọi import cha đều dưới ../src/lib/
if (violators.length > 0) {
  for (const v of violators) {
    console.log(`     · vi phạm: ${v.script} → ${v.importPath}`);
  }
}
assert(violators.length === 0,
  `ÂM · 0 script import ra ngoài ../src/lib/ (đo được: ${violators.length} vi phạm)`);

// Mặt DƯƠNG: có ít nhất một script THẬT SỰ dùng đường ../src/lib/... để
// đảm bảo Dockerfile copy `src/lib` không phải "vô ích". Nếu 0 script dùng
// thì phải xoá dòng copy — YAGNI.
const usersOfLib = analyzed.filter((name) => {
  const src = read(resolve(SCRIPTS_DIR, name));
  const imps = extractRelativeParentImports(src);
  return imps.some((p) => p.startsWith('../src/lib/'));
});
assert(usersOfLib.length >= 1,
  `DƯƠNG · ≥1 script THẬT SỰ import ../src/lib/... (đo: ${usersOfLib.length} — nếu 0 thì xoá dòng COPY, YAGNI)`);

// ─────────────────────────────────────────────────────────────────────────────
console.log('');
console.log('==================================');
console.log(`  ${pass} pass / ${fail} fail`);
console.log('==================================');
