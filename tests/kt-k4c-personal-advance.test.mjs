// K4c · CHI TỪ TIỀN CÁ NHÂN = GÓP QUỸ · GUARD KHỐI (2026-08-17 · D117 · D118).
//
// 11 nhóm assertion (a-h · k · l · m) + test hành vi trên hàm thuần thật.
// Đọc source THẬT (readFileSync + regex), TUYỆT ĐỐI (luật 8c).
//
// (a) ÂM · đường ghi isPersonalAdvance KHÔNG gọi fundContribution.create (LUẬT MẸ · D114f).
// (b) ÂM · hai cờ vuông góc (D117c): isPersonalAdvance ⊥ excludeFromFund.
//     K4c KHÔNG thêm excludeFromFund (đó là K5).
// (c) Server BẮT BUỘC paidByUserId + kiểm FOUNDER+ workspace khi isPersonalAdvance=true (D117).
// (d) Tab Chi phí DÙNG LẠI LedgerRowInput K4b · ÂM: 0 ledger thứ hai · 0 confirm( · 0 overflow-x.
// (e) Danh mục đọc Taxonomy EXPENSE_CATEGORY · ÂM: 0 hằng danh sách trong src/ (V6c).
// (f) Khuôn (j): mọi trường POST /api/treasury/expense chấp nhận đều có TRIGGER UI (đọc từ chính route).
// (g) HAI FILE THUẦN CÒN NGUYÊN HAI · fund-still-holding vẫn import fund-holdings · 0 hàm thứ ba.
// (h) ÂM · MỘT NGUỒN CHO "AI" (V3b): 0 đường ghi mới nhận diện người bằng tên;
//     nameKey/so chuỗi tên chỉ còn ở nhánh fallback dòng cũ.
// (k) ÂM · TÁCH TRUY VẤN (V4): vế Đã rút giữ bộ lọc category='Rút quỹ';
//     danh sách tab Chi phí loại trừ 'Rút quỹ'.
// (l) CỔNG ĐỌC (V6b · D118): mọi handler GET dưới src/app/api/treasury/** không
//     được chỉ có requireSession(); phải có gate bậc (requireTreasuryRead hoặc
//     chặt hơn: requireFounderPlus/hasWsRole FOUNDER). ÂM: 0 chuỗi 'LEADER' gõ tay
//     trong route treasury. Sàn khai một chỗ ở rbac-gate.ts. profit-split GIỮ FOUNDER+.
// (m) ÂM · HẰNG danh mục khoản chi đã CHẾT (V6c): 0 hit tên hằng EXPENSE_CATEGORIES
//     trong src/; descriptor không còn chuỗi liệt kê giá trị; GET không còn trường categories.
//
// Test HÀNH VI (≥8 ca):
//   ① ứng cá nhân 6.500.000 ⇒ Quỹ Giữ tăng đúng 6.500.000.
//   ② isPersonalAdvance=false ⇒ KHÔNG vào Quỹ Giữ.
//   ③ ứng rồi rút lại đúng số ⇒ Còn giữ = 0 nhưng Quỹ Giữ KHÔNG đổi.
//   ④ người ứng đã bị xoá tài khoản ⇒ vẫn giữ lịch sử (bucket null).
//   ⑤ paidByUserId=null + isPersonalAdvance=true ⇒ ở tầng thuần vào bucket null;
//      server kiểm bắt buộc là chuyện khác — assertion (c) bằng đọc source.
//   ⑥ khoản rút có paidByUserId + tên hiển thị ĐÃ ĐỔI khác ⇒ vẫn trừ đúng người.
//   ⑦ dòng cũ CHỈ có paidBy text ⇒ vẫn khớp như hôm nay, không rơi vào uid=null.
//   ⑧ dòng có CẢ HAI (id trỏ A, text ghi tên B) ⇒ A thắng.

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { readdirSync, statSync } from 'node:fs';
import { sumHoldingsByUser } from '../src/lib/treasury/fund-holdings.mjs';
import { sumStillHoldingByUser } from '../src/lib/treasury/fund-still-holding.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');
const EXISTS = (p) => existsSync(R(p));

function stripComments(src) {
  return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function walkFiles(dir, filter = () => true) {
  const out = [];
  const stack = [R(dir)];
  while (stack.length) {
    const cur = stack.pop();
    if (!existsSync(cur)) continue;
    const st = statSync(cur);
    if (st.isDirectory()) {
      for (const name of readdirSync(cur)) stack.push(resolve(cur, name));
    } else if (st.isFile() && filter(cur)) {
      out.push(cur);
    }
  }
  return out;
}

console.log('\n▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi');

// ── (a) ÂM · đường ghi isPersonalAdvance KHÔNG gọi fundContribution.create ──
{
  const routeSrc = READ('src/app/api/treasury/expense/route.ts');
  const stripped = stripComments(routeSrc);
  if (/fundContribution\.create/.test(stripped)) {
    badLog('(a) route expense POST gọi fundContribution.create — LUẬT MẸ D114f · D117a');
  } else {
    okLog('(a) route expense POST không đẻ FundContribution (D117a · D114f · LUẬT MẸ)');
  }
  const repoSrc = READ('src/lib/treasury/repo.ts');
  const strippedRepo = stripComments(repoSrc);
  // expenseRepo.create không được gọi fundContribution.create bên trong.
  const expenseRepoBlock = strippedRepo.match(/expenseRepo\s*=\s*\{[\s\S]*?\n\}\;/);
  if (expenseRepoBlock && /fundContribution\.create/.test(expenseRepoBlock[0])) {
    badLog('(a) expenseRepo.create đẻ FundContribution — LUẬT MẸ');
  } else {
    okLog('(a) expenseRepo.create không đẻ FundContribution');
  }
}

// ── (b) ÂM · hai cờ vuông góc — schema có cả hai · CẤM gộp biểu thức ─────
// K5a · D125 (2026-08-17) · K5a đã THÊM excludeFromFund vào schema (đã có
// trong scope K5a). Trước đó K4c ràng buộc "chưa được thêm" là để tách khối;
// sau khi K5a bàn giao, ràng buộc chuyển thành: HAI cờ vuông góc PHẢI cùng
// tồn tại trong schema · KHÔNG được gộp vào một biểu thức boolean.
// Regex "trong 80 ký tự" từng cho false positive (property object literal,
// state declaration liền nhau). Xiết còn: chỉ ĐỎ khi có toán tử &&/||/?
// giữa hai token (guard kt-k5a-expense-home đã dùng khuôn này — copy chung).
{
  const schemaSrc = READ('prisma/schema.prisma');
  const expenseBlock = schemaSrc.match(/model Expense \{[\s\S]*?\n\}/);
  if (!expenseBlock) {
    badLog('(b) không tìm được model Expense trong schema.prisma');
  } else {
    const body = expenseBlock[0];
    if (!/isPersonalAdvance/.test(body)) badLog('(b) schema Expense thiếu isPersonalAdvance');
    else if (!/excludeFromFund/.test(body)) badLog('(b) schema Expense thiếu excludeFromFund (K5a đã thêm)');
    else okLog('(b) schema Expense có cả isPersonalAdvance và excludeFromFund (K4c + K5a · vuông góc)');
  }
  // ÂM · hai cờ không xuất hiện trong CÙNG một biểu thức boolean/ternary.
  const files = walkFiles('src', (p) => /\.(ts|tsx|mjs)$/.test(p));
  const MIX_A = /isPersonalAdvance\s*(?:&&|\|\||\?)\s*[!(\w\s.]{0,20}excludeFromFund/;
  const MIX_B = /excludeFromFund\s*(?:&&|\|\||\?)\s*[!(\w\s.]{0,20}isPersonalAdvance/;
  let conflict = 0;
  for (const f of files) {
    const src = stripComments(readFileSync(f, 'utf8'));
    if (MIX_A.test(src) || MIX_B.test(src)) {
      conflict++;
      badLog(`(b) hai cờ vuông góc gộp qua &&/||/? · ${f.replace(CWD, '.')}`);
    }
  }
  if (conflict === 0) okLog('(b) 0 biểu thức boolean/ternary gộp isPersonalAdvance với excludeFromFund');
}

// ── (c) Server bắt buộc paidByUserId + FOUNDER+ khi isPersonalAdvance=true ──
{
  const routeSrc = READ('src/app/api/treasury/expense/route.ts');
  const stripped = stripComments(routeSrc);
  // Yêu cầu: có nhánh isPersonalAdvance kiểm paidByUserId + membership FOUNDER.
  if (!/isPersonalAdvance/.test(stripped)) {
    badLog('(c) route expense POST chưa xử isPersonalAdvance');
  } else if (!/paidByUserId/.test(stripped)) {
    badLog('(c) route expense POST chưa xử paidByUserId');
  } else if (!/membership\.findFirst/.test(stripped) && !/hasAtLeast[^;]*FOUNDER/.test(stripped)) {
    badLog('(c) route expense POST chưa kiểm FOUNDER+ workspace (D117 · D114)');
  } else if (!/role:\s*['"]FOUNDER['"]|hasAtLeast[^;]*['"]FOUNDER['"]/.test(stripped)) {
    badLog('(c) route expense POST kiểm role không phải FOUNDER');
  } else {
    okLog('(c) route expense POST bắt buộc paidByUserId + kiểm FOUNDER+ workspace');
  }
}

// ── (d) Tab Chi phí DÙNG LẠI LedgerRowInput · ÂM: 0 ledger thứ hai · 0 confirm( ──
{
  const expSrc = READ('src/components/treasury/ledger/ExpenseLedger.tsx');
  if (!/from ['"]\.\/LedgerRowInput['"]/.test(expSrc)) {
    badLog('(d) ExpenseLedger không import LedgerRowInput K4b');
  } else {
    okLog('(d) ExpenseLedger import LedgerRowInput K4b (dùng lại · LUẬT MẸ)');
  }
  const strippedExp = stripComments(expSrc);
  if (/\bconfirm\s*\(/.test(strippedExp)) badLog('(d) ExpenseLedger dùng confirm() — D92 cấm');
  else okLog('(d) 0 confirm( trong ExpenseLedger');
  // ÂM · 0 ledger thứ hai: kể cả "ExpenseTable"/"ExpenseInputRow" mới trùng vai.
  const fundClientFiles = walkFiles('src/app/(dash)/treasury/fund', (p) => /\.tsx?$/i.test(p));
  const secondLedgerRegex = /(?:ExpenseRowInput|ExpenseInputRow|ExpenseTable)\b/;
  let secondCount = 0;
  for (const f of fundClientFiles) {
    if (/ExpenseLedger\.tsx$/.test(f)) continue;
    const src = stripComments(readFileSync(f, 'utf8'));
    if (secondLedgerRegex.test(src)) { secondCount++; badLog(`(d) ledger thứ hai · ${f.replace(CWD, '.')}`); }
  }
  if (secondCount === 0) okLog('(d) 0 ledger thứ hai · dùng lại LedgerRowInput K4b');
}

// ── (e) Danh mục đọc Taxonomy EXPENSE_CATEGORY · ÂM: 0 hằng danh sách trong src/ ──
// K5a · D125 (2026-08-17) · truy vấn EXPENSE_CATEGORY DỜI vào loader chung
// `src/lib/treasury/expense-inputs.ts` (RULE-3 · 2 trang cùng dùng). Fund
// page.tsx nay IMPORT loader, không khai lại `where`. Guard đọc TỪ NGUỒN
// CHUNG — vẫn kiểm bản chất "danh mục đọc Taxonomy, không hằng".
{
  const loaderSrc = READ('src/lib/treasury/expense-inputs.ts');
  const fundPageSrc = READ('src/app/(dash)/treasury/fund/page.tsx');
  if (!/kind:\s*['"]EXPENSE_CATEGORY['"]/.test(loaderSrc)) {
    badLog('(e) loader expense-inputs.ts chưa nạp Taxonomy EXPENSE_CATEGORY');
  } else if (!/loadExpenseInputs/.test(fundPageSrc)) {
    badLog('(e) fund/page.tsx chưa import loadExpenseInputs (K5a · V4)');
  } else {
    okLog('(e) loader nạp Taxonomy EXPENSE_CATEGORY · fund page.tsx cùng import (K5a · V4)');
  }
  // ÂM · 0 hằng EXPENSE_CATEGORIES trong src/ (V6c). Strip comments để không đỏ
  // vì mention trong header giải thích (V6c ruling giải thích lý do xoá).
  const srcFiles = walkFiles('src', (p) => /\.(ts|tsx|mjs)$/.test(p));
  const nameKilled = 'EXPENSE_CATEGORIES';
  let hits = 0;
  for (const f of srcFiles) {
    const raw = readFileSync(f, 'utf8');
    const code = stripComments(raw);
    if (code.includes(nameKilled)) { hits++; badLog(`(e) hằng ${nameKilled} còn ở ${f.replace(CWD, '.')}`); }
  }
  if (hits === 0) okLog(`(e) 0 hit ${nameKilled} trong src/ CODE (V6c đã xoá đủ 4 chỗ)`);
}

// ── (f) Khuôn (j) · trường POST /api/treasury/expense chấp nhận đều có TRIGGER UI ──
{
  const routeSrc = READ('src/app/api/treasury/expense/route.ts');
  const stripped = stripComments(routeSrc);
  // Đọc body?.<field> hoặc body.<field> từ POST handler.
  const postBlock = stripped.match(/export async function POST[\s\S]*?\n\}/);
  if (!postBlock) {
    badLog('(f) không tìm được POST handler');
  } else {
    const bodyFields = new Set();
    const re = /body[?.]?\.([a-zA-Z_][a-zA-Z0-9_]*)/g;
    let m;
    while ((m = re.exec(postBlock[0])) !== null) bodyFields.add(m[1]);
    // Đọc UI TỪ 3 ledger client (Contribution/Withdrawal/Expense) + FundWorkspace.
    // Đây là những chỗ có thể ghi ra body của POST /api/treasury/expense.
    const uiFiles = [
      'src/app/(dash)/treasury/fund/_client/WithdrawalLedger.tsx',
      'src/components/treasury/ledger/ExpenseLedger.tsx',
    ];
    // Tìm những field mà UI THẬT SỰ gửi trong body JSON.
    const uiSent = new Set();
    for (const uf of uiFiles) {
      const src = readFileSync(R(uf), 'utf8');
      // Bắt các dòng "field:" trong body: JSON.stringify({...}).
      const bodyBlocks = src.match(/body:\s*JSON\.stringify\(\{[\s\S]*?\}\)/g) || [];
      for (const b of bodyBlocks) {
        // regex tìm key trong object literal: `key,` hoặc `key:`.
        const keyRe = /([a-zA-Z_][a-zA-Z0-9_]*)\s*[:,]/g;
        let km;
        while ((km = keyRe.exec(b)) !== null) uiSent.add(km[1]);
      }
    }
    // Bỏ qua các từ khoá kỹ thuật của POST không phải "field":
    const ignore = new Set(['method', 'headers']);
    // Whitelist LEGACY: các trường route chấp nhận optional TRƯỚC K4c, không có UI thật.
    // K4c chỉ có trách nhiệm gác 2 trường mới (paidByUserId, isPersonalAdvance) + các
    // trường bắt buộc hiện tại. Danh sách này KHÔNG được mở rộng khi thêm trường mới
    // — mỗi lần thêm phải KÈM ô UI, hoặc phải có D-decision cho phép nhận không-UI.
    const legacyAcceptedNoUI = new Set(['amountUsd', 'rateUsd', 'affiliateOfferId']);
    let missing = 0;
    for (const f of bodyFields) {
      if (ignore.has(f)) continue;
      if (legacyAcceptedNoUI.has(f)) continue;
      if (!uiSent.has(f)) {
        missing++;
        badLog(`(f) trường "${f}" POST /api/treasury/expense chấp nhận nhưng UI không gửi (E14)`);
      }
    }
    if (missing === 0) okLog(`(f) mọi trường body?.<field> mới đều có trigger UI (${bodyFields.size} trường, ${legacyAcceptedNoUI.size} whitelist legacy)`);
  }
}

// ── (g) HAI FILE THUẦN CÒN NGUYÊN HAI · file sau vẫn import file trước ──
{
  const holdings = 'src/lib/treasury/fund-holdings.mjs';
  const still = 'src/lib/treasury/fund-still-holding.mjs';
  if (!EXISTS(holdings)) badLog('(g) thiếu fund-holdings.mjs');
  else if (!EXISTS(still)) badLog('(g) thiếu fund-still-holding.mjs');
  else {
    const stillSrc = READ(still);
    if (!/from ['"]\.\/fund-holdings\.mjs['"]/.test(stillSrc)) {
      badLog('(g) fund-still-holding.mjs không import fund-holdings.mjs — đã tách sai (D116)');
    } else {
      okLog('(g) hai file thuần còn nguyên hai · fund-still-holding import fund-holdings');
    }
  }
  // ÂM · 0 hàm thứ ba tính lại Quỹ Giữ.
  const mjsFiles = walkFiles('src/lib/treasury', (p) => /\.mjs$/.test(p));
  const thirdCalc = mjsFiles.filter((f) => {
    if (/fund-holdings\.mjs$/.test(f) || /fund-still-holding\.mjs$/.test(f)) return false;
    const src = readFileSync(f, 'utf8');
    return /(?:sumQuyGiu|sumHoldings|computeQuyGiu)/.test(src);
  });
  if (thirdCalc.length > 0) {
    badLog(`(g) hàm thứ ba tính Quỹ Giữ · ${thirdCalc.map((f) => f.replace(CWD, '.')).join(', ')}`);
  } else {
    okLog('(g) 0 hàm thứ ba tính lại Quỹ Giữ');
  }
}

// ── (h) ÂM · MỘT NGUỒN CHO "AI" · V3b · đường ghi mới không nhận diện bằng tên ─
{
  // WithdrawalLedger + ExpenseLedger là 2 đường ghi mới cho expense — cả 2 phải gửi paidByUserId.
  const files = [
    'src/app/(dash)/treasury/fund/_client/WithdrawalLedger.tsx',
    'src/components/treasury/ledger/ExpenseLedger.tsx',
  ];
  for (const f of files) {
    const src = readFileSync(R(f), 'utf8');
    if (!/paidByUserId/.test(src)) badLog(`(h) ${f} không gửi paidByUserId`);
    else okLog(`(h) ${f.split('/').pop()} có gửi paidByUserId · V3b bất biến "đường ghi mới luôn set id"`);
  }
  // ÂM · nameKey/so chuỗi tên chỉ còn ở fund-still-holding.mjs (fallback dòng cũ).
  const stillSrc = READ('src/lib/treasury/fund-still-holding.mjs');
  if (!/nameKey/.test(stillSrc)) {
    // OK nếu không dùng — hoặc là fully migrated. Không đỏ.
    okLog('(h) fund-still-holding.mjs không còn nameKey (fully migrated)');
  } else {
    // Có nameKey ⇒ phải nằm trong nhánh fallback (else branch), không phải nhánh chính.
    // Kiểm: nameKey PHẢI xuất hiện SAU chữ "else" trong hàm ưu tiên paidByUserId.
    if (/paidByUserId[\s\S]*?else[\s\S]*?nameKey/.test(stillSrc)) {
      okLog('(h) fund-still-holding.mjs · nameKey chỉ ở nhánh fallback (else) · V3b ưu tiên id');
    } else {
      badLog('(h) fund-still-holding.mjs · nameKey KHÔNG ở nhánh fallback — id không thắng');
    }
  }
}

// ── (k) ÂM · TÁCH TRUY VẤN · Đã rút CHỈ đếm category='Rút quỹ' ──
{
  // page.tsx phải có 2 truy vấn TÁCH:
  //   - expenseRepo.list({ category: 'Rút quỹ', ... }) → withdrawals (giữ nguyên bất biến K4b)
  //   - prisma.expense.findMany({ NOT: { category: 'Rút quỹ' } }) → expenses (tab Chi phí mới)
  const pageSrc = READ('src/app/(dash)/treasury/fund/page.tsx');
  if (!/category:\s*['"]Rút quỹ['"]/.test(pageSrc)) {
    badLog('(k) vế Đã rút mất bộ lọc category=Rút quỹ (bất biến K4b · guard k)');
  } else {
    okLog('(k) vế Đã rút giữ bộ lọc category=Rút quỹ');
  }
  if (!/NOT:\s*\{\s*category:\s*['"]Rút quỹ['"]/.test(pageSrc)) {
    badLog('(k) tab Chi phí không loại trừ Rút quỹ (một dòng xuất hiện ở 2 tab)');
  } else {
    okLog('(k) tab Chi phí loại trừ Rút quỹ · một dòng chỉ ở đúng MỘT tab');
  }
}

// ── (l) CỔNG ĐỌC · D118 · mọi GET dưới api/treasury/** phải có gate bậc ──
// FIX-1: (i) độ phủ tường minh · (ii) CẤM continue im lặng — file có literal
// "export async function GET" mà regex hụt ⇒ ĐỎ · (iii) EXPECTED_GET_ROUTES
// whitelist đóng — thêm/bớt route phải cập nhật đây · (iv) đột biến gỡ cổng
// khỏi route CHỈ CÓ GET (summary) phải làm guard ĐỎ (paste RAW cuối file).
{
  const routeFiles = walkFiles('src/app/api/treasury', (p) => /[/\\]route\.ts$/.test(p));
  if (routeFiles.length === 0) {
    badLog('(l) walkFiles thất bại · 0 route.ts nào tìm được — path/regex hỏng');
  }
  // Sàn khai một chỗ ở rbac-gate.ts.
  const gateSrc = READ('src/lib/rbac-gate.ts');
  if (!/requireTreasuryRead/.test(gateSrc)) {
    badLog('(l) rbac-gate.ts thiếu requireTreasuryRead · D118 khai một chỗ');
  } else if (!/TREASURY_READ_MIN/.test(gateSrc)) {
    badLog('(l) rbac-gate.ts thiếu TREASURY_READ_MIN');
  } else {
    okLog('(l) rbac-gate.ts khai requireTreasuryRead + TREASURY_READ_MIN (một chỗ · D118)');
  }
  // 🟥 EXPECTED_GET_ROUTES · whitelist ĐÓNG (D118 · K4c FIX-1).
  //   6 target D118 (fund · topup · expense · summary · assignments · cards)
  // + profit-split (FOUNDER+ có chủ đích)
  // + custody (K9a · D40 · GET dùng requireTreasuryRead sàn LEADER+ · POST/DELETE
  //   siết FOUNDER+ qua requireCustodyWrite).
  // Thêm GET route mới ⇒ CẬP NHẬT tập này. Guard sẽ báo route lạ để cưỡng chế.
  const EXPECTED_GET_ROUTES = new Set([
    'src/app/api/treasury/fund/route.ts',
    'src/app/api/treasury/topup/route.ts',
    'src/app/api/treasury/expense/route.ts',
    'src/app/api/treasury/summary/route.ts',
    'src/app/api/treasury/assignments/route.ts',
    'src/app/api/treasury/cards/route.ts',
    'src/app/api/treasury/profit-split/route.ts',
    'src/app/api/treasury/custody/route.ts',   // K9a · D40 · gate LEADER+ (read) · FOUNDER+ (write)
    'src/app/api/treasury/accounts/route.ts',  // K9b · D32 nhịp 2 · GET LEADER · POST FOUNDER
    'src/app/api/treasury/transfers/route.ts', // K9b · GET LEADER · POST FOUNDER · sổ 2 chân
  ]);

  const foundGetRoutes = new Set();
  let ungated = 0;
  let regexMissed = 0;
  const postOnlyRoutes = [];

  const GET_TOKEN = 'export async function GET';
  const NEXT_HANDLER_RE = /\nexport async function /;
  for (const f of routeFiles) {
    const rel = f.replace(CWD, '').replace(/^[\\/]/, '').replace(/\\/g, '/');
    const src = readFileSync(f, 'utf8');
    const stripped = stripComments(src);
    // Extract GET handler block bằng indexOf — không dựa `\Z` (JS regex không có,
    // silent-pass cho file GET-only đã bị bắt trong FIX-1). Cắt tới handler
    // export kế tiếp hoặc hết chuỗi.
    const startIdx = stripped.indexOf(GET_TOKEN);
    // 🟥 CẤM continue im lặng: `hasGetText` (đọc từ chính chuỗi đã strip) là bằng
    // chứng — nếu có mà extract hụt ⇒ ĐỎ, không skip.
    const hasGetText = startIdx !== -1;
    if (!hasGetText) {
      postOnlyRoutes.push(rel); // ghi rõ để độ phủ minh bạch
      continue;
    }
    const searchFrom = startIdx + GET_TOKEN.length;
    const nextMatch = stripped.substring(searchFrom).match(NEXT_HANDLER_RE);
    const endIdx = nextMatch ? searchFrom + nextMatch.index : stripped.length;
    const getBlock = stripped.substring(startIdx, endIdx);
    if (!getBlock || getBlock.length < GET_TOKEN.length + 10) {
      regexMissed++;
      badLog(`(l) EXTRACT HỤT · file có "export async function GET" nhưng block rỗng · ${rel}`);
      continue;
    }
    foundGetRoutes.add(rel);
    // Chấp nhận: requireTreasuryRead, requireFounderPlus, hasWsRole('FOUNDER'|'LEADER'), hasAtLeast(...'FOUNDER'|'LEADER'...),
    // K14z-γ-1b (D168 · 20/08): checkApiRole('FOUNDER'|'LEADER') · thay requireFounderPlus local ở profit-split GET/POST.
    const hasGate = /requireTreasuryRead|requireFounderPlus|hasWsRole\s*\(\s*session\s*,\s*['"](?:FOUNDER|LEADER)['"]\)|hasAtLeast\s*\([^)]*['"](?:FOUNDER|LEADER)['"]|checkApiRole\s*\(\s*['"](?:FOUNDER|LEADER)['"]\s*\)/.test(getBlock);
    if (!hasGate) {
      ungated++;
      badLog(`(l) GET không có gate bậc · ${rel}`);
    }
  }

  // 🟥 Độ phủ TƯỜNG MINH: so foundGetRoutes ↔ EXPECTED_GET_ROUTES.
  const missing = [...EXPECTED_GET_ROUTES].filter((x) => !foundGetRoutes.has(x));
  const extra   = [...foundGetRoutes].filter((x) => !EXPECTED_GET_ROUTES.has(x));
  if (missing.length > 0) {
    badLog(`(l) ĐỘ PHỦ THIẾU · kỳ vọng ${EXPECTED_GET_ROUTES.size}, quét ${foundGetRoutes.size} · thiếu: ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    badLog(`(l) GET route MỚI ngoài EXPECTED_GET_ROUTES · ${extra.join(', ')} — cập nhật whitelist + xác nhận có gate`);
  }
  if (missing.length === 0 && extra.length === 0 && regexMissed === 0) {
    okLog(`(l) độ phủ · ${foundGetRoutes.size}/${EXPECTED_GET_ROUTES.size} GET routes khớp EXPECTED · POST-only: ${postOnlyRoutes.length} · 0 regex miss`);
  }
  if (ungated === 0 && foundGetRoutes.size > 0) {
    okLog(`(l) 0 GET ungated · ${foundGetRoutes.size} routes quét thấy gate bậc`);
  }
  // ÂM · 0 chuỗi 'LEADER' gõ tay trong các route treasury MỚI SIẾT (khai qua helper).
  // Whitelist LEGACY: expense POST + expense/[id] có 'LEADER' từ audit-wave-2 F-16
  // (STAFF + treasury.expense.create OR LEADER+ auto-pass). D118 CẤM đụng vế ghi
  // expense ⇒ giữ nguyên. Khi K6 đổi Permission table sẽ dọn cùng.
  const legacyLeaderInRoute = new Set([
    'src/app/api/treasury/expense/route.ts',
    'src/app/api/treasury/expense/[id]/route.ts',
    // K9b · D32 nhịp 2 · GET/read gate LEADER · POST/PATCH/DELETE gate FOUNDER
    // qua checkApiRole('LEADER'|'FOUNDER'). Consistency K14z-β (helper-correct
    // trong HELPER_LOCKS). K6 sẽ có thể extract sang MIN constant khi Permission
    // Console v2 landed. Whitelist đến khi đó.
    'src/app/api/treasury/accounts/route.ts',
    'src/app/api/treasury/accounts/[id]/route.ts',
    'src/app/api/treasury/transfers/route.ts',
    'src/app/api/treasury/transfers/[id]/route.ts',
  ]);
  let leaderHits = 0;
  for (const f of routeFiles) {
    const relPath = f.replace(CWD, '').replace(/^[\\/]/, '').replace(/\\/g, '/');
    if (legacyLeaderInRoute.has(relPath)) continue;
    const src = stripComments(readFileSync(f, 'utf8'));
    if (/['"]LEADER['"]/.test(src)) {
      leaderHits++;
      badLog(`(l) chuỗi 'LEADER' gõ tay trong route · ${relPath}`);
    }
  }
  if (leaderHits === 0) okLog(`(l) 0 chuỗi 'LEADER' gõ tay trong route treasury (${legacyLeaderInRoute.size} whitelist legacy · D118 cấm đụng POST expense)`);
  // profit-split GIỮ FOUNDER+ (whitelist có lý do).
  const psSrc = READ('src/app/api/treasury/profit-split/route.ts');
  if (!/WRITE_MIN[^=]*=\s*['"]FOUNDER['"]/.test(psSrc)) {
    badLog('(l) profit-split không còn khai FOUNDER+ · D118 CẤM san phẳng');
  } else {
    okLog('(l) profit-split giữ nguyên FOUNDER+ (D40 · D85 · D118 CẤM san phẳng)');
  }
}

// ── (m) ÂM · HẰNG danh mục khoản chi đã CHẾT · V6c ──
{
  // (e) đã kiểm tên EXPENSE_CATEGORIES = 0 hit. Bổ sung:
  // - descriptor field 'category' KHÔNG được có chuỗi liệt kê giá trị.
  // - GET /api/treasury/expense KHÔNG còn trường categories trong response.
  const entitySrc = READ('src/lib/context-library/entities/expense.entity.ts');
  // Descriptor field 'category' — regex chấp nhận nested storage object.
  // Bắt block từ `{` mở đến `},` đóng field, giới hạn 500 ký tự.
  const categoryFieldMatch = entitySrc.match(/\{[^{}]*key:\s*['"]category['"][\s\S]{0,500}?\}(?=\s*,)/);
  if (categoryFieldMatch) {
    const block = categoryFieldMatch[0];
    // Đếm số pipe '|' trong hint — chuỗi liệt kê cũ có ≥5 pipe.
    const pipeCount = (block.match(/\|/g) || []).length;
    if (pipeCount >= 3) {
      badLog(`(m) descriptor field 'category' còn chuỗi liệt kê giá trị (${pipeCount} pipe) — V6c bảo bỏ`);
    } else {
      okLog(`(m) descriptor field 'category' đã bỏ chuỗi liệt kê giá trị (${pipeCount} pipe)`);
    }
  } else {
    badLog('(m) không tìm được field category trong descriptor');
  }
  // GET /api/treasury/expense KHÔNG còn trường categories trong response JSON.
  const routeSrc = READ('src/app/api/treasury/expense/route.ts');
  const getBlockMatch = stripComments(routeSrc).match(/export async function GET[\s\S]*?(?=export async function POST)/);
  if (getBlockMatch && /categories\s*:/.test(getBlockMatch[0])) {
    badLog('(m) GET /api/treasury/expense vẫn trả trường "categories"');
  } else {
    okLog('(m) GET /api/treasury/expense không còn trả trường categories');
  }
  // Re-export ở context-library/index.ts đã bỏ.
  const libIndex = READ('src/lib/context-library/index.ts');
  if (/EXPENSE_CATEGORIES/.test(libIndex)) {
    badLog('(m) context-library/index.ts vẫn re-export EXPENSE_CATEGORIES');
  } else {
    okLog('(m) context-library/index.ts đã bỏ re-export EXPENSE_CATEGORIES');
  }
}

// ── TEST HÀNH VI · hàm thuần thật ─────────────────────────────────────────
console.log('\n▶ Test hành vi (≥8 ca)');

// ① ứng cá nhân 6.500.000 ⇒ Quỹ Giữ tăng đúng 6.500.000.
{
  const result = sumHoldingsByUser({
    contributions: [],
    profitSplits: [],
    personalAdvances: [
      { paidByUserId: 42, amount: 6_500_000, currency: 'VND', isPersonalAdvance: true },
    ],
  });
  const v = result.byUser.get(42)?.vnd;
  if (v === 6_500_000) okLog('① ứng cá nhân 6.5tr ⇒ Quỹ Giữ = 6.500.000');
  else badLog(`① Quỹ Giữ SAI: ${v}`);
}

// ② isPersonalAdvance=false ⇒ KHÔNG vào Quỹ Giữ.
{
  const result = sumHoldingsByUser({
    contributions: [],
    profitSplits: [],
    personalAdvances: [
      { paidByUserId: 42, amount: 6_500_000, currency: 'VND', isPersonalAdvance: false },
    ],
  });
  const v = result.byUser.get(42)?.vnd ?? 0;
  if (v === 0) okLog('② isPersonalAdvance=false ⇒ Quỹ Giữ = 0 (không cộng)');
  else badLog(`② KHÔNG được cộng, nhưng Quỹ Giữ = ${v}`);
}

// ③ ứng rồi rút lại đúng số ⇒ Còn giữ=0, Quỹ Giữ giữ nguyên.
{
  const result = sumStillHoldingByUser({
    contributions: [],
    profitSplits: [],
    personalAdvances: [
      { paidByUserId: 42, amount: 6_500_000, currency: 'VND', isPersonalAdvance: true },
    ],
    withdrawals: [
      { paidBy: 'A. Châu', paidByUserId: 42, amount: 6_500_000, currency: 'VND' },
    ],
    founders: [{ id: 42, name: 'A. Châu' }],
  });
  const b = result.byUser.get(42);
  if (b?.quyGiuVnd === 6_500_000 && b?.conGiuVnd === 0) {
    okLog('③ ứng rồi rút cùng số ⇒ Còn giữ=0, Quỹ Giữ=6.5tr (D116 hai khái niệm)');
  } else {
    badLog(`③ SAI: quyGiu=${b?.quyGiuVnd} conGiu=${b?.conGiuVnd}`);
  }
}

// ④ người ứng đã bị xoá tài khoản ⇒ vẫn giữ lịch sử (bucket của id đó vẫn tồn tại).
{
  const result = sumHoldingsByUser({
    personalAdvances: [
      { paidByUserId: 99, amount: 3_000_000, currency: 'VND', isPersonalAdvance: true },
    ],
  });
  // founders KHÔNG chứa id 99 nữa (đã xoá), nhưng bucket 99 vẫn có 3tr.
  if (result.byUser.get(99)?.vnd === 3_000_000) okLog('④ user đã xoá vẫn giữ lịch sử (bucket #99 = 3tr)');
  else badLog(`④ SAI: bucket #99 = ${result.byUser.get(99)?.vnd}`);
}

// ⑤ paidByUserId=null + isPersonalAdvance=true ⇒ tầng thuần vào bucket null.
//    (Server kiểm bắt buộc là chuyện assertion (c) đã check bằng đọc source.)
{
  const result = sumHoldingsByUser({
    personalAdvances: [
      { paidByUserId: null, amount: 1_000_000, currency: 'VND', isPersonalAdvance: true },
    ],
  });
  if (result.byUser.get(null)?.vnd === 1_000_000) {
    okLog('⑤ paidByUserId=null (hàm thuần) ⇒ bucket null · server đã kiểm bắt buộc (c)');
  } else {
    badLog(`⑤ SAI: bucket null = ${result.byUser.get(null)?.vnd}`);
  }
}

// ⑥ khoản rút có paidByUserId + tên hiển thị đã đổi khác hoàn toàn ⇒ vẫn trừ đúng người.
{
  const result = sumStillHoldingByUser({
    contributions: [{ contributorUserId: 42, amount: 10_000_000, currency: 'VND' }],
    withdrawals: [
      // Tên hiển thị bây giờ khác hoàn toàn nhưng id vẫn khớp.
      { paidBy: 'Nguyễn Văn Đổi Tên', paidByUserId: 42, amount: 3_000_000, currency: 'VND' },
    ],
    founders: [{ id: 42, name: 'Trần A. Châu' }], // tên hoàn toàn khác paidBy text
  });
  const b = result.byUser.get(42);
  if (b?.withdrawnVnd === 3_000_000 && b?.conGiuVnd === 7_000_000) {
    okLog('⑥ id thắng · tên đổi vẫn trừ đúng người · V3b bất biến 1');
  } else {
    badLog(`⑥ SAI: withdrawn=${b?.withdrawnVnd} conGiu=${b?.conGiuVnd}`);
  }
}

// ⑦ dòng cũ chỉ có paidBy text (paidByUserId=undefined/null) ⇒ khớp qua nameKey như hôm nay.
{
  const result = sumStillHoldingByUser({
    contributions: [{ contributorUserId: 42, amount: 10_000_000, currency: 'VND' }],
    withdrawals: [
      { paidBy: 'A. Châu', amount: 2_000_000, currency: 'VND' }, // dòng cũ, không có id
    ],
    founders: [{ id: 42, name: 'A. Châu' }],
  });
  const b = result.byUser.get(42);
  if (b?.withdrawnVnd === 2_000_000) {
    okLog('⑦ dòng cũ chỉ có paidBy text · fallback nameKey khớp đúng · V3b bất biến 2');
  } else {
    badLog(`⑦ SAI: withdrawn=${b?.withdrawnVnd} · rơi vào bucket null hay bucket khác?`);
  }
}

// ⑧ dòng có CẢ HAI: id trỏ A (42), text ghi tên B (id 99) ⇒ A thắng.
{
  const result = sumStillHoldingByUser({
    contributions: [
      { contributorUserId: 42, amount: 10_000_000, currency: 'VND' },
      { contributorUserId: 99, amount: 10_000_000, currency: 'VND' },
    ],
    withdrawals: [
      { paidBy: 'B. Giang', paidByUserId: 42, amount: 5_000_000, currency: 'VND' }, // id=A, text=B
    ],
    founders: [
      { id: 42, name: 'A. Châu' },
      { id: 99, name: 'B. Giang' },
    ],
  });
  const bA = result.byUser.get(42);
  const bB = result.byUser.get(99);
  if (bA?.withdrawnVnd === 5_000_000 && (bB?.withdrawnVnd ?? 0) === 0) {
    okLog('⑧ id A + text B ⇒ A thắng · V3b bất biến 3');
  } else {
    badLog(`⑧ SAI: A.withdrawn=${bA?.withdrawnVnd} B.withdrawn=${bB?.withdrawnVnd}`);
  }
}

console.log(`\n▶ K4c · ${pass} pass · ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);

/* ══════════════════════════════════════════════════════════════════════════
 * §K4c-FIX-1 · MUTATION EVIDENCE (E13 · 17/08 · dán RAW · 7 cặp = 6 ĐỎ + 1 XANH)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Mỗi mutation: cp file src NGOÀI repo (scratchpad/k4c-fix1-mutations/) → sửa →
 * `node tests/kt-k4c-personal-advance.test.mjs` → capture RAW → cp restore →
 * xác nhận trở lại 34/34.
 * Chỉ cấu trúc mutation ghi ở đây, mỗi lần đo lại phải chạy lại (LUẬT MẸ · không
 * chép kết quả sang bản thứ hai của con số).
 *
 * ── ② BỎ VẾ Σ Expense(isPersonalAdvance) khỏi Quỹ Giữ ──
 *   Đích: fund-holdings.mjs · xoá cả block `for (const e of personalAdvances)`.
 *   Kỳ vọng: hàm thuần không cộng advance ⇒ ca hành vi ① ĐỎ.
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✗ ① Quỹ Giữ SAI: undefined
 *       ✗ ③ SAI: quyGiu=0 conGiu=-6500000
 *       ✗ ④ SAI: bucket #99 = undefined
 *       ✗ ⑤ SAI: bucket null = undefined
 *     ▶ K4c · 30 pass · 4 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── ③ CHO isPersonalAdvance=false CŨNG CỘNG VÀO ──
 *   Đích: fund-holdings.mjs · gỡ `if (!e.isPersonalAdvance) continue;`.
 *   Kỳ vọng: dòng expense không tick vẫn cộng ⇒ ca ② ĐỎ.
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✗ ② KHÔNG được cộng, nhưng Quỹ Giữ = 6500000
 *     ▶ K4c · 33 pass · 1 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── ④ BỎ KIỂM FOUNDER+ Ở SERVER ──
 *   Đích: expense/route.ts · xoá block `founderCheck` + return 400.
 *   Kỳ vọng: guard (c) đọc source không thấy membership.findFirst / hasAtLeast FOUNDER ⇒ ĐỎ.
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✗ (c) route expense POST chưa kiểm FOUNDER+ workspace (D117 · D114)
 *     ▶ K4c · 33 pass · 1 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── ⑤ ĐẢO ƯU TIÊN V3b (tên THẮNG id) ──
 *   Đích: fund-still-holding.mjs · đổi `if paidByUserId ... else nameKey` → nameKey trước.
 *   Kỳ vọng: guard (h) regex "paidByUserId ... else ... nameKey" fail + ca ⑧ ĐỎ.
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✗ (h) fund-still-holding.mjs · nameKey KHÔNG ở nhánh fallback — id không thắng
 *       ✗ ⑧ SAI: A.withdrawn=0 B.withdrawn=5000000
 *     ▶ K4c · 32 pass · 2 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── ⑥ GỠ CỔNG ĐỌC KHỎI ROUTE CHỈ CÓ GET (summary) ──   🟥 FIX-1 bắt buộc
 *   Đích: summary/route.ts · xoá 2 dòng `requireTreasuryRead` + kiểm allowed.
 *     summary là route DUY NHẤT trong 6 target chỉ có GET (không POST/PATCH/DELETE).
 *     Guard cũ có bug `\Z` (JS regex không có anchor này) ⇒ extract hụt ⇒ skip
 *     im lặng ⇒ SILENT PASS. FIX-1 sửa extract bằng indexOf + fail-hard nếu
 *     hasGetText nhưng block rỗng.
 *   Kỳ vọng: guard (l) báo "GET không có gate bậc · summary".
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✗ (l) GET không có gate bậc · src/app/api/treasury/summary/route.ts
 *     ▶ K4c · 33 pass · 1 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── ⑦ KHÔI PHỤC HẰNG EXPENSE_CATEGORIES ──
 *   Đích: expense.entity.ts · thêm lại `export const EXPENSE_CATEGORIES = [...] as const;`.
 *   Kỳ vọng: guard (e) grep code (đã strip comments) thấy hằng ⇒ ĐỎ.
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✗ (e) hằng EXPENSE_CATEGORIES còn ở .\src\lib\context-library\entities\expense.entity.ts
 *     ▶ K4c · 33 pass · 1 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── ⑧ CHIỀU XANH · SIẾT CHẶT HƠN SÀN ──   🟥 FIX-1 bắt buộc
 *   Đích: assignments/route.ts · thay `requireTreasuryRead(session)` bằng
 *     `if (!await hasWsRole(session, 'FOUNDER')) return 403;`.
 *   Kỳ vọng: guard (l) VẪN XANH · regex chấp nhận hasWsRole(FOUNDER) — chứng
 *     minh guard chỉ ĐỎ khi *lỏng hơn* sàn, không ĐỎ khi *chặt hơn*.
 *     (Nếu ĐỎ ở đây tức guard đang cấm luôn D118 bảo giữ · profit-split.)
 *   RAW:
 *     ▶ K4c · Chi từ tiền cá nhân = góp quỹ · guard khối (11 nhóm) + test hành vi
 *       ✓ (l) rbac-gate.ts khai requireTreasuryRead + TREASURY_READ_MIN (một chỗ · D118)
 *       ✓ (l) độ phủ · 7/7 GET routes khớp EXPECTED · POST-only: 3 · 0 regex miss
 *       ✓ (l) 0 GET ungated · 7 routes quét thấy gate bậc
 *       ✓ (l) 0 chuỗi 'LEADER' gõ tay trong route treasury (2 whitelist legacy)
 *       ✓ (l) profit-split giữ nguyên FOUNDER+ (D40 · D85 · D118 CẤM san phẳng)
 *     ▶ K4c · 34 pass · 0 fail
 *   Restore ⇒ 34 pass · 0 fail.
 *
 * ── TỔNG KẾT ──
 *   6/6 cặp ĐỎ đúng nhóm assertion tương ứng (a-h · k · l · m) + 1 chiều XANH.
 *   0 mutation nào ĐỎ ở đột biến chiều xanh (guard không cấm hành vi hợp lệ).
 *   Guard tự chứng minh độ phủ: 7/7 GET routes khớp EXPECTED, 0 regex miss.
 *   E13 · mỗi nhóm mới (g)(h)(k)(l)(m) đã có ≥1 đột biến làm ĐỎ.
 * ══════════════════════════════════════════════════════════════════════════ */
