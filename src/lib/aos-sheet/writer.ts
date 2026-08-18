// K7c-α · V3 lớp 2 + lớp 4 · D107
//
// MỘT CỬA GHI DUY NHẤT (`writeToSheet`) — nhận `workspaceId`, tự tra `sheetId`
// và mọi bộ lọc từ CÙNG MỘT lần tra. CẤM truyền `sheetId` từ ngoài (D107 lớp 2 ·
// cùng nguyên lý `resolveEffectiveWorkspaceId` · HF-WS-SOURCE).
//
// KHOÁ CHỐNG CHẠY CHỒNG (D107 lớp 4):
//   Sheets API v4 KHÔNG có `LockService` như Apps Script.  LKCRM dùng
//   `pg_try_advisory_lock` của Postgres, giữ trong suốt lần sync. Đây là "đai";
//   idempotent-by-key ở tầng writer per-sheet là "dây" (D137 · Cách 3 kết hợp).
//   Jason chốt (D134k): với α cho phép Cách 2 (idempotent-only) làm mặc định;
//   ở đây thêm cả advisory lock cho chắc — vì Postgres đã dùng, chi phí ~10 dòng.
//
// ROLLUP KHÔNG IM LẶNG (D131b · guard `l`):
//   Nếu có bước đồng bộ dẫn xuất (K7c-β/γ), bọc try/catch RIÊNG và **báo lại**
//   trong `WriteReport.warnings` — cấm catch rỗng nuốt lỗi.

import type { sheets_v4 } from 'googleapis';
import { prisma } from '@/lib/db';
import { getSheetsClient } from './auth';
import { readFingerprint } from './fingerprint';

export type WriteReport = {
  sheet: string;
  rowsInserted: number;
  rowsUpdated: number;
  cellsWritten: number;
  warnings: string[];
  notes: string[];
  // K7c-β · V1 · Bộ đếm TÁCH NHÃN (RULE-3 · dùng khuôn topupsNonUsdByCurrency
  // của service.ts, CẤM bộ đếm thứ hai). Key namespaced theo lý do rơi cổng —
  // đọc/hiển thị riêng biệt để "không có giao dịch settled trong kỳ" (bình
  // thường) không lẫn với "chưa gán accountType" (bất thường, cần Jason gán).
  //   VD:
  //     counters['adsCostSkippedByGate.noAccountType'] = 12
  //     counters['adsCostSkippedByGate.noAffiliateOffer'] = 70
  //     counters['adsCostSkippedByGate.noSettledTx'] = 45   (normal state)
  //     counters['commissionSkippedByCurrency.EUR'] = 2
  counters: Record<string, number>;
};

export type WriteContext = {
  sheets: sheets_v4.Sheets;
  spreadsheetId: string;
  workspaceId: number;
  report: WriteReport;
};

export type WriteHandler = (ctx: WriteContext) => Promise<void>;

export type WriteOptions = {
  workspaceId: number;
  target: string;      // ví dụ "Funds" — dùng để đặt tên khoá lock + log
  handler: WriteHandler;
};

// Băm sheetId+target thành int64 cho `pg_try_advisory_lock`. Postgres advisory
// lock nhận cặp (int, int) hoặc 1 bigint. Ta dùng 2 int từ hash chuỗi để tránh
// va chạm cross-target trong cùng sheet.
function hash32(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h | 0; // giữ int32 signed
}

export async function writeToSheet(opts: WriteOptions): Promise<WriteReport> {
  // Tra sheetId TỪ workspaceId — CẤM nhận sheetId qua tham số ngoài (D107 lớp 2).
  const ws = await prisma.workspace.findUnique({
    where: { id: opts.workspaceId },
    select: { id: true, name: true, sheetId: true },
  });
  if (!ws) throw new Error(`writeToSheet: workspace ${opts.workspaceId} not found`);
  if (!ws.sheetId) {
    throw new Error(
      `writeToSheet: workspace "${ws.name}" (id=${ws.id}) chưa có sheetId — Founder phải dán link + xác nhận ở /settings/catalog tab Sheet trước`,
    );
  }
  const spreadsheetId = ws.sheetId;

  const sheets = getSheetsClient('write');

  // Dấu vân tay lớp 1 — đọc-so TRƯỚC khi ghi (KHÔNG đóng dấu ở đây; đóng dấu
  // ở luồng confirm sau khi Founder xác nhận tường minh — D131c).
  const fp = await readFingerprint(sheets, spreadsheetId, opts.workspaceId);
  if (fp.status !== 'match') {
    throw new Error(
      `writeToSheet: dấu vân tay không khớp (${fp.status}${
        fp.status === 'mismatch' ? `, sheet đóng dấu workspace ${fp.workspaceId}` : ''
      }) — dừng, 0 ô bị ghi`,
    );
  }

  const report: WriteReport = {
    sheet: opts.target,
    rowsInserted: 0,
    rowsUpdated: 0,
    cellsWritten: 0,
    warnings: [],
    notes: [],
    counters: {},
  };

  // Advisory lock: 2 int32 từ hash `${spreadsheetId}::${target}`.
  const lockKey = `${spreadsheetId}::${opts.target}`;
  const k1 = hash32(lockKey);
  const k2 = hash32('salt-k7c-' + lockKey);
  const gotLock = await prisma.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(${k1}::int, ${k2}::int) AS locked`;
  if (!gotLock[0]?.locked) {
    throw new Error(
      `writeToSheet: another sync đang chạy trên ${opts.target} của workspace ${opts.workspaceId} — retry sau`,
    );
  }
  try {
    await opts.handler({ sheets, spreadsheetId, workspaceId: opts.workspaceId, report });
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${k1}::int, ${k2}::int)`;
  }

  return report;
}
