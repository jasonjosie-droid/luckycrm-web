// D142 · HF-FUND-KPI-VND · GUARD KHỐI (V5 · 5 nhóm a-e).
//
// Đọc SOURCE THẬT (readFileSync) + hàm thuần import (luật 8d · E13). Guard TUYỆT
// ĐỐI (luật 8c · không so với HEAD~). Assertion "TRƯỚC"/thứ tự neo BẰNG VỊ TRÍ
// (T4 · bài học §K7c-α-FIX-2).
//
// 5 NHÓM (V5 §D142):
//   (a) 🟥 ÂM · TOÀN CỤC: amountToUsd + amountToVnd + topupSourceToVnd đều có
//        chữ ký `number | null` (không có `: number` legacy) và 0 nhánh `return 0`
//        cho ca thiếu rate. amountToUsd + amountToVnd: return null cho non-VND
//        non-USD (E8 cấm neo USDT/USDC = USD 1:1).
//   (b) 🟥 ÂM: 0 call-site dùng `?? 0` / `|| 0` trên kết quả hàm quy đổi
//        (amountToUsd | amountToVnd | topupSourceToVnd) — đó là tái tạo con bệnh.
//   (c) 🟥 DƯƠNG · hành vi (E20 · hình dạng THẬT của nguồn): computeFundKpiVnd
//        với bộ số D142(⑥) — góp 22,000,001 VND không rate ⇒ 22,000,001;
//        Số dư ròng ra 15,957,001. + Ca đảo: non-VND non-USD ⇒ null + counter,
//        KHÔNG lặng lẽ 0.
//   (d) 🟥 DƯƠNG/ÂM · Lãi/Lỗ đòi ĐỦ 3 vế (`hoặc` → `và`), thiếu vế ⇒ NÊU TÊN vế
//        thiếu; mặt DƯƠNG E17: đủ 3 ⇒ VẪN ra số.
//   (e) 🟥 §0.1e · DI DỜI ĐƯỢC: KPI khai bằng dữ liệu (KPI_DEFS[] · KPI_DEFS.map),
//        0 chuỗi `/slug` trong lib, 0 đường dẫn trong nhãn, không hardcode ô
//        ngoài loop; T4 thứ tự KPI đo bằng VỊ TRÍ.
//
// ≥4 cặp đột biến 2 chiều (E13):
//   (a-mut) return null → return 0 · (b-mut) chèn `?? 0` sau call · (d-mut) khôi
//   phục biểu thức `hoặc` cũ · (e-mut) hoán vị 2 entry KPI_DEFS. Mỗi nhóm ĐỎ ≥1.

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeFundKpiVnd,
  amountToVnd,
  topupSourceToVnd,
} from '../src/lib/treasury/fund-kpi-vnd.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SRC = resolve(ROOT, 'src');
const SERVICE_TS = resolve(SRC, 'lib/treasury/service.ts');
const KPI_MJS = resolve(SRC, 'lib/treasury/fund-kpi-vnd.mjs');
const FUND_PAGE = resolve(SRC, 'app/(dash)/treasury/fund/page.tsx');
const FUND_WORKSPACE = resolve(SRC, 'app/(dash)/treasury/fund/FundWorkspace.tsx');

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => cond ? okLog(msg) : badLog(msg);
const read = (p) => readFileSync(p, 'utf8');

// Khuôn stripComments dùng chung với kt-k5b · kt-k4b — giữ VỊ TRÍ ký tự bằng
// cách replace nội dung comment bằng spaces cùng chiều dài (để regex `^\}` ở
// multiline vẫn khớp cột 0).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ D142 · HF-FUND-KPI-VND · guard khối V5 (5 nhóm · E13 · T4)');

// ═══ (a) 🟥 ÂM · CHỮ KÝ `| null` · 0 nhánh `return 0` cho thiếu rate ═════════
{
  const serviceSrc = stripComments(read(SERVICE_TS));
  const kpiSrc = stripComments(read(KPI_MJS));

  // (a1) amountToUsd chữ ký: `: number | null`
  const usdSigRe = /function\s+amountToUsd\s*\([^)]*\)\s*:\s*number\s*\|\s*null\s*\{/;
  assert(usdSigRe.test(serviceSrc), '(a1) amountToUsd chữ ký `(): number | null`');

  // (a2) amountToUsd body: 0 `return 0`
  const usdBodyM = serviceSrc.match(/function\s+amountToUsd\s*\([^)]*\)\s*:\s*[^{]*\{([\s\S]*?)^\}/m);
  assert(usdBodyM, '(a2-pre) tìm được body amountToUsd');
  if (usdBodyM) {
    const body = usdBodyM[1];
    assert(!/return\s+0\s*;/.test(body), '(a2) amountToUsd body 0 nhánh `return 0`');
    assert(/return\s+null\s*;/.test(body), '(a2b) amountToUsd body CÓ nhánh `return null` (thiếu rate)');
    // ĐỘT BIẾN (a-mut · E13): giả sử ai đó đổi `return null` → `return 0`
    const mutated = body.replace(/return\s+null\s*;/, 'return 0;');
    assert(/return\s+0\s*;/.test(mutated), '(a-mut) đột biến "return null → return 0" ⇒ assertion ĐỎ');
  }

  // (a3) amountToVnd tồn tại + có nhánh null cho non-VND non-USD
  assert(/export\s+function\s+amountToVnd\s*\(/.test(kpiSrc), '(a3) amountToVnd tồn tại trong fund-kpi-vnd.mjs');
  const vndBodyM = kpiSrc.match(/export\s+function\s+amountToVnd\s*\([^)]*\)\s*\{([\s\S]*?)^\}/m);
  if (vndBodyM) {
    const body = vndBodyM[1];
    assert(/return\s+null\s*;/.test(body), '(a3a) amountToVnd body CÓ `return null` (non-VND non-USD)');
    assert(!/return\s+0\s*;/.test(body), '(a3b) amountToVnd body 0 nhánh `return 0`');
  }

  // (a4) topupSourceToVnd tương tự
  const tpBodyM = kpiSrc.match(/export\s+function\s+topupSourceToVnd\s*\([^)]*\)\s*\{([\s\S]*?)^\}/m);
  if (tpBodyM) {
    const body = tpBodyM[1];
    assert(/return\s+null\s*;/.test(body), '(a4a) topupSourceToVnd body CÓ `return null` (thiếu amountSource/rateVndPerUnit)');
    assert(!/return\s+0\s*;/.test(body), '(a4b) topupSourceToVnd body 0 nhánh `return 0`');
  }
}

// ═══ (b) 🟥 ÂM · 0 call-site `?? 0` / `|| 0` trên kết quả hàm quy đổi ═══════
{
  const files = [
    ['service.ts', SERVICE_TS],
    ['fund-kpi-vnd.mjs', KPI_MJS],
    ['fund/page.tsx', FUND_PAGE],
    ['FundWorkspace.tsx', FUND_WORKSPACE],
  ];
  // Pattern: <fn>(...) [?? 0 | || 0]
  // Bắt "kết quả hàm quy đổi" bị `?? 0` hoặc `|| 0` masking (E13 · D142c cấm tuyệt đối).
  const violations = [];
  for (const [label, path] of files) {
    const src = stripComments(read(path));
    // regex bắt hết ca (không state — dùng match với global flag)
    const re = /(amountToUsd|amountToVnd|topupSourceToVnd)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*(?:\?\?|\|\|)\s*0(?!\w)/g;
    const m = src.match(re);
    if (m) violations.push(`${label}: ${m.length} vi phạm — ${m.join(' · ')}`);
  }
  assert(violations.length === 0, `(b) 0 call-site \`?? 0\`/\`|| 0\` trên hàm quy đổi (4 file). Đo: ${violations.join(' || ') || 'sạch'}`);

  // ĐỘT BIẾN (b-mut · E13): giả lập một chỗ vi phạm — cùng regex phải ĐỎ trên chuỗi mutated
  const mutated1 = 'const usd = amountToUsd(amt, cur, rate) ?? 0;';
  const mutated2 = 'const v = amountToVnd(a, c, r) || 0;';
  const mutRe = /(amountToUsd|amountToVnd|topupSourceToVnd)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*(?:\?\?|\|\|)\s*0(?!\w)/;
  assert(mutRe.test(mutated1), '(b-mut1) đột biến `amountToUsd(...) ?? 0` ⇒ ĐỎ');
  assert(mutRe.test(mutated2), '(b-mut2) đột biến `amountToVnd(...) || 0` ⇒ ĐỎ');
}

// ═══ (c) 🟥 DƯƠNG · hành vi computeFundKpiVnd (E20 · hình dạng THẬT) ═══════
{
  // Ca 1 (nghiệm thu D142(⑥) · hình dạng THẬT của nguồn: VND-native, không rate):
  //   góp 22,000,001 VND · chi khác 100,000 VND · TT VNĐ 2 đợt = 5,943,000 · commission 0
  //   ⇒ Đã góp = 22,000,001 · Số dư ròng = 15,957,001
  const ca1 = computeFundKpiVnd({
    contributions: [{ amount: 22000001, currency: 'VND', rateUsd: null }],
    expenses: [{ amount: 100000, currency: 'VND', rateUsd: null }],
    topups: [
      { amountSource: 4000, rateVndPerUnit: 1250 },  // 5,000,000
      { amountSource: 943,  rateVndPerUnit: 1000 },  // 943,000
    ],
    commissions: [],
  });
  assert(ca1.totalContributionsVnd === 22000001, '(c1) Đã góp = 22,000,001 (VND-native · không rate) — E20');
  assert(ca1.totalExpensesVnd === 100000, '(c2) Chi phí VND = 100,000');
  assert(ca1.totalTopupsVnd === 5943000, '(c3) TT VNĐ Σ 2 đợt nạp = 5,943,000 (amountSource × rateVndPerUnit · RULE-3 khớp Tầng 3)');
  assert(ca1.totalCommissionsVnd === 0, '(c4) Commission = 0 (không có)');
  assert(ca1.netBalanceVnd === 15957001, '(c5) Số dư ròng = 15,957,001 (22M − 100k − 5.943M + 0)');

  // Ca 2 (E13 · đột biến 2 chiều): non-VND non-USD ⇒ COUNTER, KHÔNG 0
  //   Nếu impl lỡ trả 0 thay null, c6 vẫn XANH (0 == 0) NHƯNG c7 sẽ ĐỎ (counter = 0)
  //   ⇒ hai assertion cùng lúc bắt được đột biến này.
  const ca2 = computeFundKpiVnd({
    contributions: [{ amount: 100, currency: 'EUR', rateUsd: null }],
    expenses: [], topups: [], commissions: [],
  });
  assert(ca2.totalContributionsVnd === 0, '(c6) EUR không rate ⇒ 0 vào total (không cộng bừa)');
  assert(ca2.contributionsNonVndByCurrency.EUR === 100, '(c7) EUR không rate ⇒ ĐẾM 100 vào contributionsNonVndByCurrency');

  // Ca 3 (hàm thuần amountToVnd — sanity từng nhánh)
  assert(amountToVnd(100, 'EUR', null) === null, '(c8) amountToVnd EUR null ⇒ null (không phải 0)');
  assert(amountToVnd(22000001, 'VND', null) === 22000001, '(c9) amountToVnd VND-native ⇒ amount thẳng (không đi qua rateUsd)');
  assert(amountToVnd(1, 'USD', 25000) === 25000, '(c10) amountToVnd USD × rateUsd(VND/USD) = VND');
  // E8 · CẤM neo USDT/USDC ≈ USD 1:1 — dù có rateUsd, USDT vẫn ⇒ null
  assert(amountToVnd(100, 'USDT', 25000) === null, '(c11) USDT có rateUsd VẪN ⇒ null (rateUsd chỉ dành cho USD · E8 cấm neo)');

  // Ca 4 (topupSourceToVnd — cùng công thức Tầng 3)
  assert(topupSourceToVnd(4000, 1250) === 5000000, '(c12) topupSourceToVnd 4000 × 1250 = 5,000,000');
  assert(topupSourceToVnd(null, 1250) === null, '(c13) thiếu amountSource ⇒ null');
  assert(topupSourceToVnd(4000, null) === null, '(c14) thiếu rateVndPerUnit ⇒ null');

  // Ca 5 (đột biến 2 chiều): topup thiếu rate ⇒ counter, KHÔNG cộng bừa
  const ca5 = computeFundKpiVnd({
    contributions: [], expenses: [], commissions: [],
    topups: [{ amountSource: 5943000, rateVndPerUnit: null }],
  });
  assert(ca5.totalTopupsVnd === 0, '(c15) topup thiếu rate ⇒ 0 vào total');
  assert(ca5.topupsMissingVndRateCount === 1, '(c16) topup thiếu rate ⇒ ĐẾM 1 (nếu ai đổi thành `?? 0` ẩn, đây ĐỎ)');

  // Ca 6 (commission non-VND counter)
  const ca6 = computeFundKpiVnd({
    contributions: [], expenses: [], topups: [],
    commissions: [
      { grossAmount: 1000, currency: 'VND' },
      { grossAmount: 50, currency: 'USD' },
    ],
  });
  assert(ca6.totalCommissionsVnd === 1000, '(c17) chỉ commission VND cộng vào total');
  assert(ca6.commissionsNonVndByCurrency.USD === 50, '(c18) commission USD ⇒ counter (không lặng lẽ 0)');

  // Ca 7 (netBalance ÂM khi topup > góp — công thức ④ giữ nguyên, không nuốt dấu)
  const caNeg = computeFundKpiVnd({
    contributions: [{ amount: 1000, currency: 'VND', rateUsd: null }],
    expenses: [], commissions: [],
    topups: [{ amountSource: 5000, rateVndPerUnit: 1 }],
  });
  assert(caNeg.netBalanceVnd === -4000, '(c19) netBalance ÂM khi topup > góp (công thức ④ giữ · không nuốt dấu)');
}

// ═══ (d) 🟥 DƯƠNG/ÂM · Lãi/Lỗ đủ 3 vế · nêu TÊN vế thiếu · E17 mặt DƯƠNG ══
{
  const wsSrc = stripComments(read(FUND_WORKSPACE));
  const pageSrc = stripComments(read(FUND_PAGE));

  // (d1-2) PnlPayload có hasCommissionData + hasOtherExpenseData
  assert(/hasCommissionData\s*:\s*boolean/.test(wsSrc), '(d1) PnlPayload có `hasCommissionData: boolean`');
  assert(/hasOtherExpenseData\s*:\s*boolean/.test(wsSrc), '(d2) PnlPayload có `hasOtherExpenseData: boolean`');

  // (d3-4) server (page.tsx) tính + gán 2 cờ
  assert(/pnlHasCommissionData\s*=\s*commissionsUnsoldCount\s*===\s*0/.test(pageSrc), '(d3) page.tsx tính pnlHasCommissionData = commissionsUnsoldCount === 0');
  assert(/pnlHasOtherExpenseData\s*=\s*expenseNonVndCount\s*===\s*0/.test(pageSrc), '(d4) page.tsx tính pnlHasOtherExpenseData = expenseNonVndCount === 0');
  assert(/hasCommissionData\s*:\s*pnlHasCommissionData/.test(pageSrc), '(d3b) page.tsx GẮN hasCommissionData vào pnl');
  assert(/hasOtherExpenseData\s*:\s*pnlHasOtherExpenseData/.test(pageSrc), '(d4b) page.tsx GẮN hasOtherExpenseData vào pnl');

  // (d5-7) render nêu TÊN 3 vế khi thiếu
  // §LABEL-REGISTRY (khối ④ · D272) — literal 'Ads Cost' dời vào bảng MONEY_LABELS.
  // FundWorkspace.tsx render qua missing.push(MONEY_LABELS.adsCost.label). Chấp
  // nhận cả literal (backwards) và reference (post-block-④).
  assert(
    /missing\.push\(['"]Ads Cost['"]\)/.test(wsSrc)
    || /missing\.push\(MONEY_LABELS\.adsCost\.label\)/.test(wsSrc),
    '(d5) render nêu `Ads Cost` khi thiếu (literal hoặc MONEY_LABELS.adsCost.label)'
  );
  assert(/missing\.push\(['"]Commission['"]\)/.test(wsSrc), '(d6) render nêu `Commission` khi thiếu');
  assert(/missing\.push\(['"]Chi phí khác['"]\)/.test(wsSrc), '(d7) render nêu `Chi phí khác` khi thiếu');

  // (d8) ÂM · KHÔNG còn dùng biểu thức `hoặc` 3 vế cũ
  const OLD_OR_RE = /pnl\.hasAdsData\s*\|\|\s*pnl\.commissionsVnd\s*!==\s*0/;
  assert(!OLD_OR_RE.test(wsSrc), '(d8) 0 chỗ dùng biểu thức `||` cũ (hasAdsData || commissionsVnd !== 0)');

  // ĐỘT BIẾN (d-mut · E13): tái tạo biểu thức cũ ⇒ regex ĐỎ
  const mutated = 'pnl.hasAdsData || pnl.commissionsVnd !== 0 || pnl.otherExpenseVnd !== 0';
  assert(OLD_OR_RE.test(mutated), '(d-mut) đột biến "hoặc" 3 vế cũ ⇒ ĐỎ');

  // (d9-10) MẶT DƯƠNG E17: render CÓ nhánh fmtVnd(netVnd) khi missing rỗng
  assert(/missing\.length\s*>\s*0/.test(wsSrc), '(d9) có điều kiện `missing.length > 0` (siết khi thiếu vế)');
  assert(/fmtVnd\(netVnd\)/.test(wsSrc), '(d10) mặt DƯƠNG E17: nhánh `fmtVnd(netVnd)` — đủ 3 vế ⇒ vẫn ra số');
}

// ═══ (e) 🟥 §0.1e · DI DỜI ĐƯỢC · T4 vị trí ══════════════════════════════════
{
  const wsSrcRaw = read(FUND_WORKSPACE);
  const wsSrc = stripComments(wsSrcRaw);

  // (e1) KPI_DEFS khai được — bảng KpiDef[]
  const defsBlockM = wsSrcRaw.match(/const\s+KPI_DEFS\s*:\s*KpiDef\[\]\s*=\s*\[([\s\S]*?)\n\];/);
  assert(defsBlockM, '(e1) tồn tại `const KPI_DEFS: KpiDef[] = [...]` — KPI khai bằng dữ liệu');

  // (e2) render dùng KPI_DEFS.map (bảng khai điều khiển render)
  assert(/\{\s*KPI_DEFS\.map\s*\(/.test(wsSrc), '(e2) render `{KPI_DEFS.map(` — không hardcode ô');

  // (e3) T4 · thứ tự KPI đo BẰNG VỊ TRÍ (không "tìm chuỗi")
  if (defsBlockM) {
    const block = defsBlockM[1];
    const idRe = /id:\s*['"]([\w-]+)['"]/g;
    const ids = [];
    let m;
    while ((m = idRe.exec(block)) !== null) ids.push(m[1]);
    const expected = ['so-du-rong', 'da-gop', 'da-rut', 'con-giu-cua-toi', 'lai-lo-ky'];
    assert(ids.length === expected.length, `(e3) KPI_DEFS đúng ${expected.length} entries — đo: ${ids.length} (${ids.join(', ')})`);
    for (let i = 0; i < expected.length; i++) {
      assert(ids[i] === expected[i], `(e3.${i + 1}) KPI_DEFS[${i}].id === '${expected[i]}' (T4 · vị trí, không chuỗi)`);
    }
    // ĐỘT BIẾN (e-mut · E13): hoán vị 2 entry đầu ⇒ vị trí LỆCH
    const shuffled = [...ids];
    if (shuffled.length >= 2) [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    let shuffledOk = true;
    for (let i = 0; i < expected.length; i++) {
      if (shuffled[i] !== expected[i]) { shuffledOk = false; break; }
    }
    assert(!shuffledOk, '(e-mut) đột biến hoán vị 2 entry KPI_DEFS ⇒ T4 (vị trí) ĐỎ');
  }

  // (e4) 0 chuỗi `/slug` trong lib fund-kpi-vnd.mjs (lib KHÔNG biết slug UI)
  const kpiSrc = read(KPI_MJS);
  const slugRe = /['"`]\/(treasury|expenses|dashboard|accounts|analytics|admin|projects|affiliate-offers|revenue-expense|api\/treasury)[\/'"`]/g;
  const slugHits = kpiSrc.match(slugRe);
  assert(!slugHits, `(e4) fund-kpi-vnd.mjs 0 chuỗi \`/slug\` — đo: ${slugHits ? slugHits.join(', ') : 'sạch'}`);

  // (e5) 0 URL slug trong NHÃN của KPI_DEFS (label nói ngữ nghĩa · không gõ URL).
  // 🟥 KHÔNG bắt `Lãi/Lỗ` (dấu / tiếng Việt) — chỉ bắt URL-style `/segment` (dấu
  // `/` theo sau ASCII lowercase). Nhãn `Lãi/Lỗ kỳ` có `Lỗ` sau `/` (không phải
  // ASCII a-z) ⇒ regex an toàn.
  if (defsBlockM) {
    const block = defsBlockM[1];
    const labelHits = block.match(/label:\s*['"][^'"]*\/[a-z][a-z0-9\-/]*[^'"]*['"]/g);
    assert(!labelHits, `(e5) KPI_DEFS label 0 URL slug — đo: ${labelHits ? labelHits.join(', ') : 'sạch'}`);
  }

  // (e6) đếm ô render KHỚP số entry KPI_DEFS — 0 `<article` hardcode ngoài loop.
  // K-TREASURY-FUND-V2-α (D383): anchor MIGRATED `className="th-stat"` (div) →
  // `<article key={def.id}` (spec:141 main article ×5 — A07). Cùng ý nghĩa gốc:
  // source chỉ có ĐÚNG 1 dòng khai render site cho một KPI entry, nằm TRONG
  // KPI_DEFS.map callback, không hardcode rời. `key={def.id}` là anchor CHẶT hơn
  // bản cũ (buộc render site phải keyed đúng theo entry KPI_DEFS, không chỉ trùng
  // tên class) — feedback_source_truth_guard_regex_anchors.
  const rawStatCount = (wsSrc.match(/<article\s+key=\{def\.id\}/g) || []).length;
  assert(rawStatCount === 1, `(e6) chỉ 1 dòng \`<article key={def.id}\` — nằm trong KPI_DEFS.map, KHÔNG hardcode ngoài. Đo: ${rawStatCount}`);

  // (e6-mut · E13): giả lập ai đó hardcode thêm 1 ô ngoài loop
  const mutated = wsSrc + '\n<article key={def.id}>hardcoded</article>';
  const mutCount = (mutated.match(/<article\s+key=\{def\.id\}/g) || []).length;
  assert(mutCount === 2, '(e6-mut) đột biến "hardcode 1 ô ngoài loop" ⇒ count = 2 ⇒ ĐỎ');
}

// ═══ SUMMARY ═════════════════════════════════════════════════════════════════
console.log(`\n▶ ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
