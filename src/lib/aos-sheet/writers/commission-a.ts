// K7c-β · V3 · WRITER `Commission` khối A — HOA HỒNG ĐÃ NHẬN (D136 · D137 · D138c)
//
// Ghi khối A (cột A-I) của sheet `Commission` — bản chuẩn AffiliateOS.xlsx.
// Cột: Stt · Ngày nhận · Mã dự án · Tên Dự Án · Comm ($) · Rate bán ·
//      Comm (vnđ) [CÔNG THỨC] · Ngày bán · Ghi Chú.
//
// Khoá gộp = `(offerCode × Tháng)` — D137b:
//   • CHỈ entry `status = RECEIVED`; PENDING/APPROVED/DECLINED KHÔNG lên sheet.
//   • Tháng suy từ `receivedAt` (ưu tiên) HOẶC `earnedMonth` (fallback).
//   • 🟥 `SCI` và `SCI_02` là HAI DÒNG RIÊNG — cấm gộp về `SCI` (khoá là
//     `offerCode`, KHÔNG `baseCode`).
//   • Ghi `Comm ($) = Σ USD` (chỉ entries currency='USD') · `Rate bán = Σ VND ÷
//     Σ USD` (chỉ entries đã bán, `saleRateVnd` non-null).
//   • 🟥 KHÔNG ghi `Comm (vnđ)` (G) — đó là CÔNG THỨC `=E×F` của sheet (D138c).
//
// Entry `currency ≠ USD`: bỏ qua + ĐẾM vào `commissionSkippedByCurrency.<code>`
//   (RULE-3 · cùng khuôn `topupsNonUsdByCurrency` của service.ts · CẤM `?? 0`,
//   CẤM quy đổi bừa — D137c · D138g · D142).
//
// Idempotent bằng NOTE JSON ở ô Stt của dòng (D136b):
//   NOTE = `{"lkcrm":true,"key":"<offerCode>_<YYYY-MM>"}`
//   🟥 Namespace `lkcrm` — CẤM `projectOS` (namespace bên kia, tranh chấp khi
//   Jason mở cổng sheet thật · D136b).

import type { sheets_v4 } from 'googleapis';
import { prisma } from '@/lib/db';
import type { WriteContext } from '../writer';
import {
  checkSheetHeader,
  measureSheetThresholds,
  expandTotalRanges,
  SHEET_CONTRACTS,
  COMMISSION_A_HEADER,
} from '../preflight';

const COMMISSION_CONTRACT = SHEET_CONTRACTS.CommissionA;
const DATA_START_ROW = COMMISSION_CONTRACT.dataStartRow;
const NOTE_NAMESPACE = 'lkcrm';

// Khoá 0-based theo COMMISSION_A_HEADER
const IDX = {
  STT: 0,
  NGAY_NHAN: 1,
  MA_DU_AN: 2,
  TEN_DU_AN: 3,
  COMM_USD: 4,
  RATE_BAN: 5,
  COMM_VND: 6,        // CẤM ghi (D138c)
  NGAY_BAN: 7,
  GHI_CHU: 8,
} as const;

type EntryMinimal = {
  id: number;
  offerId: number;
  offerCode: string;
  offerName: string;
  grossAmount: number;
  currency: string;
  saleRateVnd: number | null;
  soldAt: Date | null;
  receivedAt: Date | null;
  earnedMonth: string | null;
  entryDate: string;
};

type Group = {
  key: string;              // `${offerCode}_${YYYY-MM}`
  offerCode: string;
  offerName: string;
  monthYm: string;          // YYYY-MM
  ngayNhan: Date | null;    // latest receivedAt
  ngayBan: Date | null;     // latest soldAt
  sumUsd: number;
  sumVnd: number;           // Σ (gross × saleRateVnd) only for sold entries with USD
  entriesCount: number;
};

function monthYmOfEntry(e: {
  receivedAt: Date | null;
  earnedMonth: string | null;
  entryDate: string;
}): string {
  if (e.receivedAt) {
    const d = e.receivedAt;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  if (e.earnedMonth && /^\d{4}-\d{2}$/.test(e.earnedMonth)) return e.earnedMonth;
  // Fallback: entryDate is 'YYYY-MM-DD' hoặc 'YYYY-MM-DD…' → cắt 7 ký tự đầu
  const s = String(e.entryDate ?? '').slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  return '0000-00';
}

function dateToSheet(d: Date | null | undefined): string {
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function getCommissionGid(sheets: sheets_v4.Sheets, spreadsheetId: string): Promise<number> {
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const s = (res.data.sheets ?? []).find((x) => x.properties?.title === COMMISSION_CONTRACT.sheet);
  const gid = s?.properties?.sheetId;
  if (gid == null) throw new Error('commission-a-writer: sheet "Commission" không tồn tại');
  return gid;
}

// Đọc NOTE ô A từ dataStartRow đến dataLastRow — parse JSON tìm `key` khớp
// namespace `lkcrm`. Return: Map<key, rowNumber>.
async function readNoteKeyMap(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  dataLastRow: number,
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (dataLastRow < DATA_START_ROW) return map;
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    ranges: [`Commission!A${DATA_START_ROW}:A${dataLastRow}`],
    fields: 'sheets(data(rowData(values(note))))',
  });
  const rows = res.data.sheets?.[0]?.data?.[0]?.rowData ?? [];
  for (let i = 0; i < rows.length; i++) {
    const note = rows[i]?.values?.[0]?.note;
    if (!note) continue;
    try {
      const parsed = JSON.parse(note);
      if (parsed && parsed[NOTE_NAMESPACE] === true && typeof parsed.key === 'string') {
        map.set(parsed.key, DATA_START_ROW + i);
      }
    } catch (err) {
      // NOTE không phải JSON lkcrm — bỏ qua có chủ đích (khác catch rỗng)
      void err;
    }
  }
  return map;
}

export function commissionAHandler() {
  return async (ctx: WriteContext) => {
    const { sheets, spreadsheetId, workspaceId, report } = ctx;

    // ── (1) Kiểm header + đo ngưỡng ──
    const header = await checkSheetHeader(sheets, spreadsheetId, COMMISSION_CONTRACT);
    if (!header.ok) {
      report.warnings.push(header.error);
      throw new Error(header.error);
    }
    const th = await measureSheetThresholds(sheets, spreadsheetId, COMMISSION_CONTRACT);
    report.notes.push(
      `Commission-A preflight: dataLastRow=${th.dataLastRow} · formulaLastRow=${th.formulaLastRow} · totalRangeLastRow=${th.totalRangeLastRow}`,
    );

    // ── (2) Đọc CommissionEntry RECEIVED của workspace ──
    const entries = await prisma.commissionEntry.findMany({
      where: {
        workspaceId,
        status: 'RECEIVED',
      },
      include: {
        offer: {
          select: { id: true, projectCode: true, offerName: true },
        },
      },
    });

    if (entries.length === 0) {
      report.notes.push('Commission-A: 0 CommissionEntry status=RECEIVED trong workspace — không có gì để ghi');
      return;
    }

    // ── (3) Gom nhóm (offerCode × Tháng); TÁCH entry ngoại tệ ra counter ──
    const groups = new Map<string, Group>();
    for (const e of entries) {
      if (!e.offer?.projectCode) {
        report.warnings.push(
          `Commission-A: entry id=${e.id} thiếu offer.projectCode — SKIP`,
        );
        continue;
      }
      const offerCode = e.offer.projectCode;
      const offerName = e.offer.offerName ?? '';
      const gross = Number(e.grossAmount);
      if (!Number.isFinite(gross) || gross <= 0) continue;

      // Currency: chỉ USD được cộng vào Σ USD. Non-USD ⇒ đếm + SKIP entry (D137c/D142).
      const cur = (e.currency ?? '').toUpperCase();
      if (cur !== 'USD') {
        const counterKey = `commissionSkippedByCurrency.${cur || 'UNKNOWN'}`;
        report.counters[counterKey] = (report.counters[counterKey] ?? 0) + gross;
        continue;
      }

      const monthYm = monthYmOfEntry({
        receivedAt: e.receivedAt,
        earnedMonth: e.earnedMonth,
        entryDate: e.entryDate,
      });
      const key = `${offerCode}_${monthYm}`;
      let g = groups.get(key);
      if (!g) {
        g = {
          key,
          offerCode,
          offerName,
          monthYm,
          ngayNhan: null,
          ngayBan: null,
          sumUsd: 0,
          sumVnd: 0,
          entriesCount: 0,
        };
        groups.set(key, g);
      }
      g.sumUsd += gross;
      g.entriesCount += 1;
      if (e.receivedAt && (!g.ngayNhan || e.receivedAt > g.ngayNhan)) g.ngayNhan = e.receivedAt;
      // Rate bán: chỉ entries ĐÃ BÁN (saleRateVnd non-null) mới cộng vào Σ VND.
      if (e.saleRateVnd != null && e.soldAt != null) {
        const rate = Number(e.saleRateVnd);
        if (Number.isFinite(rate) && rate > 0) {
          g.sumVnd += gross * rate;
          if (!g.ngayBan || e.soldAt > g.ngayBan) g.ngayBan = e.soldAt;
        }
      }
    }

    if (groups.size === 0) {
      // Tất cả entry đều bị đếm ngoài (ngoại tệ / thiếu offerCode)
      report.notes.push(
        `Commission-A: 0 nhóm USD × Tháng để ghi (${Object.keys(report.counters).length} counter cảnh báo)`,
      );
      return;
    }

    // ── (4) Đọc NOTE map hiện có → phân loại UPSERT vs INSERT ──
    const noteMap = await readNoteKeyMap(sheets, spreadsheetId, th.dataLastRow);
    const commissionGid = await getCommissionGid(sheets, spreadsheetId);

    // Đọc STT max hiện có (col A đến dataLastRow) — dùng cho INSERT mới
    let maxStt = 0;
    if (th.dataLastRow >= DATA_START_ROW) {
      const sttRes = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `Commission!A${DATA_START_ROW}:A${th.dataLastRow}`,
        valueRenderOption: 'UNFORMATTED_VALUE',
      });
      const rows = (sttRes.data.values ?? []) as unknown[][];
      for (const r of rows) {
        const v = r[0];
        if (typeof v === 'number' && v > maxStt) maxStt = v;
      }
    }

    // ── (5) Nới ngưỡng nếu cần ──
    const initialDataLast = th.dataLastRow < DATA_START_ROW ? DATA_START_ROW - 1 : th.dataLastRow;
    const inserts: Group[] = [];
    const upserts: { group: Group; rowNumber: number }[] = [];
    for (const g of groups.values()) {
      const existing = noteMap.get(g.key);
      if (existing != null) upserts.push({ group: g, rowNumber: existing });
      else inserts.push(g);
    }
    const targetLastRow = initialDataLast + inserts.length;
    const needTotalRows = Math.max(0, targetLastRow - th.totalRangeLastRow);
    if (needTotalRows > 0) {
      const { updates, warnings } = await expandTotalRanges(
        sheets, spreadsheetId, COMMISSION_CONTRACT, targetLastRow,
      );
      for (const w of warnings) report.warnings.push(w);
      if (updates.length > 0) {
        await sheets.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: { valueInputOption: 'USER_ENTERED', data: updates },
        });
        report.notes.push(
          `Commission-A: nới phạm vi hàng tổng tới R${targetLastRow} (${updates.length}/${COMMISSION_CONTRACT.totalCells.length} cell)`,
        );
      }
    }

    // ── (6) Apply UPSERTs ──
    // Ghi cột B..F + H..I (bỏ A STT + G công thức Comm (vnđ)). Chia thành 2 range.
    if (upserts.length > 0) {
      const upsertData: sheets_v4.Schema$ValueRange[] = [];
      for (const { group, rowNumber } of upserts) {
        const rateBan = group.sumVnd > 0 && group.sumUsd > 0 ? group.sumVnd / group.sumUsd : '';
        const b_to_f: (string | number)[] = [
          dateToSheet(group.ngayNhan),
          group.offerCode,
          group.offerName,
          group.sumUsd,
          rateBan,
        ];
        const h_to_i: (string | number)[] = [
          dateToSheet(group.ngayBan),
          group.entriesCount > 1 ? `tổng ${group.entriesCount} entries` : '',
        ];
        upsertData.push(
          { range: `Commission!B${rowNumber}:F${rowNumber}`, values: [b_to_f] },
          { range: `Commission!H${rowNumber}:I${rowNumber}`, values: [h_to_i] },
        );
        report.rowsUpdated += 1;
        report.cellsWritten += b_to_f.length + h_to_i.length;
      }
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: { valueInputOption: 'USER_ENTERED', data: upsertData },
      });
    }

    // ── (7) Apply INSERTs — sắp theo (monthYm, offerCode) ổn định ──
    inserts.sort((a, b) => {
      if (a.monthYm !== b.monthYm) return a.monthYm.localeCompare(b.monthYm);
      return a.offerCode.localeCompare(b.offerCode);
    });
    let nextRow = initialDataLast + 1;
    if (inserts.length > 0) {
      const insertData: sheets_v4.Schema$ValueRange[] = [];
      const noteRequests: sheets_v4.Schema$Request[] = [];
      for (const g of inserts) {
        const rowNumber = nextRow++;
        maxStt += 1;
        const rateBan = g.sumVnd > 0 && g.sumUsd > 0 ? g.sumVnd / g.sumUsd : '';
        // A STT (NUM), B..F, H..I — bỏ G (công thức Comm (vnđ))
        insertData.push(
          { range: `Commission!A${rowNumber}`, values: [[maxStt]] },
          {
            range: `Commission!B${rowNumber}:F${rowNumber}`,
            values: [[
              dateToSheet(g.ngayNhan),
              g.offerCode,
              g.offerName,
              g.sumUsd,
              rateBan,
            ]],
          },
          {
            range: `Commission!H${rowNumber}:I${rowNumber}`,
            values: [[
              dateToSheet(g.ngayBan),
              g.entriesCount > 1 ? `tổng ${g.entriesCount} entries` : '',
            ]],
          },
        );
        // NOTE JSON namespace lkcrm ở ô A
        noteRequests.push({
          updateCells: {
            range: {
              sheetId: commissionGid,
              startRowIndex: rowNumber - 1,
              endRowIndex: rowNumber,
              startColumnIndex: IDX.STT,
              endColumnIndex: IDX.STT + 1,
            },
            rows: [{
              values: [{
                note: JSON.stringify({ [NOTE_NAMESPACE]: true, key: g.key }),
              }],
            }],
            fields: 'note',
          },
        });
        report.rowsInserted += 1;
        report.cellsWritten += 1 + 5 + 2; // A + B-F + H-I
      }
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: { valueInputOption: 'USER_ENTERED', data: insertData },
      });
      // NOTE writes qua batchUpdate (spreadsheets level, khác values level)
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: noteRequests },
      });
    }

    report.notes.push(
      `Commission-A: ${report.rowsInserted} dòng chèn · ${report.rowsUpdated} dòng cập nhật · ${report.cellsWritten} cell ghi (${Object.keys(report.counters).length} counter tách nhãn)`,
    );

    // Chống cảnh báo TS
    void COMMISSION_A_HEADER;
  };
}
