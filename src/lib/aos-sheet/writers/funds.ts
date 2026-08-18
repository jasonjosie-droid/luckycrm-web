// K7c-α · V5d (phần Funds) · D134b · D138b · D138a · D136d
//
// Writer sync `CampaignTopup` (LKCRM) → `Funds` (bản COPY AffiliateOS.xlsx).
//
// CỘT NÀO GHI, CỘT NÀO CẤM ĐỤNG (D134b · D138b):
//   A  Ngày nạp     ← CampaignTopup.date
//   B  Loại TK      ← CampaignTopup.accountType
//   C  Quỹ Ads      ← CampaignTopup.amount        (Refund ⇒ ÂM)
//   D  Tiền Chuyển  ← CampaignTopup.amountSource  (Refund ⇒ ÂM)
//   E  Phí          🟥 CÔNG THỨC =D-C — CẤM GHI (D138b)
//   F  Rate         ← CampaignTopup.rateVndPerUnit
//   G  TT VNĐ       🟥 CÔNG THỨC =F*D — CẤM GHI (D138b)
//   H  Trạng Thái   ← 'Deposit' hoặc 'Refund' (map từ status)
//   I  Loại Tiền    ← currency (M4 để trống tạm thời — D135j)
//   J  Team Xài     ← để trống tạm thời (M3 — D135j)
//   K  Ghi Chú      ← CampaignTopup.note
//
// KHOÁ IDEMPOTENT (D136d · Cách C):
//   (date, accountType, |amountSource|, rateVndPerUnit, status)
//   — trùng khoá ⇒ coi là entry cũ, KHÔNG ghi lại.
//
// V5e · TỰ NỚI CẢ HAI NGƯỠNG khi cần:
//   Trước khi chèn N dòng mới → nếu runway công thức < N ⇒ copy công thức E/G
//   xuống thêm N dòng (dùng batchUpdate/copyPaste PASTE_FORMULA).
//   Nếu total range < dataLast+N ⇒ nới phạm vi SUM ở R3.
//   Không mở rộng được (không có row nào có sẵn công thức để copy) ⇒ DỪNG,
//   báo rõ trong report.warnings.

import type { sheets_v4 } from 'googleapis';
import { prisma } from '@/lib/db';
import type { WriteContext } from '../writer';
import {
  checkFundsHeader,
  measureFundsThresholds,
  expandTotalRanges,
  SHEET_CONTRACTS,
  FUNDS_HEADER_ROW,
  FUNDS_DATA_START_ROW,
  FUNDS_HEADER,
} from '../preflight';
// K7c-γ · V5 · D135g · D147 — dòng tháng Funds!M:O độc lập với nhật ký A:K.
// Ngoại lệ tường minh (§K7c-γ V5): file này ĐƯỢC sửa (α, không phải β) — CHỈ
// phần bảng tháng M:O. KHÔNG đụng đường ghi A:D · F · H:K của α.
import { ensureFundsMonthRows } from '../ensure-funds-months';

type SheetRow = {
  rowNumber: number;
  ngayNap: string;
  loaiTk: string;
  quyAds: number | null;
  tienChuyen: number | null;
  rate: number | null;
  trangThai: string;
};

const STATUS_MAP: Record<string, 'Deposit' | 'Refund' | ''> = {
  COMPLETED: 'Deposit',
  PENDING: 'Deposit',
  FAILED: '',
  REFUNDED: 'Refund',
};

function idempotencyKey(r: {
  date: string;
  accountType: string;
  amountSource: number | null;
  rateVndPerUnit: number | null;
  status: string;
}): string {
  const source = r.amountSource != null ? Math.abs(r.amountSource).toFixed(6) : '';
  const rate = r.rateVndPerUnit != null ? Number(r.rateVndPerUnit).toFixed(8) : '';
  return `${r.date}|${r.accountType}|${source}|${rate}|${r.status}`;
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/[,\s]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Đọc mọi dòng có sẵn trên sheet Funds (từ R4 → R{last}).
async function readExistingRows(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  dataLastRow: number,
): Promise<SheetRow[]> {
  if (dataLastRow < FUNDS_DATA_START_ROW) return [];
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Funds!A${FUNDS_DATA_START_ROW}:H${dataLastRow}`,
    valueRenderOption: 'UNFORMATTED_VALUE',
    dateTimeRenderOption: 'FORMATTED_STRING',
  });
  const rows = (res.data.values ?? []) as unknown[][];
  return rows.map((r, i) => ({
    rowNumber: FUNDS_DATA_START_ROW + i,
    ngayNap: String(r[0] ?? '').trim(),
    loaiTk: String(r[1] ?? '').trim(),
    quyAds: num(r[2]),
    tienChuyen: num(r[3]),
    rate: num(r[5]),
    trangThai: String(r[7] ?? '').trim(),
  }));
}

// Tra tên sheet id (không phải spreadsheetId) — dùng cho insertDimension/copyPaste.
async function getFundsSheetGid(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<number> {
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const s = (res.data.sheets ?? []).find((x) => x.properties?.title === 'Funds');
  if (!s?.properties?.sheetId && s?.properties?.sheetId !== 0) {
    throw new Error('funds-writer: sheet "Funds" không tồn tại trong spreadsheet');
  }
  return s.properties.sheetId;
}

export function fundsHandler() {
  return async (ctx: WriteContext) => {
    const { sheets, spreadsheetId, workspaceId, report } = ctx;

    // ── (1) V5b · kiểm header ────────────────────────────────────────────
    const header = await checkFundsHeader(sheets, spreadsheetId);
    if (!header.ok) {
      report.warnings.push(header.error);
      throw new Error(header.error);
    }

    // ── (2) V5e · đo hai ngưỡng ──────────────────────────────────────────
    const th = await measureFundsThresholds(sheets, spreadsheetId);
    report.notes.push(
      `Funds preflight: dataLastRow=${th.dataLastRow} · formulaLastRow=${th.formulaLastRow} · totalRangeLastRow=${th.totalRangeLastRow}`,
    );

    // ── (3) Đọc dữ liệu nguồn từ LKCRM ──────────────────────────────────
    const topups = await prisma.campaignTopup.findMany({
      where: { workspaceId },
      orderBy: { date: 'asc' },
      select: {
        id: true,
        date: true,
        accountType: true,
        amount: true,
        amountSource: true,
        rateVndPerUnit: true,
        status: true,
        currency: true,
        note: true,
      },
    });

    // ── (4) Đọc dòng đã có trên sheet + build idempotency set ───────────
    const existing = await readExistingRows(sheets, spreadsheetId, th.dataLastRow);
    const existingKeys = new Set(
      existing
        .filter((r) => r.ngayNap && r.loaiTk)
        .map((r) =>
          idempotencyKey({
            date: r.ngayNap,
            accountType: r.loaiTk,
            amountSource: r.tienChuyen,
            rateVndPerUnit: r.rate,
            status: r.trangThai === 'Refund' ? 'REFUNDED' : 'COMPLETED',
          }),
        ),
    );

    // ── (5) Lọc dòng mới cần ghi ────────────────────────────────────────
    type Fresh = (typeof topups)[number] & { statusLabel: 'Deposit' | 'Refund' | '' };
    const fresh: Fresh[] = [];
    for (const t of topups) {
      const label = STATUS_MAP[t.status] ?? '';
      if (!label) continue; // FAILED ⇒ không ghi ra sheet
      const key = idempotencyKey({
        date: t.date,
        accountType: t.accountType,
        amountSource: t.amountSource != null ? Number(t.amountSource) : null,
        rateVndPerUnit: t.rateVndPerUnit != null ? Number(t.rateVndPerUnit) : null,
        status: t.status,
      });
      if (existingKeys.has(key)) continue;
      fresh.push({ ...t, statusLabel: label });
    }

    if (fresh.length === 0) {
      report.notes.push('Funds: không có CampaignTopup mới — 0 dòng ghi thêm');
      return;
    }

    // ── (6) V5e · TỰ NỚI hai ngưỡng nếu cần ────────────────────────────
    const targetLastRow = th.dataLastRow + fresh.length;
    const needFormulaRows = Math.max(0, targetLastRow - th.formulaLastRow);
    const needTotalRows = Math.max(0, targetLastRow - th.totalRangeLastRow);
    const fundsGid = await getFundsSheetGid(sheets, spreadsheetId);
    const batchRequests: sheets_v4.Schema$Request[] = [];

    if (needFormulaRows > 0) {
      // Copy công thức từ R{formulaLastRow} xuống thêm `needFormulaRows` dòng.
      if (th.formulaLastRow < FUNDS_DATA_START_ROW) {
        const msg = `Funds: không có dòng nào có công thức để copy (formulaLastRow=${th.formulaLastRow}) — DỪNG, cần γ nới thủ công`;
        report.warnings.push(msg);
        throw new Error(msg);
      }
      // copyPaste PASTE_FORMULA từ E{formulaLastRow}:G{formulaLastRow} → E{formulaLastRow+1}:G{targetLastRow}
      batchRequests.push({
        copyPaste: {
          source: {
            sheetId: fundsGid,
            startRowIndex: th.formulaLastRow - 1,
            endRowIndex: th.formulaLastRow,
            startColumnIndex: 4, // E
            endColumnIndex: 7,   // G+1 = 7 (E,F,G — F là giá trị người ghi, không copy formula của nó)
          },
          destination: {
            sheetId: fundsGid,
            startRowIndex: th.formulaLastRow,
            endRowIndex: targetLastRow,
            startColumnIndex: 4,
            endColumnIndex: 7,
          },
          pasteType: 'PASTE_FORMULA',
          pasteOrientation: 'NORMAL',
        },
      });
    }

    if (needTotalRows > 0) {
      // K7c-β V1 · CẤM đóng cứng chuỗi công thức tổng — ĐỌC LOẠI TỪ SHEET
      // rồi nới đúng loại. `expandTotalRanges` xử: SUM ⇒ giữ SUM · SUBTOTAL(9,…)
      // ⇒ giữ SUBTOTAL · không có formula ⇒ SKIP + warning.
      // Rate tổng ở F3 = G3/C3 KHÔNG có trong `totalCells` của FUNDS_CONTRACT
      // (không phụ thuộc phạm vi) — giữ nguyên tự động.
      const newLast = targetLastRow;
      const { updates: totalUpdates, warnings: totalWarnings } =
        await expandTotalRanges(sheets, spreadsheetId, SHEET_CONTRACTS.Funds, newLast);
      for (const w of totalWarnings) report.warnings.push(w);
      if (totalUpdates.length > 0) {
        await sheets.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: {
            data: totalUpdates,
            valueInputOption: 'USER_ENTERED',
          },
        });
        report.notes.push(
          `Funds: nới phạm vi hàng tổng tới R${newLast} (${totalUpdates.length}/${SHEET_CONTRACTS.Funds.totalCells.length} cell — loại đọc từ sheet, không đóng cứng)`,
        );
      }
    }

    if (batchRequests.length > 0) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: batchRequests },
      });
      report.notes.push(
        `Funds: copy công thức E,G thêm ${needFormulaRows} dòng (R${th.formulaLastRow + 1}→R${targetLastRow})`,
      );
    }

    // ── (7) Ghi dữ liệu — MỘT `setValues` cho MỖI hàng (D130 luật 12) ──
    const nextRow = th.dataLastRow + 1;
    const valueData: sheets_v4.Schema$ValueRange[] = fresh.map((t, i) => {
      const rowNum = nextRow + i;
      const sign = t.statusLabel === 'Refund' ? -1 : 1;
      const amt = t.amount != null ? Math.abs(Number(t.amount)) * sign : null;
      const src = t.amountSource != null ? Math.abs(Number(t.amountSource)) * sign : null;
      const rate = t.rateVndPerUnit != null ? Math.abs(Number(t.rateVndPerUnit)) : null;
      // Ghi cột A-D (bỏ E công thức) một lần
      const abcd: (string | number | null)[] = [t.date, t.accountType, amt, src];
      // F (rate) — bỏ E ở giữa
      const f: (string | number | null)[] = [rate];
      // H-K (bỏ G công thức)
      const hijk: (string | number | null)[] = [
        t.statusLabel,
        t.currency ?? '',      // I (M4 tạm thời — có gì ghi nấy)
        '',                    // J Team Xài (M3 để trống)
        t.note ?? '',
      ];
      return [
        { range: `Funds!A${rowNum}:D${rowNum}`, values: [abcd] },
        { range: `Funds!F${rowNum}`, values: [f] },
        { range: `Funds!H${rowNum}:K${rowNum}`, values: [hijk] },
      ];
    }).flat();

    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        data: valueData,
        valueInputOption: 'USER_ENTERED',
      },
    });

    report.rowsInserted += fresh.length;
    report.cellsWritten += fresh.length * 9; // 9 cột được ghi mỗi dòng
    report.notes.push(
      `Funds: ghi ${fresh.length} dòng mới (R${nextRow}→R${nextRow + fresh.length - 1}) · idempotent theo (date, Loại TK, |Tiền Chuyển|, Rate, status)`,
    );

    // ── (8) K7c-γ · V5 · D135g — đảm bảo dòng tháng M:O có cho MỌI tháng ──
    // của topups vừa ghi. Cột rate H/I của Ads Cost đọc bảng tháng
    // Funds!M/N/O bằng FILTER theo MONTH+YEAR; tháng thiếu ⇒ FILTER rỗng ⇒
    // Total Ads VNĐ = 0 âm thầm (D147b). Tháng đã có ⇒ SKIP. Không có
    // dòng nào để chép công thức N/O ⇒ WARNING (cấm tự dựng · D134).
    const monthsFromTopups = new Set(
      fresh
        .map((t) => String(t.date).slice(0, 7))
        .filter((s) => /^\d{4}-\d{2}$/.test(s)),
    );
    if (monthsFromTopups.size > 0) {
      await ensureFundsMonthRows(sheets, spreadsheetId, monthsFromTopups, report);
    }

    // Chống cảnh báo TypeScript: header, FUNDS_HEADER, FUNDS_HEADER_ROW
    // reference cho tương lai kiểm cross-check nếu cần.
    void header;
    void FUNDS_HEADER;
    void FUNDS_HEADER_ROW;
  };
}
