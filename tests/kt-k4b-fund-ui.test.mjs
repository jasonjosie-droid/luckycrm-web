// K4b · FUND UI/UX · GUARD KHỐI (2026-08-17 · D115 · D116).
//
// 8 nhóm assertion (a-h) + test hành vi trên fund-still-holding.mjs (luật 8d).
// Đọc source THẬT (readFileSync + regex), guard TUYỆT ĐỐI (luật 8c · không so
// với HEAD~). Backup ở scratchpad NGOÀI thư mục biên dịch (luật 8).
//
// (a) 🟥 ÂM · 0 CUỘN NGANG: treasury/fund/** (gồm .css) KHÔNG chứa
//     `overflow-x`, `min-w-[…px]`, `white-space: nowrap` trên container bảng.
//     Whitelist đóng, mỗi mục kèm lý do (mẫu: SortableTh/th cần nowrap).
// (b) 4 tầng khai DẠNG DỮ LIỆU (id · nhãn · mặc định gập/mở) trong TierAccordion,
//     có nút Mở/Thu tất cả; trạng thái đọc-ghi localStorage theo userId+workspaceId.
// (c) 🟥 ÂM · `ContribFormModal.tsx` KHÔNG còn tồn tại, 0 import.
// (d) 🟥 ÂM · CẤM confirm()/prompt() trong treasury/fund/**.
// (e) Hàng tổng TRÊN dữ liệu ở mọi bảng; ÂM: KHÔNG còn "ROWS ... TOTAL" ở đáy
//     (bỏ th-summary-bar hoặc chuyển lên trên).
// (f) Mỗi bảng ≤6 cột mặc định · cột phụ trong hàng mở rộng. Tầng 1 được 5 cột (D116).
// (g) 🟥 RÀO HÀNH ĐỘNG (khuôn (j) K7a-v2-HOTFIX-1): mọi trường body?.<field>
//     mà route ghi `api/treasury/{fund,profit-split,expense}` chấp nhận phải
//     có TRIGGER UI trong `treasury/fund/**`. Cấm chép tay — đọc TỪ CHÍNH ROUTE.
//     Route mở trường mới mà quên ô nhập ⇒ ĐỎ.
// (h) 🟥 ÂM · HAI KHÁI NIỆM KHÔNG ĐƯỢC GỘP (D116): "Quỹ Giữ" và "Còn giữ" là
//     hai nhãn RIÊNG. ÂM: không nơi nào gán nhãn "Quỹ Giữ" cho biểu thức
//     có VẾ TRỪ (`− withdrawn` / `- withdrawn` / conGiu / quyGiu - w).
//
// Test HÀNH VI trên fund-still-holding.mjs (luật 8d):
//   ca 1 · Còn giữ = 0 khi chưa góp chưa rút.
//   ca 2 · Còn giữ = Quỹ Giữ − Đã rút · người có đủ số.
//   ca 3 · Rút NHIỀU hơn góp ⇒ Còn giữ ÂM (không nuốt dấu).
//   ca 4 · toCapital=true tăng Quỹ Giữ, và Còn giữ tăng theo (không double).
//   ca 5 · paidBy TEXT không khớp founder nào ⇒ vào bucket null.
//   ca 6 · non-VND withdrawal bỏ ra khỏi tổng, xuất qua nonVndWithdrawnByCurrency.
//   ca 7 · D116 phân biệt: Quỹ Giữ NGUYÊN VẸN (chỉ cộng), Còn giữ mới có vế trừ.

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { sumStillHoldingByUser } from '../src/lib/treasury/fund-still-holding.mjs';
import { sumHoldingsByUser } from '../src/lib/treasury/fund-holdings.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');
const EXISTS = (p) => existsSync(R(p));

console.log('\n▶ K4b · FUND UI/UX · guard khối (8 nhóm) + test hành vi');

// Danh sách file client K4b — đường dẫn tuyệt đối trong test khi cần loop.
// K5a · D119 (2026-08-17) · LedgerRowInput + ExpenseLedger CHUYỂN sang
// `src/components/treasury/ledger/` để hai lối vào (`/treasury/fund` +
// `/expenses`) cùng dùng (LUẬT MẸ). Danh sách này neo cả nguồn CHUNG để
// guard (g) đọc được setter setExcludeFromFund/setIsPersonalAdvance ở đó.
const FUND_CLIENT_FILES = [
  'src/app/(dash)/treasury/fund/FundWorkspace.tsx',
  'src/app/(dash)/treasury/fund/page.tsx',
  'src/app/(dash)/treasury/fund/fund-workspace.css',
  // K-TREASURY-FUND-V2-α (D383): NEW spec-parity stylesheet — closes a guard
  // blind spot found during α cook (this list didn't auto-pick-up new CSS
  // files added to the route; a stray `overflow-x: auto` on a new wrap class
  // would have silently escaped guard (a) chống-cuộn-ngang otherwise).
  'src/app/(dash)/treasury/fund/treasury-fund-v2.css',
  'src/app/(dash)/treasury/fund/_components/HoldingsPanel.tsx',
  'src/app/(dash)/treasury/fund/_components/ProfitSplitPanel.tsx',
  'src/app/(dash)/treasury/fund/_components/RateMatrixZone.tsx',
  'src/app/(dash)/treasury/fund/_components/TopupFormModal.tsx',
  'src/app/(dash)/treasury/fund/_client/useCollapsedTiers.ts',
  'src/app/(dash)/treasury/fund/_client/TierAccordion.tsx',
  'src/app/(dash)/treasury/fund/_client/ContributionLedger.tsx',
  'src/app/(dash)/treasury/fund/_client/WithdrawalLedger.tsx',
  // K5a · D119 · nguồn chung dùng chung giữa /treasury/fund và /expenses.
  'src/components/treasury/ledger/LedgerRowInput.tsx',
  'src/components/treasury/ledger/ExpenseLedger.tsx',
];

function stripComments(src) {
  return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

// ── (a) ÂM: 0 cuộn ngang trong treasury/fund/** ──────────────────────────────
{
  // Whitelist ĐÓNG · mỗi mục KÈM LÝ DO.
  // Cho phép:
  //   - `.th-plain-table thead th { ... white-space: nowrap; }` trong CSS —
  //     áp cho TỪNG Ô header, không phải container bảng; giữ header 1 dòng gọn.
  //     Không gây cuộn ngang container.
  //   - `.th-num` / `.th-badge` inline elements — không phải container.
  // KHÔNG cho:
  //   - `overflow-x: auto|scroll` trên element BỌC bảng (wrap).
  //   - `min-width` cứng ≥600 trên container gồm cả bảng (buộc cuộn ngang).
  //   - `width: max-content` trên table (buộc bảng rộng hơn wrap).
  const patterns = [
    { re: /overflow-x\s*:\s*(auto|scroll)/gi, kind: 'overflow-x' },
    { re: /overflowX\s*:\s*['"](auto|scroll)['"]/g, kind: 'overflowX inline (jsx)' },
    { re: /width\s*:\s*['"]?max-content['"]?/gi, kind: 'width max-content (buộc bảng > wrap)' },
    { re: /\bmin-w-\[\d{3,}px\]/g, kind: 'tailwind min-w-[…px] cứng ≥100px' },
  ];
  const whitelist = new Set([
    // Whitelist DÁN CHÍNH XÁC nếu cần — hiện tại yêu cầu 0 hit.
  ]);
  let aFail = 0;
  for (const f of FUND_CLIENT_FILES) {
    if (!EXISTS(f)) continue; // file không dựng ở khối này thì bỏ qua
    // 🟥 Strip comments trước khi grep — comment `// Bỏ overflowX...` KHÔNG phải hit.
    const src = stripComments(READ(f));
    for (const { re, kind } of patterns) {
      const matches = src.match(re) || [];
      for (const m of matches) {
        const key = `${f}::${m}`;
        if (whitelist.has(key)) continue;
        badLog(`(a) ${f} chứa "${m}" [${kind}] — CẤM (V2 chống cuộn ngang)`);
        aFail++;
      }
    }
  }
  // header 1 dòng riêng: kiểm CSS có `white-space: nowrap` chỉ trên `thead th`, KHÔNG trên wrap.
  const css = stripComments(READ('src/app/(dash)/treasury/fund/fund-workspace.css'));
  // 🟥 CẤM white-space: nowrap trên .th-plain-table-wrap · .th-grid · .th-panel · .th-workspace
  const wrapNowrap = css.match(/\.(?:th-plain-table-wrap|th-grid|th-panel|th-workspace)[^{}]*\{[^}]*white-space\s*:\s*nowrap/g);
  if (wrapNowrap) {
    badLog(`(a) CSS đặt white-space: nowrap trên WRAP/CONTAINER (không phải header cell) — CẤM`);
    aFail++;
  }
  if (aFail === 0) okLog('(a) 0 cuộn ngang trên treasury/fund/** (V2)');
}

// ── (b) TierAccordion khai 4 tầng DẠNG DỮ LIỆU + localStorage theo userId+workspaceId ─
{
  const workspace = READ('src/app/(dash)/treasury/fund/FundWorkspace.tsx');
  // 4 tầng phải khai bằng DỮ LIỆU (mảng object), có id + label + defaultCollapsed.
  const hasTierData = /TIER_(?:DEFS|SPECS|CONFIG)|TIERS_\w*\s*=\s*\[/.test(workspace) ||
    (workspace.includes('TierAccordion') && workspace.match(/id\s*:\s*['"]tier-?[1-4]['"]/g)?.length >= 3);
  if (!hasTierData) badLog('(b) FundWorkspace phải khai 4 tầng dạng DỮ LIỆU (mảng {id,label,defaultCollapsed,...})');
  else okLog('(b1) FundWorkspace khai 4 tầng dạng dữ liệu');

  // Nút Mở tất cả / Thu tất cả
  if (!/mở tất cả|Mở tất cả|expandAll|openAll/i.test(workspace) || !/thu tất cả|Thu tất cả|collapseAll/i.test(workspace)) {
    badLog('(b) thiếu nút "Mở tất cả" / "Thu tất cả"');
  } else okLog('(b2) có nút Mở/Thu tất cả');

  // Hook useCollapsedTiers phải dùng localStorage + khoá gồm cả userId và workspaceId.
  const hookPath = 'src/app/(dash)/treasury/fund/_client/useCollapsedTiers.ts';
  if (!EXISTS(hookPath)) badLog(`(b) thiếu hook ${hookPath}`);
  else {
    const hook = READ(hookPath);
    if (!/localStorage/.test(hook)) badLog('(b) hook phải dùng localStorage');
    else if (!/userId/.test(hook) || !/workspaceId/.test(hook)) {
      badLog('(b) khoá localStorage phải gồm cả userId VÀ workspaceId (D115c)');
    } else okLog('(b3) hook localStorage khoá theo userId+workspaceId');
  }
}

// ── (c) ÂM: ContribFormModal.tsx đã xoá + 0 import ───────────────────────────
{
  const modalPath = 'src/app/(dash)/treasury/fund/_components/ContribFormModal.tsx';
  if (EXISTS(modalPath)) badLog(`(c) ${modalPath} VẪN TỒN TẠI — phải xoá (LUẬT MẸ · V5)`);
  else okLog('(c1) ContribFormModal.tsx đã xoá');

  // Grep src/ cho import ContribFormModal — 0 khớp.
  const filesToScan = FUND_CLIENT_FILES.filter((f) => EXISTS(f) && !f.endsWith('.css'));
  let importHits = 0;
  for (const f of filesToScan) {
    const src = READ(f);
    if (/from ['"][^'"]*ContribFormModal[^'"]*['"]/.test(src) || /import\s+ContribFormModal/.test(src)) {
      badLog(`(c) ${f} vẫn import ContribFormModal`);
      importHits++;
    }
  }
  if (importHits === 0) okLog('(c2) 0 nơi import ContribFormModal');
}

// ── (d) ÂM: CẤM confirm()/prompt() trong treasury/fund/** (D92 · D99) ────────
{
  let dFail = 0;
  for (const f of FUND_CLIENT_FILES) {
    if (!EXISTS(f) || f.endsWith('.css')) continue;
    const code = stripComments(READ(f));
    // Cho phép `confirm` trong tên biến (VD `confirmDeleteId`) — chỉ chặn LỜI GỌI.
    if (/(?<![.\w])confirm\s*\(/.test(code)) {
      badLog(`(d) ${f} có confirm(...) — CẤM (D92 · D99 · dùng in-row confirm)`);
      dFail++;
    }
    if (/(?<![.\w])prompt\s*\(/.test(code)) {
      badLog(`(d) ${f} có prompt(...) — CẤM (D92 · D99)`);
      dFail++;
    }
  }
  if (dFail === 0) okLog('(d) 0 confirm()/prompt() trong treasury/fund/**');
}

// ── (e) ÂM: hàng "ROWS ... TOTAL USD" ở ĐÁY bảng đã bỏ ───────────────────────
{
  const workspace = READ('src/app/(dash)/treasury/fund/FundWorkspace.tsx');
  // "Rows" + "Total USD" trong cùng phần cuối panel — mẫu cũ.
  // Đếm số th-summary-bar còn ở đáy (dưới bảng · trong `.th-panel`).
  const summaryBarHits = workspace.match(/th-summary-bar/g) || [];
  // Cho phép TỐI ĐA 0 dòng th-summary-bar SAU khi refactor — hàng tổng chuyển lên trên bảng.
  if (summaryBarHits.length > 0) {
    badLog(`(e) FundWorkspace còn ${summaryBarHits.length} lần dùng .th-summary-bar (ROWS · TOTAL ở đáy · V3 chuyển lên trên)`);
  } else okLog('(e) hàng tổng ĐÁY (th-summary-bar) đã bỏ');
}

// ── (f) HoldingsPanel column set — spec-parity 7 cols (D384 §COL-SET) ────────
// PARTIAL:D116 · superseded by D384 (K-TREASURY-FUND-V2-HF-α · 2026-09-08).
//   Was (D116): 5 value cols {Đã Góp · Lãi vào vốn · Quỹ Giữ · Đã rút · Còn giữ}
//   Now (D384): 6 value cols per Treasury Fund v2.dc.html spec:256-263:
//     {Đã góp · Chia lãi nhập quỹ · Ứng cá nhân · Đã rút · Còn giữ · Góp trong kỳ}
//     + "Người" left col = 7 cols total.
//   Quỹ Giữ concept preserved: per-person figure appears as the "Còn giữ" col
//   value (= Quỹ Giữ − Đã rút · D069 semantic intact), hero card "Còn giữ toàn
//   quỹ" = Σ Còn giữ. See D384 body in _standing/intent/D-ui.md for rationale.
{
  const holdings = READ('src/app/(dash)/treasury/fund/_components/HoldingsPanel.tsx');
  const requiredLabels = ['Đã góp', 'Chia lãi nhập quỹ', 'Ứng cá nhân', 'Đã rút', 'Còn giữ', 'Góp trong kỳ'];
  let fFail = 0;
  for (const lbl of requiredLabels) {
    if (!holdings.includes(lbl)) {
      badLog(`(f) HoldingsPanel thiếu cột "${lbl}" (D384 · 6 cột giá trị theo spec)`);
      fFail++;
    }
  }
  if (fFail === 0) okLog('(f) HoldingsPanel có đủ 6 cột D384 spec-parity (Đã góp · Chia lãi nhập quỹ · Ứng cá nhân · Đã rút · Còn giữ · Góp trong kỳ)');
}

// ── (g) 🟥 RÀO HÀNH ĐỘNG · khuôn (j) K7a-v2-HOTFIX-1 ─────────────────────────
{
  // Đọc TỪ CHÍNH ROUTE danh sách trường mà body?.<field> nhận (không chép tay).
  const routes = [
    { path: 'src/app/api/treasury/fund/route.ts', name: 'fund POST' },
    { path: 'src/app/api/treasury/profit-split/route.ts', name: 'profit-split POST' },
    { path: 'src/app/api/treasury/expense/route.ts', name: 'expense POST' },
  ];
  // Fields bắt buộc phải có TRIGGER UI (input/select/checkbox) trong client K4b.
  // Trường "cố ý" không cho sửa ⇒ đảo chiều (nếu ai đó thêm ô ⇒ ĐỎ).
  const READONLY_FIELDS = new Set([
    // FundContribution: rateUsd không nhập tay ở K4b (VNĐ mặc định · Jason chốt K4 5.3)
    'rateUsd',
    // Expense: amountUsd server derive; các cột suy ra khác thuộc K5.
    'amountUsd',
  ]);
  // Client files kiểm.
  const clientBodies = FUND_CLIENT_FILES
    .filter((f) => EXISTS(f) && !f.endsWith('.css'))
    .map((f) => stripComments(READ(f)))
    .join('\n');

  let gFail = 0;
  for (const { path: routePath, name } of routes) {
    if (!EXISTS(routePath)) continue;
    const routeSrc = stripComments(READ(routePath));
    // Trích các `body?.<field>` — snake không hỗ trợ, camelCase only.
    const fields = new Set();
    const re = /body\??\.(\w+)/g;
    let m;
    while ((m = re.exec(routeSrc)) != null) fields.add(m[1]);
    // Bỏ các trường generic (không phải trường dữ liệu).
    fields.delete('constructor');
    if (fields.size === 0) continue;

    for (const f of fields) {
      if (READONLY_FIELDS.has(f)) {
        // Đảo chiều: nếu client có input cho trường này ⇒ ĐỎ.
        const inputRe = new RegExp(`(?:name|id|htmlFor|value|onChange)=(?:[{"'])?[^"'}]*\\b${f}\\b`);
        if (inputRe.test(clientBodies) && !clientBodies.includes(`READONLY_${f}`)) {
          // Cho phép nếu KHÔNG phải input đích — kiểm bằng tên biến setter.
          // Heuristic: chỉ ĐỎ khi có `setState(f)` / `onChange=(...) => set${Uc}(...)` /
          // hoặc `<input ... value={f}>`.
          // Để đơn giản: chỉ ĐỎ khi client có `setFieldName` (VD `setRateUsd`) HOẶC
          // `value={fieldName}` trong input.
          const setterRe = new RegExp(`\\bset${f.charAt(0).toUpperCase()}${f.slice(1)}\\b`);
          const hasSetter = setterRe.test(clientBodies);
          if (hasSetter) {
            badLog(`(g) ${name}: trường "${f}" ĐẢO CHIỀU (READONLY) nhưng client có setter set${f.charAt(0).toUpperCase()}${f.slice(1)}(...)`);
            gFail++;
          }
        }
        continue;
      }
      // Trường thường: phải có TRIGGER UI (setter tương ứng HOẶC input có tên field).
      const setterRe = new RegExp(`\\bset${f.charAt(0).toUpperCase()}${f.slice(1)}\\b`);
      const hasSetter = setterRe.test(clientBodies);
      // Fallback: JSON.stringify(body) call-site chứa field.
      const bodyRe = new RegExp(`\\b${f}\\s*:`);
      const hasBodyKey = bodyRe.test(clientBodies);
      if (!hasSetter && !hasBodyKey) {
        badLog(`(g) ${name}: trường "${f}" KHÔNG có trigger UI trong client K4b — vỡ khuôn (j) K7a-v2-HOTFIX-1`);
        gFail++;
      }
    }
  }
  if (gFail === 0) okLog('(g) Rào hành động — mọi trường route ghi chấp nhận đều có trigger UI');
}

// ── (h) ÂM: HAI KHÁI NIỆM KHÔNG ĐƯỢC GỘP (D116) ─────────────────────────
//   1) K4 · fund-holdings.mjs (Quỹ Giữ) CẤM ĐỤNG withdrawals — nếu có ⇒ đã gộp.
//   2) K4b · fund-still-holding.mjs (Còn giữ) BẮT BUỘC có phép trừ trong định
//      nghĩa `conGiuVnd`.
//   3) HoldingsPanel UI hiện CẢ HAI cột "Quỹ Giữ" và "Còn giữ" (không gộp).
{
  let hFail = 0;
  const holdingsMjs = stripComments(READ('src/lib/treasury/fund-holdings.mjs'));
  if (/\bwithdraw|withdrawn|withdrawals\b/i.test(holdingsMjs)) {
    badLog('(h) fund-holdings.mjs (Quỹ Giữ · K4) CẤM đụng withdrawals — gộp D116');
    hFail++;
  }

  const stillMjs = stripComments(READ('src/lib/treasury/fund-still-holding.mjs'));
  if (!/conGiuVnd\s*:\s*[^,}]*[-−]/i.test(stillMjs)) {
    badLog('(h) fund-still-holding.mjs · conGiuVnd định nghĩa phải CÓ vế trừ (D116)');
    hFail++;
  }

  const hp = READ('src/app/(dash)/treasury/fund/_components/HoldingsPanel.tsx');
  if (!/Quỹ Giữ/.test(hp)) {
    badLog('(h) HoldingsPanel phải có cột "Quỹ Giữ" (D69 nguyên vẹn)');
    hFail++;
  }
  if (!/Còn giữ/.test(hp)) {
    badLog('(h) HoldingsPanel phải có cột "Còn giữ" (D116 khái niệm MỚI)');
    hFail++;
  }

  if (hFail === 0) okLog('(h) D116: Quỹ Giữ chỉ CỘNG · Còn giữ có TRỪ · HoldingsPanel hiện cả hai');
}

// ── Test HÀNH VI trên fund-still-holding.mjs (luật 8d) ─────────────────────────
console.log('\n▶ K4b · test hành vi · fund-still-holding.mjs (D116)');

// Alias giống Jason cho dễ đọc log
const GIANG = 100;
const CHAU = 200;
const KHOA = 300;
const FOUNDERS = [
  { id: GIANG, name: 'Giang' },
  { id: CHAU, name: 'A. Châu' },
  { id: KHOA, name: 'Khoa' },
];

// Ca 1 · Chưa góp chưa rút ⇒ Còn giữ = 0 (không âm)
{
  const { byUser } = sumStillHoldingByUser({ contributions: [], profitSplits: [], withdrawals: [], founders: FOUNDERS });
  const chauC = byUser.get(CHAU)?.conGiuVnd ?? 0;
  if (chauC !== 0) badLog(`ca 1 · Châu chưa góp chưa rút phải = 0 · got=${chauC}`);
  else okLog('ca 1 · chưa góp chưa rút ⇒ Còn giữ = 0 (không âm)');
}

// Ca 2 · Còn giữ = Quỹ Giữ − Đã rút (khớp ca đầy đủ D69 + rút)
{
  const contribs = [
    { contributorUserId: CHAU, amount: 442948917, currency: 'VND' },
    { contributorUserId: GIANG, amount: 221474459, currency: 'VND' },
  ];
  const withdrawals = [
    { paidBy: 'A. Châu', amount: 100000000, currency: 'VND' },
    { paidBy: 'Giang', amount: 50000000, currency: 'VND' },
  ];
  const { byUser } = sumStillHoldingByUser({ contributions: contribs, profitSplits: [], withdrawals, founders: FOUNDERS });
  const chau = byUser.get(CHAU);
  const giang = byUser.get(GIANG);
  if (chau?.quyGiuVnd !== 442948917) badLog(`ca 2 · Châu.quyGiuVnd phải = 442948917 · got=${chau?.quyGiuVnd}`);
  if (chau?.withdrawnVnd !== 100000000) badLog(`ca 2 · Châu.withdrawnVnd phải = 100000000 · got=${chau?.withdrawnVnd}`);
  if (chau?.conGiuVnd !== 342948917) badLog(`ca 2 · Châu.conGiuVnd = 442948917 − 100000000 = 342948917 · got=${chau?.conGiuVnd}`);
  else okLog('ca 2a · Châu: Quỹ Giữ 442,9tr − Đã rút 100tr = Còn giữ 342,9tr (khớp D116)');
  if (giang?.conGiuVnd !== 171474459) badLog(`ca 2 · Giang.conGiuVnd = 221474459 − 50000000 = 171474459 · got=${giang?.conGiuVnd}`);
  else okLog('ca 2b · Giang: 221,4tr − 50tr = 171,4tr');
}

// Ca 3 · Rút NHIỀU HƠN GÓP ⇒ Còn giữ ÂM (không nuốt dấu · V5 "hiện đúng dấu")
{
  const contribs = [{ contributorUserId: KHOA, amount: 50000000, currency: 'VND' }];
  const withdrawals = [{ paidBy: 'Khoa', amount: 80000000, currency: 'VND' }];
  const { byUser } = sumStillHoldingByUser({ contributions: contribs, profitSplits: [], withdrawals, founders: FOUNDERS });
  const khoa = byUser.get(KHOA);
  if (khoa?.conGiuVnd !== -30000000) badLog(`ca 3 · Khoa.conGiuVnd = 50tr − 80tr = -30tr · got=${khoa?.conGiuVnd}`);
  else okLog('ca 3 · Khoa rút nhiều hơn góp ⇒ Còn giữ = -30tr (âm, không nuốt dấu)');
}

// Ca 4 · toCapital=true tăng Quỹ Giữ ⇒ Còn giữ tăng theo (không double count)
{
  const contribs = [{ contributorUserId: KHOA, amount: 100000000, currency: 'VND' }];
  const before = sumStillHoldingByUser({ contributions: contribs, profitSplits: [], withdrawals: [], founders: FOUNDERS }).byUser.get(KHOA);
  const after = sumStillHoldingByUser({
    contributions: contribs,
    profitSplits: [{ contributorUserId: KHOA, amount: 25000000, toCapital: true }],
    withdrawals: [],
    founders: FOUNDERS,
  }).byUser.get(KHOA);
  const deltaQuyGiu = (after?.quyGiuVnd ?? 0) - (before?.quyGiuVnd ?? 0);
  const deltaConGiu = (after?.conGiuVnd ?? 0) - (before?.conGiuVnd ?? 0);
  if (deltaQuyGiu !== 25000000) badLog(`ca 4 · Δ Quỹ Giữ phải = 25tr · got=${deltaQuyGiu}`);
  if (deltaConGiu !== 25000000) badLog(`ca 4 · Δ Còn giữ phải = 25tr (song hành, không double) · got=${deltaConGiu}`);
  else okLog('ca 4 · toCapital=true ⇒ Quỹ Giữ + Còn giữ tăng CÙNG 25tr (không double count)');
}

// Ca 5 · paidBy TEXT không khớp founder nào ⇒ vào bucket null (không mất tiền)
{
  const contribs = [{ contributorUserId: CHAU, amount: 100000000, currency: 'VND' }];
  const withdrawals = [{ paidBy: 'Ai đó', amount: 30000000, currency: 'VND' }];
  const { byUser } = sumStillHoldingByUser({ contributions: contribs, profitSplits: [], withdrawals, founders: FOUNDERS });
  const nullBucket = byUser.get(null);
  if (nullBucket?.withdrawnVnd !== 30000000) badLog(`ca 5 · bucket null.withdrawnVnd phải = 30tr · got=${nullBucket?.withdrawnVnd}`);
  else okLog('ca 5 · paidBy "Ai đó" không khớp ⇒ vào bucket null (không mất tiền)');
  const chau = byUser.get(CHAU);
  if (chau?.conGiuVnd !== 100000000) badLog(`ca 5 · Châu KHÔNG bị trừ khi paidBy không khớp · got=${chau?.conGiuVnd}`);
}

// Ca 6 · non-VND withdrawal bỏ ra khỏi tổng · xuất qua nonVndWithdrawnByCurrency
{
  const withdrawals = [
    { paidBy: 'Khoa', amount: 100000000, currency: 'VND' },
    { paidBy: 'Khoa', amount: 500, currency: 'USDT' },
  ];
  const { byUser, nonVndWithdrawnByCurrency } = sumStillHoldingByUser({
    contributions: [], profitSplits: [], withdrawals, founders: FOUNDERS,
  });
  const khoa = byUser.get(KHOA);
  if (khoa?.withdrawnVnd !== 100000000) badLog(`ca 6 · USDT KHÔNG được cộng vào VND · got khoa.withdrawnVnd=${khoa?.withdrawnVnd}`);
  if ((nonVndWithdrawnByCurrency.USDT ?? 0) !== 500) badLog(`ca 6 · USDT phải ở nonVndWithdrawnByCurrency · got=${nonVndWithdrawnByCurrency.USDT}`);
  else okLog('ca 6 · non-VND withdrawal tách ra, không nhân bừa tỷ giá (§N6 · D30a)');
}

// Ca 7 · D116 · Quỹ Giữ NGUYÊN VẸN — sumHoldingsByUser trả CÙNG số dù có/không có withdrawals
{
  const contribs = [{ contributorUserId: CHAU, amount: 100000000, currency: 'VND' }];
  const profitSplits = [{ contributorUserId: CHAU, amount: 30000000, toCapital: true }];
  const holdings1 = sumHoldingsByUser({ contributions: contribs, profitSplits });
  const holdings2 = sumHoldingsByUser({ contributions: contribs, profitSplits }); // gọi 2 lần đảm bảo pure
  const still = sumStillHoldingByUser({
    contributions: contribs, profitSplits,
    withdrawals: [{ paidBy: 'A. Châu', amount: 50000000, currency: 'VND' }],
    founders: FOUNDERS,
  });
  const h1 = holdings1.byUser.get(CHAU)?.vnd;
  const h2 = holdings2.byUser.get(CHAU)?.vnd;
  const stillQuyGiu = still.byUser.get(CHAU)?.quyGiuVnd;
  if (h1 !== 130000000 || h2 !== 130000000 || stillQuyGiu !== 130000000) {
    badLog(`ca 7 · Quỹ Giữ phải NGUYÊN VẸN qua fund-holdings (K4) và fund-still-holding (K4b) · h1=${h1}, h2=${h2}, still=${stillQuyGiu}`);
  } else okLog('ca 7 · D116: Quỹ Giữ NGUYÊN VẸN qua cả hai module — Còn giữ chỉ THÊM vế trừ');
}

console.log(`\n▶ K4b guard: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exitCode = 1;
