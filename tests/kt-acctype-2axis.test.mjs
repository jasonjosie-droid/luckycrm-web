// §ACCTYPE-2AXIS · GUARD KHỐI (V7) · D260 · D257 · D223 (25/08).
//
// Đọc SOURCE THẬT (readFileSync) + hàm thuần import (luật 8d · E13). Guard TUYỆT
// ĐỐI (luật 8c · không so HEAD~). Assertion neo BẰNG VỊ TRÍ + \b (T4 · §K7c-α-FIX-2).
//
// 16 ASSERTION (SỬA PROMPT-1 + SP-2 + SP-3):
//   (A) Hành vi helper — pay-responsibility.mjs (1-6)
//   (B) Guard nguồn (7-11b)
//   (C) V5-thêm (12-16)
//
// 7 ĐỘT BIẾN ⓐ-ⓚ khai ở ship report — kèm dòng test này DÙNG hàm/regex để canh.

import { readFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PAY_RESPONSIBILITIES,
  isPayResponsibility,
} from '../src/lib/taxonomy/pay-responsibility.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SRC = resolve(ROOT, 'src');
const WRITER_ADS_COST = resolve(SRC, 'lib/aos-sheet/writers/ads-cost.ts');
const SYNC_UPSERT = resolve(SRC, 'lib/sync-upsert.ts');
const ROUTE_ACCOUNTS_BULK = resolve(SRC, 'app/api/accounts/bulk/route.ts');
const SCHEMA = resolve(ROOT, 'prisma/schema.prisma');
const MIGRATION_NEW = resolve(ROOT, 'prisma/migrations/20260825000000_kt_acctype_2axis/migration.sql');
const MIGRATIONS_DIR = resolve(ROOT, 'prisma/migrations');

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => cond ? okLog(msg) : badLog(msg);
const read = (p) => readFileSync(p, 'utf8');

// stripComments — GIỮ VỊ TRÍ ký tự bằng cách replace nội dung comment bằng spaces
// cùng chiều dài (để regex neo cột 0 / vị trí vẫn khớp).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

function walk(dir, ext, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, ext, out);
    else if (ext.some((e) => p.endsWith(e))) out.push(p);
  }
  return out;
}

console.log('\n§ACCTYPE-2AXIS · GUARD KHỐI (V7)\n');

// ═══════════════════════════════════════════════════════════════════════════
// (A) HÀNH VI HELPER · pay-responsibility.mjs
// ═══════════════════════════════════════════════════════════════════════════
console.log('(A) Helper pay-responsibility.mjs — bảng mã đóng hai giá trị:');

// 1. Giá trị 'Ngưỡng'
assert(isPayResponsibility('Ngưỡng') === true, '1. isPayResponsibility("Ngưỡng") === true');

// 2. Giá trị 'Thanh Toán Đầy Đủ'
assert(isPayResponsibility('Thanh Toán Đầy Đủ') === true, '2. isPayResponsibility("Thanh Toán Đầy Đủ") === true');

// 3. Bẫy D255/D260 GUARD — tên CHỨA 'Ngưỡng' nhưng KHÁC chuỗi
assert(isPayResponsibility('Ngưỡng (TKCN)') === false, '3. isPayResponsibility("Ngưỡng (TKCN)") === false (bẫy D255 GUARD)');
assert(isPayResponsibility('ngưỡng') === false, '3b. isPayResponsibility("ngưỡng") === false (khác case)');

// 4. null / undefined
assert(isPayResponsibility(null) === false, '4a. isPayResponsibility(null) === false');
assert(isPayResponsibility(undefined) === false, '4b. isPayResponsibility(undefined) === false');
assert(isPayResponsibility('') === false, '4c. isPayResponsibility("") === false');

// 5. Giá trị lạ
assert(isPayResponsibility('Full Payment') === false, '5. isPayResponsibility("Full Payment") === false');
assert(isPayResponsibility('Invoice') === false, '5b. isPayResponsibility("Invoice") === false (Invoice là Loại TK, không phải trục)');

// 6. Mảng ĐÓNG BĂNG
let mutationThrew = false;
try { PAY_RESPONSIBILITIES.push('LạMớI'); } catch { mutationThrew = true; }
assert(mutationThrew || PAY_RESPONSIBILITIES.length === 2, '6. PAY_RESPONSIBILITIES bị freeze (mutation throws hoặc bị bỏ)');
assert(PAY_RESPONSIBILITIES.length === 2, '6b. PAY_RESPONSIBILITIES đúng 2 giá trị');

// ═══════════════════════════════════════════════════════════════════════════
// (B) GUARD NGUỒN · đọc SOURCE THẬT
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n(B) Guard nguồn — writers/ads-cost.ts + toàn src/:');

// 7. writers/ads-cost.ts KHÔNG so chuỗi 'Ngưỡng' trên accountType/loaiTk để quyết Bonus
const writerSrc = read(WRITER_ADS_COST);
const writerStripped = stripComments(writerSrc);
// Đếm so chuỗi 'Ngưỡng' KHÔNG qua payResponsibility. Cả 4 pattern: `=== 'Ngưỡng'`,
// `!== 'Ngưỡng'`, `== 'Ngưỡng'`, `!= 'Ngưỡng'`. Trong logic (đã strip comment),
// mỗi lần xuất hiện phải là `acc.payResponsibility === 'Ngưỡng'`.
const nguongCompareCount = (writerStripped.match(/[=!]==?\s*['"]Ngưỡng['"]/g) || []).length;
const nguongOnPayRespCount = (writerStripped.match(/acc\.payResponsibility\s*[=!]==?\s*['"]Ngưỡng['"]/g) || []).length;
assert(
  nguongCompareCount > 0 && nguongCompareCount === nguongOnPayRespCount,
  `7. writers/ads-cost.ts mọi so chuỗi 'Ngưỡng' đọc acc.payResponsibility (${nguongOnPayRespCount}/${nguongCompareCount})`,
);
// Vế phụ 7: KHÔNG có `loaiTk === 'Ngưỡng'` hoặc `accountType === 'Ngưỡng'` trong logic.
const loaiTkNguongCount = (writerStripped.match(/(loaiTk|accountType)\s*[=!]==?\s*['"]Ngưỡng['"]/g) || []).length;
assert(loaiTkNguongCount === 0, `7b. writers/ads-cost.ts 0 lần so 'Ngưỡng' trên loaiTk/accountType (${loaiTkNguongCount})`);

// 8. Toàn src/ 0 lần startsWith('Ngưỡng') · includes('Ngưỡng') trên loại TK
const tsFiles = walk(SRC, ['.ts', '.tsx', '.mjs']);
let startsWithHits = 0;
for (const f of tsFiles) {
  const stripped = stripComments(read(f));
  if (/\.startsWith\(['"]Ngưỡng['"]\)/.test(stripped)) startsWithHits++;
  if (/\.includes\(['"]Ngưỡng['"]\)/.test(stripped)) startsWithHits++;
}
assert(startsWithHits === 0, `8. src/ 0 lần .startsWith/.includes('Ngưỡng') (${startsWithHits})`);

// 9. 0 CHECK constraint / enum đóng / hằng liệt Loại TK trong src/ + schema.prisma
const schemaSrc = read(SCHEMA);
const checkConstraintHits =
  (schemaSrc.match(/CHECK\s*\([^)]*accountType[^)]*\)/gi) || []).length;
assert(checkConstraintHits === 0, `9a. schema.prisma 0 CHECK constraint trên accountType (${checkConstraintHits})`);
// Hằng liệt Loại TK trong src/ — kiểm bằng regex "const ... = ['Invoice', 'Ngưỡng', 'Thường', 'MCC']" hoặc tương tự.
let literalListHits = 0;
for (const f of tsFiles) {
  const stripped = stripComments(read(f));
  // Mảng chứa cả 3+ giá trị Loại TK CŨ liền nhau (Invoice + Ngưỡng + Thường + MCC).
  if (/\[[^\]]*['"]Invoice['"][^\]]*['"]Ngưỡng['"][^\]]*['"]Thường['"][^\]]*['"]MCC['"]/.test(stripped)) literalListHits++;
}
assert(literalListHits === 0, `9b. src/ 0 hằng liệt Loại TK cũ (Invoice+Ngưỡng+Thường+MCC) (${literalListHits})`);

// 10. Route /api/accounts/bulk từ chối `assign-account-type` khi CID chưa có trục nhưng thiếu `responsibility`
const routeSrc = read(ROUTE_ACCOUNTS_BULK);
const routeStripped = stripComments(routeSrc);
assert(
  /isPayResponsibility\s*\(\s*responsibility\s*\)/.test(routeStripped),
  '10a. /api/accounts/bulk gọi isPayResponsibility(responsibility) để validate',
);
assert(
  /responsibility-required/.test(routeStripped),
  '10b. /api/accounts/bulk trả error "responsibility-required" khi thiếu (D203 vế server)',
);
assert(
  /payResponsibility:\s*null/.test(routeStripped),
  '10c. /api/accounts/bulk lọc CID payResponsibility=null để đòi client gửi kèm',
);

// 11. `Thường` chỉ được phép trong LOGIC của sync-upsert.ts (REMAP), NOT ở nơi khác
let thuongLogicHits = 0;
const thuongLogicFiles = [];
for (const f of tsFiles) {
  const stripped = stripComments(read(f));
  if (/['"]Thường['"]/.test(stripped)) {
    thuongLogicHits++;
    thuongLogicFiles.push(f.replace(SRC, 'src'));
  }
}
// Cho phép DUY NHẤT sync-upsert.ts (remap logic).
const allowedThuong = ['src/lib/sync-upsert.ts', 'src\\lib\\sync-upsert.ts'];
const forbidden = thuongLogicFiles.filter((f) => !allowedThuong.some((a) => f.replace(/\\/g, '/').endsWith(a.replace(/\\/g, '/'))));
assert(
  forbidden.length === 0,
  `11. src/ chỉ file cho phép chứa 'Thường' trong LOGIC (sync-upsert.ts remap); vi phạm: ${forbidden.join(', ') || '(none)'}`,
);
// Vế 11 phụ: schema.prisma 0 chuỗi 'Thường' trong LOGIC (comment vẫn OK).
// Schema Prisma comment cú pháp là `//` — dùng stripComments áp `//`.
const schemaStripped = stripComments(schemaSrc);
const schemaThuongHits = (schemaStripped.match(/['"]Thường['"]/g) || []).length;
assert(schemaThuongHits === 0, `11-schema. prisma/schema.prisma 0 chuỗi 'Thường' trong LOGIC (${schemaThuongHits})`);

// 11b. prisma/migrations/ có ĐÚNG 1 dòng chứa 'Thường' (migration cũ 20260815020000) và
// migration MỚI của khối tồn tại nhưng KHÔNG có 'Thường' trong seed row (chỉ trong UPDATE).
let migrationsThuongLines = 0;
let oldSeedFile = null;
const migrationsFiles = walk(MIGRATIONS_DIR, ['.sql']);
for (const f of migrationsFiles) {
  const lines = read(f).split('\n');
  for (const line of lines) {
    if (/'Thường'/.test(line)) {
      migrationsThuongLines++;
      if (f.includes('20260815020000')) oldSeedFile = f;
    }
  }
}
// Migration cũ (20260815020000): 1 dòng seed 'Thường'.
// Migration mới (20260825000000): 2 dòng UPDATE dùng 'Thường' (WHERE accountType IN ('Ngưỡng','Thường')).
// Tổng = 3, không cấm thêm dòng trong migration MỚI vì đó là DI TRÚ.
assert(oldSeedFile !== null, `11b-1. Migration cũ 20260815020000 vẫn giữ dòng seed 'Thường' (chưa bị sửa)`);
assert(migrationsThuongLines >= 1, `11b-2. prisma/migrations/ có ≥1 dòng 'Thường' (${migrationsThuongLines})`);

// ═══════════════════════════════════════════════════════════════════════════
// (C) V5-thêm assertion — SP-2 12·13·14·15·16
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n(C) V5-thêm — GoogleAdsAccount.payResponsibility · migration · @default:');

// 12. GoogleAdsAccount có cột payResponsibility; Taxonomy KHÔNG có cột đó
const gaModelMatch = schemaSrc.match(/model GoogleAdsAccount\s*\{[\s\S]*?\n\}/);
assert(
  gaModelMatch && /payResponsibility\s+String\?/.test(gaModelMatch[0]),
  '12a. GoogleAdsAccount có cột `payResponsibility String?`',
);
const taxModelMatch = schemaSrc.match(/model Taxonomy\s*\{[\s\S]*?\n\}/);
assert(
  taxModelMatch && !/payResponsibility/.test(taxModelMatch[0]),
  '12b. Taxonomy KHÔNG có cột payResponsibility (D260 · trục về TÀI KHOẢN)',
);

// 13. Đã kiểm ở assertion 7 (writer đọc acc.payResponsibility). Re-affirm.
const writerBonusReads = (writerStripped.match(/acc\.payResponsibility/g) || []).length;
assert(writerBonusReads >= 2, `13. writers/ads-cost.ts đọc acc.payResponsibility ≥2 lần (thực: ${writerBonusReads} — hai nhánh Bonus)`);

// 14. Migration MỚI có UPDATE gộp 'Ngưỡng','Thường' → 'TKCN' cho GoogleAdsAccount và CampaignTopup
const migrationNewSrc = read(MIGRATION_NEW);
assert(
  /UPDATE\s+"GoogleAdsAccount"\s+SET\s+"accountType"\s*=\s*'TKCN'\s+WHERE\s+"accountType"\s+IN\s*\(\s*'Ngưỡng'\s*,\s*'Thường'\s*\)/i.test(migrationNewSrc),
  '14a. Migration MỚI UPDATE GoogleAdsAccount.accountType gộp Ngưỡng+Thường → TKCN',
);
assert(
  /UPDATE\s+"CampaignTopup"\s+SET\s+"accountType"\s*=\s*'TKCN'\s+WHERE\s+"accountType"\s+IN\s*\(\s*'Ngưỡng'\s*,\s*'Thường'\s*\)/i.test(migrationNewSrc),
  '14b. Migration MỚI UPDATE CampaignTopup.accountType gộp Ngưỡng+Thường → TKCN',
);

// 15. CampaignTopup.accountType @default = 'TKCN'
const ctModelMatch = schemaSrc.match(/model CampaignTopup\s*\{[\s\S]*?\n\}/);
assert(
  ctModelMatch && /accountType\s+String\s+@default\("TKCN"\)/.test(ctModelMatch[0]),
  '15. CampaignTopup.accountType @default("TKCN")',
);
// Vế phụ: migration MỚI có ALTER TABLE ALTER COLUMN accountType SET DEFAULT 'TKCN'
assert(
  /ALTER\s+TABLE\s+"CampaignTopup"\s+ALTER\s+COLUMN\s+"accountType"\s+SET\s+DEFAULT\s+'TKCN'/i.test(migrationNewSrc),
  '15b. Migration MỚI ALTER TABLE CampaignTopup SET DEFAULT TKCN',
);

// 16. Migration MỚI backfill payResponsibility cho MỌI nhánh (Ngưỡng · Invoice/Thường/MCC · NULL)
assert(
  /UPDATE\s+"GoogleAdsAccount"[\s\S]*?SET\s+"payResponsibility"\s*=\s*'Ngưỡng'[\s\S]*?WHERE\s+"accountType"\s*=\s*'Ngưỡng'/i.test(migrationNewSrc),
  '16a. Migration MỚI backfill Ngưỡng → Ngưỡng',
);
assert(
  /UPDATE\s+"GoogleAdsAccount"[\s\S]*?SET\s+"payResponsibility"\s*=\s*'Thanh Toán Đầy Đủ'[\s\S]*?WHERE\s+"accountType"\s+IN\s*\(\s*'Invoice'[\s\S]*?'MCC'\s*\)/i.test(migrationNewSrc),
  '16b. Migration MỚI backfill Invoice/Thường/MCC → Thanh Toán Đầy Đủ',
);
assert(
  /UPDATE\s+"GoogleAdsAccount"[\s\S]*?SET\s+"payResponsibility"\s*=\s*'Ngưỡng'[\s\S]*?WHERE\s+"accountType"\s+IS\s+NULL/i.test(migrationNewSrc),
  '16c. Migration MỚI backfill NULL → Ngưỡng (D223)',
);

// ═══════════════════════════════════════════════════════════════════════════
console.log(`\n§ACCTYPE-2AXIS · pass: ${pass} · fail: ${fail}\n`);
if (fail > 0) process.exit(1);
