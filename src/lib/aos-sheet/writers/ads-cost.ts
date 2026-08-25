// K7c-β · V4 · WRITER `Ads Cost` — CHI PHÍ ADS PER SETTLED PAYMENT DAY
//   (D132a · D134b/c · D137a · D139b · D140e · D141d · D143)
//   🟥 FIX-1-REV · MASTER RÚT yêu cầu bỏ Bonus (D143). Bonus ghi ĐƯỢC — ngày
//   Bonus = ngày CUỐI trong tx settled dùng cho Total Pay; hàng mang cả Pay
//   lẫn Bonus là ĐÚNG (không va chạm · nhận định cũ E21 đã rút).
//
// Ghi bản chuẩn `AffiliateOS.xlsx` sheet Ads Cost (12 cột A-L, HEADER R3,
// TỔNG R1 — 🟥 landmine bố cục ngược · §10.1):
//   A STT · B Ngày nhập · C Mã dự án · D Tên dự án · E Loại TK · F Pay ·
//   G Bonus | H..L CÔNG THỨC (Rate·Invoice · Rate·Ngưỡng · Total·I · Total·N ·
//                              Total) — CẤM ghi.
//
// KHOÁ upsert = `(Mã dự án × Ngày nhập × Loại TK)` — D137a. Cùng ngày khác Loại
// TK ⇒ HAI DÒNG (rate 2 loại khác nhau, gộp = bịa số).
//
// `Ngày nhập` = ngày sự kiện settled payment (LPP gửi về). CẤM ngày sync.
//
// CID → Mã dự án: qua `GoogleAdsAccount.affiliateOfferId` (FK denormalized · INV-1
// · D139b). 🟥 CẤM parse `?via=` lần thứ hai · INV-1 CẤM pro-rata (CID có >1
// refCode ⇒ bỏ qua + báo cáo).
//
// 🟥 PAY = GROSS − HOÀN (D143c · MỘT NGUỒN):
//   UI LKCRM: `Total Pay = gross − hoàn`. Writer dùng `payAmountOf(tx)` per
//   settled tx (đã trừ refundedAmount set bởi LPP parser v0.9.0 refund
//   matching). CẤM Σ|amount| (đó là paymentsGross, không phải Total Pay).
//
// 🟥 BONUS (D143c · MỘT NGUỒN cho vế trừ):
//   `Bonus = Total Ads − Total Pay`, với Total Pay là CHÍNH con số ở cột F —
//   dùng `sumSettledPaymentsNet(settled)` (Σ payAmountOf), CẤM `p.paymentsGross`
//   (DB field · không trừ refund · trừ nhầm số).
//   Ngày Bonus = **ngày CUỐI** trong tập settled đã dùng cho Total Pay (D143a).
//   Bonus rơi vào ĐÚNG hàng của lần trả cuối cùng — một hàng có cả Pay lẫn
//   Bonus, đó là **kết quả đúng** (D143b · MASTER rút nhận định E21).
//   Kỳ không có giao dịch settled ⇒ không có ngày ⇒ KHÔNG ghi Bonus + đếm
//   `noSettledTx` (đã tách nhãn).
//   Bonus CHỈ ghi cho `Loại TK = Ngưỡng` (D140e). Loại khác ⇒ để TRỐNG
//   (cấm 0 giả). Bonus dương ở CID không phải Ngưỡng ⇒ đếm
//   `adsCostBonusPositiveAtNonNguong.<type>` (signal gán sai loại).
//
// BA CỔNG DỮ LIỆU — CID rơi ra phải ĐẾM + BÁO (RULE-3 tách nhãn):
//   `adsCostSkippedByGate.noAccountType`       — chưa gán Loại TK · WARNING
//   `adsCostSkippedByGate.noAffiliateOffer`    — chưa có FK offer · WARNING
//   `adsCostSkippedByGate.noSettledTx`         — không có giao dịch settled kỳ ·
//                                                INFO (bình thường, không phải cảnh báo)
//   `adsCostBonusPositiveAtNonNguong.<type>`   — bonus > 0 ở CID không Ngưỡng ·
//                                                signal gán sai loại (D140e)

import type { sheets_v4 } from 'googleapis';
import { prisma } from '@/lib/db';
import type { WriteContext } from '../writer';
import {
  checkSheetHeader,
  measureSheetThresholds,
  expandTotalRanges,
  SHEET_CONTRACTS,
  ADS_COST_HEADER,
} from '../preflight';
import {
  filterSettledPayments,
  payAmountOf,
  sumSettledPaymentsNet,
} from '../settled-payments.mjs';
// §HF-2 · V6 · RULE-3 · MỘT nguồn Σ 4 vế netCost (chép ở computeUsdFrozen từ trước).
import { computeNetCostNative } from '@/lib/billing-snapshot/dedupe.mjs';

const ADS_COST_CONTRACT = SHEET_CONTRACTS.AdsCost;
const DATA_START_ROW = ADS_COST_CONTRACT.dataStartRow;

const IDX = {
  STT: 0,
  NGAY_NHAP: 1,
  MA_DU_AN: 2,
  TEN_DU_AN: 3,
  LOAI_TK: 4,
  PAY: 5,
  BONUS: 6,
  // H..L: 7..11 CẤM ghi (công thức)
} as const;

type RowKey = string;   // `${offerCode}||${dateStr}||${loaiTk}`

type DayGroup = {
  key: RowKey;
  offerCode: string;
  offerName: string;
  dateStr: string;      // YYYY-MM-DD
  loaiTk: string;
  pay: number;          // Σ payAmountOf(tx) per day = gross − hoàn (D143c)
  bonus: number;        // 0 mặc định · +bonusKy nếu là ngày CUỐI của kỳ Ngưỡng
};

function makeKey(offerCode: string, dateStr: string, loaiTk: string): RowKey {
  return `${offerCode}||${dateStr}||${loaiTk}`;
}

async function getAdsCostGid(sheets: sheets_v4.Sheets, spreadsheetId: string): Promise<number> {
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const s = (res.data.sheets ?? []).find((x) => x.properties?.title === ADS_COST_CONTRACT.sheet);
  const gid = s?.properties?.sheetId;
  if (gid == null) throw new Error('ads-cost-writer: sheet "Ads Cost" không tồn tại');
  return gid;
}

/** Đọc dòng hiện có (A,B,C,E) trong sheet để build map key → rowNumber. */
async function readExistingKeys(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  dataLastRow: number,
): Promise<Map<RowKey, number>> {
  const map = new Map<RowKey, number>();
  if (dataLastRow < DATA_START_ROW) return map;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Ads Cost!B${DATA_START_ROW}:E${dataLastRow}`,
    valueRenderOption: 'FORMATTED_VALUE',
  });
  const rows = (res.data.values ?? []) as string[][];
  for (const [i, r] of rows.entries()) {
    const rowNumber = DATA_START_ROW + i;
    const dateStr = String(r[0] ?? '').trim();
    const offerCode = String(r[1] ?? '').trim();
    // r[2] = D Tên dự án (skip)
    const loaiTk = String(r[3] ?? '').trim();
    if (dateStr && offerCode && loaiTk) {
      map.set(makeKey(offerCode, dateStr, loaiTk), rowNumber);
    }
  }
  return map;
}

export function adsCostHandler() {
  return async (ctx: WriteContext) => {
    const { sheets, spreadsheetId, workspaceId, report } = ctx;

    // ── (1) Kiểm header + đo ngưỡng ──
    const header = await checkSheetHeader(sheets, spreadsheetId, ADS_COST_CONTRACT);
    if (!header.ok) {
      report.warnings.push(header.error);
      throw new Error(header.error);
    }
    const th = await measureSheetThresholds(sheets, spreadsheetId, ADS_COST_CONTRACT);
    report.notes.push(
      `AdsCost preflight: dataLastRow=${th.dataLastRow} · formulaLastRow=${th.formulaLastRow} · totalRangeLastRow=${th.totalRangeLastRow}`,
    );

    // ── (2) Fetch periods + accounts ──
    // Load ALL AccountStatementPeriod của workspace, include GoogleAdsAccount
    // (accountType + affiliateOffer.projectCode + offerName).
    const periods = await prisma.accountStatementPeriod.findMany({
      where: { workspaceId },
      include: {
        account: {
          select: {
            id: true,
            cid: true,
            accountType: true,
            // §ACCTYPE-2AXIS (D260) · trục Trách nhiệm thanh toán sống ở CỘT
            // TÀI KHOẢN, không ở Taxonomy. Nhánh Bonus dưới đọc THẲNG cột này,
            // KHÔNG tra danh mục (D260 GUARD).
            payResponsibility: true,
            currency: true,
            affiliateOfferId: true,
            affiliateOffer: { select: { projectCode: true, offerName: true } },
          },
        },
      },
    });

    if (periods.length === 0) {
      report.notes.push('AdsCost: 0 AccountStatementPeriod trong workspace — không có gì để ghi');
      return;
    }

    // ── (3) Cổng dữ liệu — TÁCH NHÃN (MASTER đính chính) ──
    // "noSettledTx" là bình thường (không phải cảnh báo). "noAccountType" và
    // "noAffiliateOffer" là bất thường (cần Jason gán) — vào warnings.
    const groupMap = new Map<RowKey, DayGroup>();

    // D143c · Chuẩn bị per-period bonus records để gán vào ngày CUỐI.
    // MỘT NGUỒN: totalPayInPeriod = Σ payAmountOf(settled) — cùng con số ghi
    // vào cột F. CẤM p.paymentsGross (không trừ refund · trừ nhầm số).
    type PerPeriodBonus = {
      offerCode: string;
      loaiTk: string;
      bonusKy: number;      // netCost − totalPayInPeriod
      maxSettledDate: string;
    };
    const perPeriodBonus: PerPeriodBonus[] = [];

    for (const p of periods) {
      const acc = p.account;
      if (!acc) continue;
      const cid = acc.cid;

      // §ACCTYPE-2AXIS (D260 · V4) · Cổng ① tách theo HAI TRỤC (D219):
      //   accountType (Loại TK: TKCN·MCC·Invoice · D257) — dùng làm cột E Sheet.
      //   payResponsibility ('Ngưỡng'|'Thanh Toán Đầy Đủ' · D260) — quyết Bonus.
      // Hai trục độc lập ⇒ hai cổng khác. Cả hai NULL sau backfill V1 là BẤT
      // THƯỜNG (đếm + WARNING). Chỉ payResponsibility NULL ⇒ counter riêng,
      // SKIP (không đoán · SP-2 V4). Chỉ accountType NULL nhưng có
      // payResponsibility='Ngưỡng' ⇒ default loaiTk='TKCN' (D223 tinh thần: NULL
      // = Ngưỡng, và Ngưỡng sau V2 gộp = TKCN). Đây MỞ KHOÁ D223 vế 2 · SP-2
      // V4 · DoD 19 — CẤM để Bonus trống SOLELY vì accountType NULL (D223 GUARD).
      if (!acc.payResponsibility) {
        const k = 'adsCostSkippedByGate.noPayResponsibility';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        console.warn(
          `AdsCost: CID ${cid} thiếu payResponsibility — SKIP (Jason gán ở /accounts · D260)`,
        );
        continue;
      }
      let loaiTk: string;
      if (acc.accountType) {
        loaiTk = acc.accountType;
      } else if (acc.payResponsibility === 'Ngưỡng') {
        // D223 · accountType NULL + trục 'Ngưỡng' ⇒ default 'TKCN' post-V2 gộp.
        loaiTk = 'TKCN';
        const k = 'adsCostAccountTypeDefaultedByD223';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
      } else {
        // Trục 'Thanh Toán Đầy Đủ' không có default hợp lý (TKCN|MCC|Invoice) —
        // SKIP với WARNING để Jason bulk-assign qua /accounts.
        const k = 'adsCostSkippedByGate.noAccountTypeForFullPay';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        report.warnings.push(
          `AdsCost: CID ${cid} có payResponsibility='Thanh Toán Đầy Đủ' nhưng thiếu accountType — SKIP (Jason gán TKCN|MCC|Invoice ở /accounts)`,
        );
        continue;
      }
      // Cổng ② · affiliateOfferId (WARNING)
      if (acc.affiliateOfferId == null || !acc.affiliateOffer?.projectCode) {
        const k = 'adsCostSkippedByGate.noAffiliateOffer';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        report.warnings.push(
          `AdsCost: CID ${cid} chưa có affiliateOfferId hoặc offer thiếu projectCode — SKIP (INV-1 · cấm pro-rata)`,
        );
        continue;
      }
      const offerCode = acc.affiliateOffer.projectCode;
      const offerName = acc.affiliateOffer.offerName ?? '';

      // Cổng ③ · settled tx (INFO — bình thường)
      const settled = filterSettledPayments(p.transactions);
      if (settled.length === 0) {
        const k = 'adsCostSkippedByGate.noSettledTx';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        continue;
      }

      // D143c · Nhóm settled payments theo ngày · Pay = payAmountOf (gross − hoàn)
      // 🟥 MỘT NGUỒN: cả Pay col F lẫn vế trừ của Bonus dùng CÙNG payAmountOf.
      const perDayPay = new Map<string, number>();
      for (const tx of settled) {
        const d = String(tx.date ?? '').trim().slice(0, 10);
        if (!d) continue;
        const net = payAmountOf(tx);
        if (net <= 0) continue;   // full refund hoặc invalid ⇒ 0 · skip
        perDayPay.set(d, (perDayPay.get(d) ?? 0) + net);
      }
      if (perDayPay.size === 0) {
        // Đã filter settled ra != 0 nhưng sau payAmountOf toàn 0 (mọi tx full-refunded)
        // ⇒ coi như noSettledTx (INFO · bình thường)
        const k = 'adsCostSkippedByGate.noSettledTx';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        continue;
      }

      // D143c · Bonus = Total Ads − Total Pay
      // Total Ads = netCost (spendTotal + otherCost + adjustmentTotal + feesTotal)
      // Total Pay = Σ perDayPay = sumSettledPaymentsNet(settled) — MỘT NGUỒN
      // §HF-2 · V6 · gọi helper `computeNetCostNative` (RULE-3 · một chỗ, không chép).
      // 🟥 `?? 0` GIỮ hành vi cũ của writer (thiếu 4 vế ⇒ coi netCost = 0). D142
      // cấm `?? 0` cho tiền ở đường mới — ngoại lệ ở đây LÀ ĐỂ 0 delta hành vi
      // ghi ra Sheet, KHÔNG phải khuôn mẫu để chép. Đổi nghĩa null tại đây là
      // đổi số writer ghi ⇒ khối riêng, không phải V6.
      const netCost = computeNetCostNative({
        spendTotal:      p.spendTotal      != null ? Number(p.spendTotal)      : null,
        otherCost:       p.otherCost       != null ? Number(p.otherCost)       : null,
        adjustmentTotal: p.adjustmentTotal != null ? Number(p.adjustmentTotal) : null,
        feesTotal:       p.feesTotal       != null ? Number(p.feesTotal)       : null,
      }) ?? 0;
      const totalPayInPeriod = sumSettledPaymentsNet(settled);
      const bonusKy = netCost - totalPayInPeriod;

      // §ACCTYPE-2AXIS (D260 · V4) · Bonus quyết bởi TRỤC TRÁCH NHIỆM (payResponsibility),
      // KHÔNG bởi tên Loại TK. Khoá đếm giữ nguyên tên LOẠI TK (loaiTk) — SP-2 V4:
      // "người đọc report cần biết loại nào, không phải trục nào".
      // Detection: bonus > 0 ở CID có trách nhiệm KHÁC 'Ngưỡng' ⇒ ĐẾM (D140e ·
      // signal gán sai trục · sau V1 backfill lẽ ra không còn ca này).
      if (bonusKy > 0 && acc.payResponsibility !== 'Ngưỡng') {
        const k = `adsCostBonusPositiveAtNonNguong.${loaiTk}`;
        report.counters[k] = (report.counters[k] ?? 0) + 1;
      }

      // D143a · Ngày Bonus = ngày CUỐI trong tập settled đã dùng cho Pay
      const sortedDates = Array.from(perDayPay.keys()).sort();
      const maxSettledDate = sortedDates[sortedDates.length - 1];
      if (acc.payResponsibility === 'Ngưỡng' && bonusKy > 0) {
        perPeriodBonus.push({ offerCode, loaiTk, bonusKy, maxSettledDate });
      }

      // Tạo/gộp DayGroup — cùng (offerCode × ngày × loaiTk) từ nhiều CID ⇒ Σ Pay
      for (const [dateStr, pay] of perDayPay.entries()) {
        const key = makeKey(offerCode, dateStr, loaiTk);
        let g = groupMap.get(key);
        if (!g) {
          g = {
            key,
            offerCode,
            offerName,
            dateStr,
            loaiTk,
            pay: 0,
            bonus: 0,
          };
          groupMap.set(key, g);
        }
        g.pay += pay;
      }
    }

    // ── (3b) D143a · Gán Bonus vào ĐÚNG hàng của lần trả cuối cùng ──
    // Nhiều CID cùng offer/loại/ngày ⇒ Σ bonus. Kỳ không settled ⇒ đã continue
    // ở trên ⇒ không có bonus rơi vào (không tự tạo ngày bịa).
    for (const pb of perPeriodBonus) {
      const key = makeKey(pb.offerCode, pb.maxSettledDate, pb.loaiTk);
      const g = groupMap.get(key);
      if (!g) continue;   // Không có row (paranoia) — không tự tạo
      g.bonus += pb.bonusKy;
    }

    if (groupMap.size === 0) {
      report.notes.push(
        `AdsCost: 0 nhóm (Mã × Ngày × Loại TK) để ghi (${Object.keys(report.counters).length} counter tách nhãn)`,
      );
      return;
    }

    // ── (5) Phân loại UPSERT vs INSERT ──
    const existingMap = await readExistingKeys(sheets, spreadsheetId, th.dataLastRow);
    const initialDataLast = th.dataLastRow < DATA_START_ROW ? DATA_START_ROW - 1 : th.dataLastRow;
    const upserts: { group: DayGroup; rowNumber: number }[] = [];
    const inserts: DayGroup[] = [];
    for (const g of groupMap.values()) {
      const existing = existingMap.get(g.key);
      if (existing != null) upserts.push({ group: g, rowNumber: existing });
      else inserts.push(g);
    }

    // ── (6) Nới ngưỡng nếu cần ──
    const targetLastRow = initialDataLast + inserts.length;
    const needTotalRows = Math.max(0, targetLastRow - th.totalRangeLastRow);
    if (needTotalRows > 0) {
      const { updates, warnings } = await expandTotalRanges(
        sheets, spreadsheetId, ADS_COST_CONTRACT, targetLastRow,
      );
      for (const w of warnings) report.warnings.push(w);
      if (updates.length > 0) {
        await sheets.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: { valueInputOption: 'USER_ENTERED', data: updates },
        });
        report.notes.push(
          `AdsCost: nới phạm vi hàng tổng tới R${targetLastRow} (${updates.length}/${ADS_COST_CONTRACT.totalCells.length} cell)`,
        );
      }
    }

    // ── (7) Get STT max cho INSERT ──
    let maxStt = 0;
    if (th.dataLastRow >= DATA_START_ROW) {
      const sttRes = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `Ads Cost!A${DATA_START_ROW}:A${th.dataLastRow}`,
        valueRenderOption: 'UNFORMATTED_VALUE',
      });
      const rows = (sttRes.data.values ?? []) as unknown[][];
      for (const r of rows) {
        const v = r[0];
        if (typeof v === 'number' && v > maxStt) maxStt = v;
      }
    }

    // ── (8) Apply UPSERTs — B..G (bỏ A STT + H-L công thức) ──
    if (upserts.length > 0) {
      const upsertData: sheets_v4.Schema$ValueRange[] = [];
      for (const { group, rowNumber } of upserts) {
        upsertData.push({
          range: `Ads Cost!B${rowNumber}:G${rowNumber}`,
          values: [[
            group.dateStr,
            group.offerCode,
            group.offerName,
            group.loaiTk,
            group.pay,
            group.bonus > 0 ? group.bonus : '', // D143a · Bonus rơi vào ngày cuối kỳ Ngưỡng; loại khác/mid-day = ''
          ]],
        });
        report.rowsUpdated += 1;
        report.cellsWritten += 6;
      }
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: { valueInputOption: 'USER_ENTERED', data: upsertData },
      });
    }

    // ── (9) Apply INSERTs · sắp theo (dateStr, offerCode, loaiTk) ổn định ──
    inserts.sort((a, b) => {
      if (a.dateStr !== b.dateStr) return a.dateStr.localeCompare(b.dateStr);
      if (a.offerCode !== b.offerCode) return a.offerCode.localeCompare(b.offerCode);
      return a.loaiTk.localeCompare(b.loaiTk);
    });
    if (inserts.length > 0) {
      const insertData: sheets_v4.Schema$ValueRange[] = [];
      let nextRow = initialDataLast + 1;
      for (const g of inserts) {
        maxStt += 1;
        const rowNumber = nextRow++;
        insertData.push(
          { range: `Ads Cost!A${rowNumber}`, values: [[maxStt]] },
          {
            range: `Ads Cost!B${rowNumber}:G${rowNumber}`,
            values: [[
              g.dateStr,
              g.offerCode,
              g.offerName,
              g.loaiTk,
              g.pay,
              g.bonus > 0 ? g.bonus : '', // D143a · Bonus rơi vào ngày cuối kỳ Ngưỡng; loại khác/mid-day = ''
            ]],
          },
        );
        report.rowsInserted += 1;
        report.cellsWritten += 7; // A + B-G
      }
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: { valueInputOption: 'USER_ENTERED', data: insertData },
      });
    }

    report.notes.push(
      `AdsCost: ${report.rowsInserted} dòng chèn · ${report.rowsUpdated} dòng cập nhật · ${report.cellsWritten} cell ghi (${Object.keys(report.counters).length} counter tách nhãn)`,
    );

    // Chống cảnh báo TS · guard V5 (v) assert import + tham chiếu THẬT (E20)
    void ADS_COST_HEADER;
    void payAmountOf;
    void getAdsCostGid;
  };
}
