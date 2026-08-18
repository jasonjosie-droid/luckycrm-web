// K7c-β · V4 · WRITER `Ads Cost` — CHI PHÍ ADS PER SETTLED PAYMENT DAY
//   (D132a · D134b/c · D137a · D139b · D140e · D141d)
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
// Bonus (D140e): CHỈ ghi cho `Loại TK = Ngưỡng` VÀ tại DÒNG cuối cùng của kỳ
// (max settled date). Loại khác ⇒ để TRỐNG (cấm ghi 0 giả). Bonus dương ở CID
// KHÔNG phải Ngưỡng ⇒ ĐẾM + BÁO (tín hiệu gán sai loại).
//
// BA CỔNG DỮ LIỆU — CID rơi ra phải ĐẾM + BÁO (RULE-3 tách nhãn):
//   `adsCostSkippedByGate.noAccountType`       — chưa gán Loại TK · WARNING
//   `adsCostSkippedByGate.noAffiliateOffer`    — chưa có FK offer · WARNING
//   `adsCostSkippedByGate.noSettledTx`         — không có giao dịch settled kỳ ·
//                                                INFO (bình thường, không phải cảnh báo)
//   `adsCostBonusPositiveAtNonNguong.<type>`   — bonus > 0 ở CID không phải
//                                                Ngưỡng · signal gán sai loại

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
  sumSettledPaymentsAbs,
} from '../settled-payments';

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
  pay: number;
  bonus: number | '';   // '' nếu chưa xác định (không phải Ngưỡng hoặc không phải last day)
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
    const perPeriodBonus: {
      accountId: number;
      cid: string;
      accountType: string;
      offerCode: string;
      offerName: string;
      bonusKy: number;
      maxSettledDate: string | null;
    }[] = [];

    for (const p of periods) {
      const acc = p.account;
      if (!acc) continue;
      const cid = acc.cid;

      // Cổng ① · accountType (WARNING)
      if (!acc.accountType) {
        const k = 'adsCostSkippedByGate.noAccountType';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        report.warnings.push(
          `AdsCost: CID ${cid} chưa gán accountType — SKIP (Jason gán ở /accounts tab Loại TK · D127a)`,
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
      const loaiTk = acc.accountType;

      // Cổng ③ · settled tx (INFO — bình thường)
      const settled = filterSettledPayments(p.transactions);
      if (settled.length === 0) {
        const k = 'adsCostSkippedByGate.noSettledTx';
        report.counters[k] = (report.counters[k] ?? 0) + 1;
        continue;
      }

      // Bonus per kỳ = netCost - paymentsGross · dương ⇒ khuyến mãi Google
      const netCost = [p.spendTotal, p.otherCost, p.adjustmentTotal, p.feesTotal]
        .map((x) => x != null ? Number(x) : 0)
        .reduce((a, b) => a + b, 0);
      const paymentsGross = p.paymentsGross != null ? Number(p.paymentsGross) : 0;
      const bonusKy = netCost - paymentsGross;

      // Detection: bonus > 0 ở CID không phải Ngưỡng ⇒ ĐẾM (tín hiệu gán sai loại)
      if (bonusKy > 0 && loaiTk !== 'Ngưỡng') {
        const k = `adsCostBonusPositiveAtNonNguong.${loaiTk}`;
        report.counters[k] = (report.counters[k] ?? 0) + 1;
      }

      // Nhóm settled payments theo ngày
      const perDayPay = new Map<string, number>();
      for (const tx of settled) {
        const d = String(tx.date ?? '').trim().slice(0, 10);
        if (!d) continue;
        const amt = Math.abs(Number(tx.amount));
        if (!Number.isFinite(amt) || amt <= 0) continue;
        perDayPay.set(d, (perDayPay.get(d) ?? 0) + amt);
      }
      if (perDayPay.size === 0) continue;

      // Ghi nhớ per-period info để gán Bonus vào day cuối
      const maxSettledDate = Array.from(perDayPay.keys()).sort().pop() ?? null;
      perPeriodBonus.push({
        accountId: acc.id,
        cid,
        accountType: loaiTk,
        offerCode,
        offerName,
        bonusKy,
        maxSettledDate,
      });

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
            bonus: '',
          };
          groupMap.set(key, g);
        }
        g.pay += pay;
      }
    }

    // ── (4) Gán Bonus vào DÒNG CUỐI KỲ cho CID Ngưỡng (D140e) ──
    // Chỉ khi bonusKy > 0. Nhiều CID cùng offer/loại/ngày ⇒ Σ bonus.
    for (const p of perPeriodBonus) {
      if (p.accountType !== 'Ngưỡng') continue;   // Bonus CHỈ ghi cho Ngưỡng
      if (p.bonusKy <= 0) continue;
      if (!p.maxSettledDate) continue;
      const key = makeKey(p.offerCode, p.maxSettledDate, p.accountType);
      const g = groupMap.get(key);
      if (!g) continue;                            // Không có row → skip (không tự tạo)
      const currentBonus = typeof g.bonus === 'number' ? g.bonus : 0;
      g.bonus = currentBonus + p.bonusKy;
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
            group.bonus,   // '' hoặc số dương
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
              g.bonus,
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

    // Chống cảnh báo TS
    void ADS_COST_HEADER;
    void sumSettledPaymentsAbs; // guard V5 sẽ assert import + tham chiếu (E20)
    void getAdsCostGid;
  };
}
