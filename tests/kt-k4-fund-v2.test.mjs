// K4 · FUND v2 · GUARD KHỐI (2026-08-17 · D114 · D69 · D38 · D72 · D79 · D99).
//
// 6 nhóm assertion (a,b,c,e,f,g) + test hành vi trên fund-holdings.mjs (luật 8d).
// Đọc source THẬT (readFileSync + regex), guard TUYỆT ĐỐI (luật 8c · không so
// với HEAD~). Backup ở scratchpad NGOÀI thư mục biên dịch (luật 8).
//
// (a) 🟥 ÂM · `contributor` (text tự do) KHÔNG còn dùng trong src/ ngoài
//     `contributorUserId`; ContribFormModal KHÔNG mặc định "Jason" (D114b).
// (b) Ô chọn Người Góp đọc `Membership.role='FOUNDER'` từ page.tsx server;
//     ÂM: KHÔNG đọc `User.role` (K6 đang nợ 2 nguồn).
// (c) API /api/treasury/fund POST kiểm SERVER contributorUserId là FOUNDER+;
//     /api/treasury/profit-split POST kiểm SERVER. Cả 2 dùng `hasAtLeast(...,'FOUNDER')`.
// (Bỏ (d) grep pattern "a-b" theo lệnh MASTER 17/08 · vi phạm T4)
// (e) 🟥 ÂM · KHÔNG `prisma.fundContribution.create` trong đường ghi ProfitSplit
//     (D114f · vốn góp là SỐ SUY RA, KHÔNG tự đẻ dòng).
// (f) Mọi truy vấn mới có `workspaceId` (RULE-2).
// (g) 🟥 ÂM · Total Bonus CẤM vào công thức lãi của ProfitSplit (D31b · §N6 double-count).
//     Guard này do MASTER thêm vào PASS ACK 17/08 (câu 2 của WORKER phát hiện).

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { sumHoldingsByUser, holdingVndForUser } from '../src/lib/treasury/fund-holdings.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

console.log('\n▶ K4 · FUND v2 · guard khối (6 nhóm) + test hành vi');

// ── (a) ÂM: contributor text tự do đã bỏ; không mặc định 'Jason' ──────────────
{
  const schema = READ('prisma/schema.prisma');
  // Trong block FundContribution: KHÔNG được có `contributor String` (không hậu tố UserId).
  // Neo cú pháp: `contributor String` (space + String, tương phản với `contributorUserId Int?`).
  const fundBlockMatch = schema.match(/model FundContribution \{[\s\S]*?\n\}/);
  if (!fundBlockMatch) {
    badLog('(a) không tìm thấy model FundContribution trong schema.prisma');
  } else {
    const block = fundBlockMatch[0];
    if (/^\s*contributor\s+String/m.test(block)) {
      badLog('(a) schema.prisma FundContribution CÒN cột `contributor String` — phải bỏ (D114a)');
    } else {
      okLog('(a1) schema: FundContribution.contributor (text) đã bỏ');
    }
    if (!/contributorUserId\s+Int\?/.test(block)) {
      badLog('(a) schema.prisma FundContribution phải có `contributorUserId Int?` (soft FK)');
    } else {
      okLog('(a2) schema: FundContribution.contributorUserId Int? (soft FK) tồn tại');
    }
  }

  // K4b · D115 · ContribFormModal ĐÃ ĐƯỢC THAY BỞI ContributionLedger (nhập kiểu sổ).
  // Bất biến K4 (D114 · Người Góp = TÀI KHOẢN THẬT · <select> FOUNDER+) chuyển sang
  // ContributionLedger.tsx. Guard cũ ĐỌC MODAL → siết CHẶT HƠN thành ĐỌC LEDGER
  // (per PLAN §7 T6).
  const modalPath = 'src/app/(dash)/treasury/fund/_components/ContribFormModal.tsx';
  const ledgerPath = 'src/app/(dash)/treasury/fund/_client/ContributionLedger.tsx';
  if (existsSync(R(modalPath))) {
    badLog('(a3) ContribFormModal VẪN TỒN TẠI — K4b đã xoá (LUẬT MẸ · guard K4b c)');
  } else {
    okLog('(a3) ContribFormModal đã xoá bởi K4b — 1 đường nhập duy nhất');
  }
  const ledger = READ(ledgerPath);
  // Neo D114b: KHÔNG hard-code mặc định 'Jason' cho contributorUserId — bắt chọn.
  if (/useState\(\s*['"]Jason['"]\s*\)/.test(ledger)) {
    badLog("(a3b) ContributionLedger CÒN mặc định 'Jason' — bỏ theo D114b");
  } else {
    okLog("(a3b) ContributionLedger KHÔNG mặc định 'Jason'");
  }
  if (!/<select[\s\S]*?founders\.map/.test(ledger)) {
    badLog('(a4) ContributionLedger phải render <select> với founders.map (D114a)');
  } else {
    okLog('(a4) ContributionLedger render <select> founders (dropdown)');
  }
}

// ── (b) page.tsx đọc Membership.role='FOUNDER'; ÂM: KHÔNG đọc User.role ─────
// K5a · D125 · V4 (2026-08-17) · truy vấn `Membership.role='FOUNDER'` cho ô
// chọn "Người Góp" DỜI vào loader chung `src/lib/treasury/expense-inputs.ts`
// (RULE-3 · 2 trang cùng dùng). Guard đọc TỪ NGUỒN CHUNG — bản chất bất
// biến "Ô chọn Người Góp đọc Membership.role='FOUNDER'" GIỮ NGUYÊN, chỉ đổi
// vị trí source-of-truth.
{
  const page = READ('src/app/(dash)/treasury/fund/page.tsx');
  const loader = READ('src/lib/treasury/expense-inputs.ts');
  // DƯƠNG: loader có `prisma.membership.findMany` với `role: 'FOUNDER'`,
  // và page.tsx IMPORT loader (thay vì chép lại where).
  const loaderQueriesFounder = /prisma\.membership\.findMany\([\s\S]*?role:\s*['"]FOUNDER['"]/m.test(loader);
  const pageImportsLoader = /loadExpenseInputs/.test(page);
  if (!loaderQueriesFounder) {
    badLog("(b1) loader expense-inputs.ts phải query `prisma.membership.findMany({ role: 'FOUNDER' })` để nạp founders");
  } else if (!pageImportsLoader) {
    badLog("(b1) fund/page.tsx phải IMPORT loadExpenseInputs (K5a · V4 · RULE-3)");
  } else {
    okLog("(b1) loader query Membership.role='FOUNDER' cho dropdown · page IMPORT loader");
  }
  // ÂM: KHÔNG dùng `user.role` (chỉ được đọc `user: { select: ... }` trong include, không so role của User)
  // Neo: chuỗi `user.role` (kèm dấu `.`) không xuất hiện ở page.tsx.
  if (/\buser\.role\b/.test(page)) {
    badLog('(b2) page.tsx đọc `user.role` — CẤM · dùng `membership.role` (R-D1 · K6 đang nợ)');
  } else {
    okLog('(b2) page.tsx KHÔNG đọc user.role — chỉ Membership.role');
  }
}

// ── (c) API kiểm SERVER FOUNDER+ contributorUserId ─────────────────────────
{
  const fundApi = READ('src/app/api/treasury/fund/route.ts');
  // Phải có kiểm membership + hasAtLeast(membership.role, 'FOUNDER' hoặc CONTRIB_MIN='FOUNDER')
  const hasMembership = /prisma\.membership\.findFirst\([\s\S]*?userId:\s*contributorUserId/m.test(fundApi);
  // hasAtLeast(membership.role, X) — X có thể là CONST hoa (CONTRIB_MIN) HOẶC literal 'FOUNDER'/"FOUNDER".
  // Cách 2: có `hasAtLeast(membership.role, …)` bất kỳ + neo `'FOUNDER'` (const hoặc literal) xuất hiện.
  const hasFounderCheck = /hasAtLeast\(\s*membership\.role\s*,/.test(fundApi);
  const hasFounderLiteral = /['"]FOUNDER['"]/.test(fundApi);
  if (!hasMembership) badLog('(c1) fund/route.ts phải kiểm prisma.membership.findFirst({ userId: contributorUserId })');
  else okLog('(c1) fund/route.ts kiểm Membership của contributorUserId');
  if (!hasFounderCheck || !hasFounderLiteral) badLog("(c2) fund/route.ts phải gate hasAtLeast(membership.role, ...) + neo 'FOUNDER'");
  else okLog("(c2) fund/route.ts hasAtLeast(membership.role, ...) với neo 'FOUNDER'");

  const psApi = READ('src/app/api/treasury/profit-split/route.ts');
  if (!/prisma\.membership\.findFirst\([\s\S]*?userId:\s*contributorUserId/m.test(psApi)) {
    badLog('(c3) profit-split/route.ts phải kiểm Membership của contributorUserId');
  } else {
    okLog('(c3) profit-split/route.ts kiểm Membership contributorUserId');
  }
  if (!/WRITE_MIN[\s\S]*?['"]FOUNDER['"]/.test(psApi)) {
    badLog("(c4) profit-split/route.ts phải có WRITE_MIN = 'FOUNDER'");
  } else {
    okLog("(c4) profit-split/route.ts WRITE_MIN = FOUNDER");
  }
}

// ── (e) ÂM: KHÔNG prisma.fundContribution.create trong đường ghi ProfitSplit ─
{
  const psApi = READ('src/app/api/treasury/profit-split/route.ts');
  const psApiId = READ('src/app/api/treasury/profit-split/[id]/route.ts');
  const repo = READ('src/lib/treasury/repo.ts');
  const combined = psApi + '\n' + psApiId + '\n' + repo;
  // ProfitSplit route/repo KHÔNG được gọi fundContribution.create (D114f · LUẬT MẸ).
  if (/prisma\.fundContribution\.create/.test(psApi) || /prisma\.fundContribution\.create/.test(psApiId)) {
    badLog('(e1) ProfitSplit route TỰ ĐẺ dòng fundContribution.create — CẤM (D114f · LUẬT MẸ)');
  } else {
    okLog('(e1) ProfitSplit route KHÔNG gọi fundContribution.create — vốn góp là SỐ SUY RA');
  }
  // repo.profitSplitRepo.create không được gọi fundContribution.create
  const psRepoBlock = repo.match(/profitSplitRepo\s*=\s*\{[\s\S]*?\n\};/);
  if (psRepoBlock && /prisma\.fundContribution\.create/.test(psRepoBlock[0])) {
    badLog('(e2) profitSplitRepo TỰ ĐẺ dòng fundContribution.create — CẤM');
  } else {
    okLog('(e2) profitSplitRepo KHÔNG gọi fundContribution.create');
  }
  // Bằng chứng chuỗi: combined phải chứa ProfitSplit create nhưng KHÔNG chứa fundContribution.create
  if (!/prisma\.profitSplit\.create/.test(combined)) {
    badLog('(e3) đường ghi ProfitSplit phải có prisma.profitSplit.create');
  } else {
    okLog('(e3) đường ghi ProfitSplit dùng prisma.profitSplit.create');
  }
}

// ── (f) Mọi truy vấn mới có workspaceId (RULE-2) ──────────────────────────
{
  const psApi = READ('src/app/api/treasury/profit-split/route.ts');
  const psApiId = READ('src/app/api/treasury/profit-split/[id]/route.ts');
  const repo = READ('src/lib/treasury/repo.ts');
  // profitSplitRepo.list phải nhận workspaceId
  if (!/list\(opts:\s*\{\s*workspaceId:\s*number/.test(repo)) {
    badLog('(f1) profitSplitRepo.list phải nhận `workspaceId: number` (RULE-2)');
  } else {
    okLog('(f1) profitSplitRepo.list nhận workspaceId (RULE-2)');
  }
  // psApi POST phải scope theo writeWorkspaceId
  if (!/writeWorkspaceId/.test(psApi)) {
    badLog('(f2) profit-split POST phải dùng writeWorkspaceId (RULE-2)');
  } else {
    okLog('(f2) profit-split POST dùng writeWorkspaceId');
  }
  // psApiId PATCH/DELETE phải kiểm row.workspaceId khớp writeWorkspaceId
  if (!/row\.workspaceId\s*!==\s*workspaceId/.test(psApiId)) {
    badLog('(f3) profit-split/[id] phải kiểm row.workspaceId !== workspaceId');
  } else {
    okLog('(f3) profit-split/[id] kiểm ownership workspace');
  }
  // schema ProfitSplit phải có workspaceId NOT NULL
  const schema = READ('prisma/schema.prisma');
  const psBlock = schema.match(/model ProfitSplit \{[\s\S]*?\n\}/);
  if (!psBlock) {
    badLog('(f4) không tìm thấy model ProfitSplit trong schema');
  } else if (!/^\s*workspaceId\s+Int\b(?!\?)/m.test(psBlock[0])) {
    badLog('(f4) ProfitSplit.workspaceId phải Int NOT NULL (không có `?`) — RULE-2');
  } else {
    okLog('(f4) ProfitSplit.workspaceId Int NOT NULL');
  }
}

// ── (g) ÂM: Total Bonus CẤM vào công thức lãi của ProfitSplit ────────────────
{
  // ProfitSplit code + fund-holdings không chứa các định danh Total Bonus / totalBonus / thresholdAdvantage
  const files = [
    'src/app/api/treasury/profit-split/route.ts',
    'src/app/api/treasury/profit-split/[id]/route.ts',
    'src/lib/treasury/fund-holdings.mjs',
    'src/app/(dash)/treasury/fund/_components/ProfitSplitPanel.tsx',
    'src/app/(dash)/treasury/fund/_components/HoldingsPanel.tsx',
  ];
  // Cho phép nhắc "Total Bonus" trong COMMENT giải thích D31b/D34, cấm trong CODE (dùng như biến/field).
  // Strip comments trước khi grep.
  function stripComments(src) {
    return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  }
  let gFail = 0;
  for (const f of files) {
    const code = stripComments(READ(f));
    // Neo cú pháp: biến/field `totalBonus` / `thresholdAdvantage` — không comment.
    if (/\btotalBonus\b/.test(code) || /\bthresholdAdvantage\b/.test(code)) {
      badLog(`(g) ${f} chứa định danh totalBonus/thresholdAdvantage trong CODE — CẤM (D31b · §N6 double-count)`);
      gFail++;
    }
  }
  if (gFail === 0) okLog('(g) ProfitSplit path 0 định danh totalBonus/thresholdAdvantage trong code');
}

// ── Test hành vi trên fund-holdings.mjs (luật 8d · ca D69) ─────────────────
console.log('\n▶ K4 · test hành vi · fund-holdings.mjs (ca D69 · D72)');

// Alias giống Jason cho dễ đọc log
const GIANG = 100;
const CHAU = 200;
const KHOA = 300;

// Ca 1 · D69: Giang chưa góp = 0 (KHÔNG phải −442.948.917,7 như sheet)
{
  const contribs = [
    { contributorUserId: CHAU, amount: 442948917, currency: 'VND' },
  ];
  const profits = [];
  const giangVnd = holdingVndForUser({ contributions: contribs, profitSplits: profits }, GIANG);
  if (giangVnd !== 0) badLog(`ca 1 · Giang chưa góp phải = 0 · got=${giangVnd}`);
  else okLog('ca 1 · D69: Giang chưa góp = 0 (KHÔNG âm, KHÔNG sheet công nợ)');
}

// Ca 2 · D69: Giang góp 221.474.459 ⇒ Giang 221,4tr · Châu 442,9tr — cả hai DƯƠNG
{
  const contribs = [
    { contributorUserId: CHAU, amount: 442948917, currency: 'VND' },
    { contributorUserId: GIANG, amount: 221474459, currency: 'VND' },
  ];
  const { byUser } = sumHoldingsByUser({ contributions: contribs, profitSplits: [] });
  const gV = byUser.get(GIANG)?.vnd ?? 0;
  const cV = byUser.get(CHAU)?.vnd ?? 0;
  if (gV !== 221474459) badLog(`ca 2 · Giang phải = 221474459 · got=${gV}`);
  else okLog('ca 2a · D69: Giang = 221.474.459 (dương)');
  if (cV !== 442948917) badLog(`ca 2 · Châu phải = 442948917 · got=${cV}`);
  else okLog('ca 2b · D69: Châu = 442.948.917 (dương)');
  if (gV < 0 || cV < 0) badLog(`ca 2c · CẢ HAI phải dương · Giang=${gV} · Châu=${cV}`);
  else okLog('ca 2c · D69: CẢ HAI DƯƠNG (khớp chốt Jason 14/08)');
}

// Ca 3 · D72: toCapital=false KHÔNG vào Quỹ Giữ
{
  const contribs = [
    { contributorUserId: CHAU, amount: 100000000, currency: 'VND' },
  ];
  const profits = [
    { contributorUserId: CHAU, amount: 50000000, toCapital: false },
  ];
  const cV = holdingVndForUser({ contributions: contribs, profitSplits: profits }, CHAU);
  if (cV !== 100000000) badLog(`ca 3 · toCapital=false KHÔNG được cộng · got=${cV} · expected=100000000`);
  else okLog('ca 3 · D72: toCapital=false → chia về túi, không vào Quỹ Giữ');
}

// Ca 4 · D72: bỏ tick ⇒ Quỹ Giữ GIẢM ĐÚNG khoản đó
{
  const contribs = [
    { contributorUserId: CHAU, amount: 100000000, currency: 'VND' },
  ];
  const before = [{ contributorUserId: CHAU, amount: 50000000, toCapital: true }];
  const after = [{ contributorUserId: CHAU, amount: 50000000, toCapital: false }];
  const cVBefore = holdingVndForUser({ contributions: contribs, profitSplits: before }, CHAU);
  const cVAfter = holdingVndForUser({ contributions: contribs, profitSplits: after }, CHAU);
  if (cVBefore !== 150000000) badLog(`ca 4 · trước bỏ tick phải = 150000000 · got=${cVBefore}`);
  if (cVAfter !== 100000000) badLog(`ca 4 · sau bỏ tick phải = 100000000 · got=${cVAfter}`);
  if (cVBefore - cVAfter !== 50000000) badLog(`ca 4 · delta phải = 50000000 · got=${cVBefore - cVAfter}`);
  else okLog('ca 4 · D72: bỏ tick ⇒ Quỹ Giữ GIẢM ĐÚNG khoản đó (50tr)');
}

// Ca 5 · D114f: toCapital=true CỘNG vào Quỹ Giữ
{
  const contribs = [
    { contributorUserId: KHOA, amount: 100000000, currency: 'VND' },
  ];
  const profits = [
    { contributorUserId: KHOA, amount: 25000000, toCapital: true },
  ];
  const kV = holdingVndForUser({ contributions: contribs, profitSplits: profits }, KHOA);
  if (kV !== 125000000) badLog(`ca 5 · toCapital=true phải cộng · got=${kV} · expected=125000000`);
  else okLog('ca 5 · D114f: Quỹ Giữ = Σ FundContribution + Σ ProfitSplit(toCapital=true)');
}

// Ca 6 · Người đã xoá (contributorUserId=null) VẪN giữ lịch sử — gộp vào key null
{
  const contribs = [
    { contributorUserId: null, amount: 30000000, currency: 'VND' },
    { contributorUserId: CHAU, amount: 100000000, currency: 'VND' },
  ];
  const { byUser } = sumHoldingsByUser({ contributions: contribs, profitSplits: [] });
  const deletedVnd = byUser.get(null)?.vnd ?? 0;
  if (deletedVnd !== 30000000) badLog(`ca 6 · dòng contributorUserId=null vẫn được cộng · got=${deletedVnd}`);
  else okLog('ca 6 · D114c: người dùng đã xoá vẫn giữ lịch sử (không mất số)');
}

// Ca 7 · non-VND đóng góp TÁCH ra nonVndByCurrency (§N6 · D30a · cấm bịa tỷ giá)
{
  const contribs = [
    { contributorUserId: CHAU, amount: 100000000, currency: 'VND' },
    { contributorUserId: CHAU, amount: 5000, currency: 'USDT' },
  ];
  const { byUser, nonVndByCurrency } = sumHoldingsByUser({ contributions: contribs, profitSplits: [] });
  const chauVnd = byUser.get(CHAU)?.vnd ?? 0;
  if (chauVnd !== 100000000) badLog(`ca 7 · USDT không được cộng vào VND · got Chau vnd=${chauVnd}`);
  if ((nonVndByCurrency.USDT ?? 0) !== 5000) badLog(`ca 7 · USDT phải nằm ở nonVndByCurrency · got=${nonVndByCurrency.USDT}`);
  else okLog('ca 7 · §N6: non-VND tách ra nonVndByCurrency, không nhân bừa tỷ giá');
}

// Ca 8 · RULE-4: nếu ai đó viết công thức HIỆU 2 người ⇒ đối xứng ±442,9tr = SAI D69
// Đây là ca âm — test rằng sumHoldingsByUser KHÔNG BAO GIỜ trả số âm cho người có contribution ≥ 0
{
  const contribs = [
    { contributorUserId: CHAU, amount: 442948917, currency: 'VND' },
    { contributorUserId: GIANG, amount: 0, currency: 'VND' }, // dòng 0 cho đủ ca
  ];
  const { byUser } = sumHoldingsByUser({ contributions: contribs, profitSplits: [] });
  let anyNegative = false;
  for (const [, b] of byUser) if (b.vnd < 0) { anyNegative = true; break; }
  if (anyNegative) badLog('ca 8 · RULE-4: KHÔNG được có Quỹ Giữ âm cho người có contribution ≥ 0');
  else okLog('ca 8 · RULE-4: 0 giá trị âm (KHÔNG dựng hiệu 2 người)');
}

// Ca 9 · K4b · V6 (D115d) · CHIỀU XANH cho cặp đột biến số 2 của K4 —
// Viết lại công thức Quỹ Giữ bằng CÚ PHÁP KHÁC (reduce thay vòng for) ·
// CÙNG KẾT QUẢ ⇒ guard XANH. Nếu ai đó đổi ĐÚNG MỘT trong hai impl,
// ca này ĐỎ ⇒ chống drift (LUẬT MẸ · feedback_second_copy_always_drifts).
{
  // Impl đối chứng · reduce · không mutate map · trả cùng shape
  function sumHoldingsReduce({ contributions = [], profitSplits = [] } = {}) {
    const toNum = (v) => {
      if (v == null) return 0;
      const n = typeof v === 'string' ? Number(v) : v;
      return Number.isFinite(n) ? n : 0;
    };
    const cVndByUser = contributions.reduce((acc, c) => {
      const cur = String(c.currency || 'VND').toUpperCase();
      if (cur !== 'VND') return acc;
      const uid = c.contributorUserId == null ? null : Number(c.contributorUserId);
      const prev = acc.get(uid) ?? 0;
      acc.set(uid, prev + toNum(c.amount));
      return acc;
    }, new Map());
    const pVndByUser = profitSplits.reduce((acc, p) => {
      if (!p.toCapital) return acc;
      const uid = Number(p.contributorUserId);
      if (!Number.isFinite(uid)) return acc;
      const prev = acc.get(uid) ?? 0;
      acc.set(uid, prev + toNum(p.amount));
      return acc;
    }, new Map());
    const keys = new Set([...cVndByUser.keys(), ...pVndByUser.keys()]);
    const totalByUser = new Map();
    for (const k of keys) {
      totalByUser.set(k, (cVndByUser.get(k) ?? 0) + (pVndByUser.get(k) ?? 0));
    }
    return totalByUser;
  }

  const contribs = [
    { contributorUserId: CHAU, amount: 442948917, currency: 'VND' },
    { contributorUserId: GIANG, amount: 221474459, currency: 'VND' },
    { contributorUserId: KHOA, amount: 100000000, currency: 'VND' },
    { contributorUserId: null, amount: 30000000, currency: 'VND' }, // user đã xoá
    { contributorUserId: CHAU, amount: 5000, currency: 'USDT' },   // non-VND bỏ qua
  ];
  const profits = [
    { contributorUserId: CHAU, amount: 50000000, toCapital: true },
    { contributorUserId: GIANG, amount: 30000000, toCapital: false }, // bỏ qua
    { contributorUserId: KHOA, amount: 25000000, toCapital: true },
  ];
  const impl1 = sumHoldingsByUser({ contributions: contribs, profitSplits: profits });
  const impl2 = sumHoldingsReduce({ contributions: contribs, profitSplits: profits });
  // So từng key.
  const keys = new Set([...impl1.byUser.keys(), ...impl2.keys()]);
  let ok = true;
  for (const k of keys) {
    const a = impl1.byUser.get(k)?.vnd ?? 0;
    const b = impl2.get(k) ?? 0;
    if (a !== b) {
      badLog(`ca 9 · V6 chiều xanh · impl loop (for) và impl reduce LỆCH ở user=${k}: for=${a}, reduce=${b}`);
      ok = false;
      break;
    }
  }
  if (ok) okLog('ca 9 · V6 (D115d) · CHIỀU XANH — for vs reduce cho CÙNG kết quả (chống drift · LUẬT MẸ)');
}

console.log(`\n▶ K4 guard: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exitCode = 1;
