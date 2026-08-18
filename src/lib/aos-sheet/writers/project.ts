// K7c-β · V2 · WRITER `Project` — hồ sơ dự án (D132b · D134e · D135e)
//
// Ghi bản chuẩn `AffiliateOS.xlsx` sheet Project (35 cột A-AI · §10.1/§10.3):
//   • Khoá upsert = `projectCode` (unique trong workspace · CampaignTopup schema).
//   • Mã CON (parentOfferId != null): baseCode phải khớp cha (SCI_02 khác họ SCI
//     ⇒ throw · Code.gs `saveAffiliateAccounts_:245`); chèn NGAY SAU dòng cuối
//     của họ + copy FORMAT + DATA_VALIDATION từ dòng liền trên.
//   • STT: dòng CON để TRỐNG · dòng CHA đầu = NUM (1) · dòng CHA kế = công thức
//     skip-child theo hoàn cảnh (bản chuẩn không đồng nhất — D134e/D135e):
//       - immediately_prev là CHA ⇒ `=A${prev}+1`
//       - immediately_prev là CON (STT trống) ⇒ `=IFERROR(A${prev_parent}+1,"")`
//     🟥 CẤM bê `renumberProjectStt_` của Code.gs (E22).
//   • KHÔNG chạm cột tổng AB-AH (Chi tiêu Ads · Pay thực tế · Commission · Lãi/
//     Lỗ) — thuộc K7c-2.
//   • `Người tạo` (AI) = User.name theo `createdById`, KHÔNG email (D135b).
//   • `Password` (V) = bản RÕ (D108a Jason chốt) — decrypt qua Encryptor AES-256-GCM.
//   • KYC (W) + Địa chỉ Ví (Z): duy nhất trong sync batch (assertAffiliateUnique
//     ở CỬA GHI). Duplicate ⇒ throw nói offer code + trường.
//   • WALLET_TYPE (Y) qua canonical Taxonomy — có kind ⇒ verify; không có
//     match ⇒ throw nói giá trị + tên cột.
//
// Rate ngoại tệ: KHÔNG dùng ở writer này (Project không có tiền).

import type { sheets_v4 } from 'googleapis';
import { prisma } from '@/lib/db';
import { Encryptor } from '@/lib/context-library';
import type { WriteContext } from '../writer';
import {
  checkSheetHeader,
  measureSheetThresholds,
  expandTotalRanges,
  SHEET_CONTRACTS,
  PROJECT_HEADER,
} from '../preflight';

type SheetProjectRow = {
  rowNumber: number;
  stt: string;         // FORMULA text or literal number
  code: string;
};

// Bản chuẩn Project (35 cột A-AI): A STT · B..AA hồ sơ+affiliate · AB..AH tổng
// (K7c-2, CẤM ghi) · AI Người tạo. Chỉ số 0-based khớp `PROJECT_HEADER`.
const IDX = {
  STT: 0,
  NGAY_SEARCH: 1,
  MA_DU_AN: 2,
  TEN_DU_AN: 3,
  WEBSITE: 4,
  GIAI_DOAN: 5,
  NGAY_CHAY: 6,
  NGAY_DUNG: 7,
  NGACH_LON: 8,
  NGACH_NHO: 9,
  TRAFFIC: 10,
  HOA_HONG: 11,
  LOAI_HOA_HONG: 12,
  THOI_GIAN_PAY: 13,
  MIN_PAY: 14,
  PPC_STATUS: 15,
  NETWORK: 16,
  TIEU_CHI: 17,
  EMAIL_SUPPORT: 18,
  DANH_GIA: 19,
  EMAIL_DK: 20,
  PASSWORD: 21,
  NGUOI_KYC: 22,
  LINK_REF: 23,
  LOAI_VI: 24,
  DIA_CHI_VI: 25,
  NGAY_DK: 26,
  // AB..AH: 27..33 CẤM
  NGUOI_TAO: 34,
} as const;

const PROJECT_CONTRACT = SHEET_CONTRACTS.Project;
const DATA_START_ROW = PROJECT_CONTRACT.dataStartRow;

function dateToSheet(d: Date | string | null | undefined): string {
  if (!d) return '';
  if (typeof d === 'string') return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function numOrEmpty(n: unknown): number | string {
  if (n == null || n === '') return '';
  const v = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(v) ? v : '';
}

function decryptPasswordOrEmpty(enc: string | null | undefined, warnings: string[]): string {
  if (!enc) return '';
  try {
    return Encryptor.decrypt('aes-256-gcm', enc);
  } catch (err) {
    warnings.push(`Project: password decrypt fail — ${(err as Error).message.slice(0, 80)}`);
    return '';
  }
}

// A→'A' · Z→'Z' · AA→'AA' · AI→'AI'.
function colLetter(idx: number): string {
  let n = idx, s = '';
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

// Lấy sheetId (gid) của tab "Project" — dùng cho insertDimension/copyPaste.
async function getProjectGid(sheets: sheets_v4.Sheets, spreadsheetId: string): Promise<number> {
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const s = (res.data.sheets ?? []).find((x) => x.properties?.title === PROJECT_CONTRACT.sheet);
  const gid = s?.properties?.sheetId;
  if (gid == null) throw new Error('project-writer: sheet "Project" không tồn tại trong spreadsheet');
  return gid;
}

// Build ordered LKCRM values (theo PROJECT_HEADER · 35 cột — dòng full A..AI).
// Chỉ dùng cho INSERT (dòng mới). UPSERT dùng partial write theo range con.
type ProjectValueRow = (string | number)[];

function buildRowValues(opts: {
  offer: {
    projectCode: string | null;
    offerName: string;
    landingDomain: string;
    stage: string | null;
    searchedAt: Date | null;
    startedAt: Date | null;
    stoppedAt: Date | null;
    nicheMajor: string | null;
    niche: string | null;
    trafficMonthly: number | null;
    commissionPct: unknown;
    payoutModel: string;
    payoutTerms: string | null;
    minPay: unknown;
    ppcStatus: string | null;
    affiliateNetwork: string | null;
    supportEmail: string | null;
    rating: number | null;
    regEmail: string | null;
    regPasswordEnc: string | null;
    kycName: string | null;
    fullLandingUrl: string | null;
    refCode: string | null;
    walletType: string | null;
    walletAddress: string | null;
    registeredAt: Date | null;
    createdById: number | null;
    criteria?: { taxonomy: { value: string; order: number } | null }[];
  };
  sttValue: string | number;        // Số/công thức/'' cho ô A của dòng này
  userNameById: Map<number, string>;
  warnings: string[];
}): ProjectValueRow {
  const o = opts.offer;
  const row: ProjectValueRow = new Array(PROJECT_HEADER.length).fill('');
  row[IDX.STT]           = opts.sttValue;
  row[IDX.NGAY_SEARCH]   = dateToSheet(o.searchedAt ?? null);
  row[IDX.MA_DU_AN]      = o.projectCode ?? '';
  row[IDX.TEN_DU_AN]     = o.offerName ?? '';
  row[IDX.WEBSITE]       = o.landingDomain ?? '';
  row[IDX.GIAI_DOAN]     = o.stage ?? '';
  row[IDX.NGAY_CHAY]     = dateToSheet(o.startedAt ?? null);
  row[IDX.NGAY_DUNG]     = dateToSheet(o.stoppedAt ?? null);
  row[IDX.NGACH_LON]     = o.nicheMajor ?? '';
  row[IDX.NGACH_NHO]     = o.niche ?? '';
  row[IDX.TRAFFIC]       = numOrEmpty(o.trafficMonthly);
  row[IDX.HOA_HONG]      = numOrEmpty(o.commissionPct);
  row[IDX.LOAI_HOA_HONG] = o.payoutModel ?? '';
  row[IDX.THOI_GIAN_PAY] = o.payoutTerms ?? '';
  row[IDX.MIN_PAY]       = numOrEmpty(o.minPay);
  row[IDX.PPC_STATUS]    = o.ppcStatus ?? '';
  row[IDX.NETWORK]       = o.affiliateNetwork ?? '';
  // M9 · D135c — Tiêu chí sắp theo Taxonomy.order, join ' / '
  const crits = (o.criteria ?? [])
    .map((c) => c.taxonomy)
    .filter((t): t is { value: string; order: number } => t != null)
    .sort((a, b) => a.order - b.order)
    .map((t) => t.value);
  row[IDX.TIEU_CHI]      = crits.join(' / ');
  row[IDX.EMAIL_SUPPORT] = o.supportEmail ?? '';
  row[IDX.DANH_GIA]      = numOrEmpty(o.rating);
  row[IDX.EMAIL_DK]      = o.regEmail ?? '';
  row[IDX.PASSWORD]      = decryptPasswordOrEmpty(o.regPasswordEnc, opts.warnings);
  row[IDX.NGUOI_KYC]     = o.kycName ?? '';
  row[IDX.LINK_REF]      = o.fullLandingUrl ?? (o.refCode ? `?via=${o.refCode}` : '');
  row[IDX.LOAI_VI]       = o.walletType ?? '';
  row[IDX.DIA_CHI_VI]    = o.walletAddress ?? '';
  row[IDX.NGAY_DK]       = dateToSheet(o.registeredAt ?? null);
  // AB..AH (27..33) đã init '' — CẤM ghi, giữ nguyên cho công thức của sheet
  const nameOfCreator = o.createdById != null
    ? (opts.userNameById.get(o.createdById) ?? '')
    : '';
  row[IDX.NGUOI_TAO]     = nameOfCreator;
  return row;
}

// STT formula cho dòng CHA kế tiếp — theo D134e/D135e:
//   • Không có cha nào trước ⇒ NUM 1 (cha đầu — R4 bản chuẩn)
//   • immediately_prev == prev_parent ⇒ `=A${prev_parent_row}+1` (không child ở giữa)
//   • immediately_prev != prev_parent (có child ở giữa) ⇒ `=IFERROR(A${prev_parent_row}+1,"")`
function buildParentSttFormula(opts: {
  targetRow: number;
  prevParentRow: number;    // 0 nếu chưa có cha nào
}): string | number {
  if (opts.prevParentRow === 0) return 1;
  const immediatelyPrev = opts.targetRow - 1;
  if (immediatelyPrev === opts.prevParentRow) {
    return `=A${opts.prevParentRow}+1`;
  }
  // có child ở giữa (immediately_prev là dòng con STT="")
  return `=IFERROR(A${opts.prevParentRow}+1,"")`;
}

// UPSERT: viết đè B..AA + AI trên dòng existingRow. Bỏ qua A (STT auto) + AB..AH
// (cột tổng K7c-2). Values được chia thành 2 range để tránh chạm A/AB-AH.
async function upsertOfferRow(opts: {
  sheets: sheets_v4.Sheets;
  spreadsheetId: string;
  existingRow: number;
  values: ProjectValueRow;      // 35 cột
  report: WriteContext['report'];
}): Promise<void> {
  // Range 1: B..AA (26 cột, cột index 1..26)
  const bToAa = opts.values.slice(1, 27);
  // Range 2: AI (cột index 34)
  const ai = [opts.values[34]];
  await opts.sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: opts.spreadsheetId,
    requestBody: {
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: `Project!B${opts.existingRow}:AA${opts.existingRow}`, values: [bToAa] },
        { range: `Project!AI${opts.existingRow}`,                       values: [ai] },
      ],
    },
  });
  opts.report.rowsUpdated += 1;
  opts.report.cellsWritten += bToAa.length + 1;
}

// INSERT cha kế tiếp ở cuối bảng — dòng targetRow đã trống trên sheet, chỉ cần
// ghi. STT được tính từ prev_parent context.
async function insertParentRow(opts: {
  sheets: sheets_v4.Sheets;
  spreadsheetId: string;
  targetRow: number;
  prevParentRow: number;
  values: ProjectValueRow;      // 35 cột (A đã có sttValue built)
  report: WriteContext['report'];
}): Promise<void> {
  // Range 1: A (STT)
  const a = [opts.values[0]];
  // Range 2: B..AA
  const bToAa = opts.values.slice(1, 27);
  // Range 3: AI (Người tạo)
  const ai = [opts.values[34]];
  await opts.sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: opts.spreadsheetId,
    requestBody: {
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: `Project!A${opts.targetRow}`,                     values: [a] },
        { range: `Project!B${opts.targetRow}:AA${opts.targetRow}`, values: [bToAa] },
        { range: `Project!AI${opts.targetRow}`,                    values: [ai] },
      ],
    },
  });
  opts.report.rowsInserted += 1;
  opts.report.cellsWritten += 1 + bToAa.length + 1;
}

// INSERT con: insertDimension trước lastFamilyRow+1, copyPaste FORMAT+DV từ
// lastFamilyRow, rồi ghi. STT của dòng con để TRỐNG.
async function insertChildRow(opts: {
  sheets: sheets_v4.Sheets;
  spreadsheetId: string;
  projectGid: number;
  lastFamilyRow: number;        // dòng cuối của họ TRƯỚC khi chèn
  values: ProjectValueRow;      // 35 cột (A[0] là '' cho con)
  report: WriteContext['report'];
}): Promise<void> {
  const targetRow = opts.lastFamilyRow + 1; // 1-indexed
  // (1) Insert 1 blank row TẠI targetRow. `insertDimension` inheritsFrom row TRÊN
  // để lấy cả format và data-validation trong 1 lượt — thay cho copyPaste riêng.
  await opts.sheets.spreadsheets.batchUpdate({
    spreadsheetId: opts.spreadsheetId,
    requestBody: {
      requests: [
        {
          insertDimension: {
            range: {
              sheetId: opts.projectGid,
              dimension: 'ROWS',
              startIndex: targetRow - 1,   // 0-indexed
              endIndex: targetRow,
            },
            inheritFromBefore: true,       // lấy FORMAT + DATA_VALIDATION từ dòng liền trên
          },
        },
      ],
    },
  });
  // (2) Ghi dữ liệu — A để TRỐNG (con), B..AA, AI
  const bToAa = opts.values.slice(1, 27);
  const ai = [opts.values[34]];
  await opts.sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: opts.spreadsheetId,
    requestBody: {
      valueInputOption: 'USER_ENTERED',
      data: [
        // 🟥 A KHÔNG ghi cho dòng con — inheritFromBefore đã copy format,
        // ta không muốn ghi '' đè lên format (có thể clear border).
        { range: `Project!B${targetRow}:AA${targetRow}`, values: [bToAa] },
        { range: `Project!AI${targetRow}`,               values: [ai] },
      ],
    },
  });
  opts.report.rowsInserted += 1;
  opts.report.cellsWritten += bToAa.length + 1;
}

// Chuẩn hoá offerCode để so baseCode (SCI_02 → base 'SCI').
function extractBaseCode(code: string): string {
  const m = code.match(/^([^_]+)_?.*$/);
  return m ? m[1] : code;
}

export function projectHandler() {
  return async (ctx: WriteContext) => {
    const { sheets, spreadsheetId, workspaceId, report } = ctx;

    // ── (1) Kiểm header + đo ngưỡng ──
    const header = await checkSheetHeader(sheets, spreadsheetId, PROJECT_CONTRACT);
    if (!header.ok) {
      report.warnings.push(header.error);
      throw new Error(header.error);
    }
    const th = await measureSheetThresholds(sheets, spreadsheetId, PROJECT_CONTRACT);
    report.notes.push(
      `Project preflight: dataLastRow=${th.dataLastRow} · formulaLastRow=${th.formulaLastRow} · totalRangeLastRow=${th.totalRangeLastRow}`,
    );

    // ── (2) Đọc offers của workspace, sort parents-first ──
    const offers = await prisma.affiliateOffer.findMany({
      where: { workspaceId },
      include: {
        criteria: { include: { taxonomy: { select: { value: true, order: true } } } },
      },
      orderBy: [
        { parentOfferId: { sort: 'asc', nulls: 'first' } },
        { projectCode: 'asc' },
      ],
    });
    if (offers.length === 0) {
      report.notes.push('Project: 0 AffiliateOffer trong workspace — không có gì để ghi');
      return;
    }

    // ── (3) User.name map for Người tạo (AI · D135b) ──
    const createdByIds = Array.from(
      new Set(offers.map((o) => o.createdById).filter((x): x is number => x != null)),
    );
    const users = createdByIds.length
      ? await prisma.user.findMany({ where: { id: { in: createdByIds } }, select: { id: true, name: true } })
      : [];
    const userNameById = new Map<number, string>();
    for (const u of users) userNameById.set(u.id, u.name ?? '');

    // ── (4) WALLET_TYPE canonical check (Taxonomy · workspace-scoped hoặc global) ──
    const walletTypeTaxonomy = await prisma.taxonomy.findMany({
      where: {
        kind: 'WALLET_TYPE',
        active: true,
        OR: [{ workspaceId }, { workspaceId: null }],
      },
      select: { value: true },
    });
    const walletTypeSet = new Set(walletTypeTaxonomy.map((t) => t.value));

    // ── (5) KYC + walletAddress UNIQUE + WALLET_TYPE canonical (assertAffiliateUnique_) ──
    const kycSeen = new Map<string, string>();
    const walletSeen = new Map<string, string>();
    for (const o of offers) {
      const code = o.projectCode ?? '<no-code>';
      if (o.kycName?.trim()) {
        const key = o.kycName.trim().toLowerCase();
        const prev = kycSeen.get(key);
        if (prev && prev !== code) {
          throw new Error(
            `Project: cột "Người KYC" trùng giá trị "${o.kycName}" ở offer ${prev} và ${code} — CẤM ghi trùng toàn sheet (assertAffiliateUnique · D130)`,
          );
        }
        kycSeen.set(key, code);
      }
      if (o.walletAddress?.trim()) {
        const key = o.walletAddress.trim().toLowerCase();
        const prev = walletSeen.get(key);
        if (prev && prev !== code) {
          throw new Error(
            `Project: cột "Địa chỉ Ví" trùng giá trị "${o.walletAddress}" ở offer ${prev} và ${code} — CẤM ghi trùng toàn sheet (assertAffiliateUnique · D130)`,
          );
        }
        walletSeen.set(key, code);
      }
      if (o.walletType && walletTypeSet.size > 0 && !walletTypeSet.has(o.walletType)) {
        throw new Error(
          `Project: cột "Loại Ví" giá trị "${o.walletType}" (offer ${code}) không có trong Taxonomy(kind='WALLET_TYPE') — CẤM ghi (canonicalDatabaseValue · D130 luật 16)`,
        );
      }
    }

    // ── (6) Đọc sheet state: A (STT) + C (Mã dự án) từ dataStartRow..1001 ──
    const initialDataLastRow = th.dataLastRow < DATA_START_ROW ? DATA_START_ROW - 1 : th.dataLastRow;
    const stateRes = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `Project!A${DATA_START_ROW}:C${Math.max(initialDataLastRow, DATA_START_ROW)}`,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const stateRows: SheetProjectRow[] = [];
    const codeToRow = new Map<string, number>();
    for (const [i, r] of (stateRes.data.values ?? []).entries()) {
      const rowNumber = DATA_START_ROW + i;
      const stt = String(r[0] ?? '').trim();
      const code = String(r[2] ?? '').trim();
      stateRows.push({ rowNumber, stt, code });
      if (code) codeToRow.set(code, rowNumber);
    }

    // ── (7) Phân loại offers: parents (parentOfferId IS NULL) + children per parent ──
    const parents = offers.filter((o) => o.parentOfferId == null);
    const childrenByParentId = new Map<number, typeof offers>();
    for (const o of offers) {
      if (o.parentOfferId != null) {
        const list = childrenByParentId.get(o.parentOfferId) ?? [];
        list.push(o);
        childrenByParentId.set(o.parentOfferId, list);
      }
    }
    // Orphan children (parentOfferId trỏ offer không có ở batch — không phải ca thường)
    const parentIds = new Set(parents.map((p) => p.id));
    for (const o of offers) {
      if (o.parentOfferId != null && !parentIds.has(o.parentOfferId)) {
        throw new Error(
          `Project: child offer "${o.projectCode ?? o.id}" trỏ parentOfferId=${o.parentOfferId} không có trong batch — cần cha ở cùng workspace (Code.gs saveAffiliateAccounts_:245 tinh thần)`,
        );
      }
    }

    const projectGid = await getProjectGid(sheets, spreadsheetId);

    // ── (8) Xử theo thứ tự: cha, xong tới con của cha đó ──
    let dataLastRow = initialDataLastRow;
    let prevParentRow = 0;

    // Init prevParentRow từ state hiện có: dòng có STT không rỗng là cha
    for (const r of stateRows) if (r.stt) prevParentRow = r.rowNumber;

    for (const parent of parents) {
      if (!parent.projectCode) {
        report.warnings.push(`Project: offer id=${parent.id} thiếu projectCode — SKIP`);
        continue;
      }
      const parentCode = parent.projectCode;
      const existingParentRow = codeToRow.get(parentCode);

      if (existingParentRow != null) {
        // UPSERT cha
        const values = buildRowValues({
          offer: parent,
          sttValue: '',           // không đụng STT khi upsert
          userNameById,
          warnings: report.warnings,
        });
        await upsertOfferRow({
          sheets,
          spreadsheetId,
          existingRow: existingParentRow,
          values,
          report,
        });
        prevParentRow = existingParentRow;
      } else {
        // INSERT cha ở CUỐI. V5e: kiểm ĐỦ CHỖ trước khi chèn.
        const targetRow = Math.max(dataLastRow + 1, DATA_START_ROW);
        const needFormulaRows = Math.max(0, targetRow - th.formulaLastRow);
        const needTotalRows = Math.max(0, targetRow - th.totalRangeLastRow);
        if (needTotalRows > 0) {
          // Nới hàng tổng AB..AH đọc-loại-từ-sheet.
          const { updates, warnings } = await expandTotalRanges(
            sheets, spreadsheetId, PROJECT_CONTRACT, targetRow,
          );
          for (const w of warnings) report.warnings.push(w);
          if (updates.length > 0) {
            await sheets.spreadsheets.values.batchUpdate({
              spreadsheetId,
              requestBody: { valueInputOption: 'USER_ENTERED', data: updates },
            });
            report.notes.push(
              `Project: nới phạm vi hàng tổng tới R${targetRow} (${updates.length}/${PROJECT_CONTRACT.totalCells.length} cell)`,
            );
          }
          // Update our local view of totalRangeLastRow — subsequent parents dùng số mới.
          th.totalRangeLastRow = targetRow;
        }
        if (needFormulaRows > 0) {
          // Cột tổng Project là SUBTOTAL(9,X$4:X$1001), phủ tới R1001 sẵn — không
          // cần copy công thức xuống. Chỉ báo nếu vượt R1001.
          report.warnings.push(
            `Project: dòng ${targetRow} vượt phạm vi công thức tổng R${th.formulaLastRow} — kiểm sheet, có thể cần mở rộng thủ công`,
          );
        }

        const stt = buildParentSttFormula({ targetRow, prevParentRow });
        const values = buildRowValues({
          offer: parent,
          sttValue: stt,
          userNameById,
          warnings: report.warnings,
        });
        await insertParentRow({
          sheets,
          spreadsheetId,
          targetRow,
          prevParentRow,
          values,
          report,
        });
        codeToRow.set(parentCode, targetRow);
        prevParentRow = targetRow;
        dataLastRow = targetRow;
      }

      // ── (9) Xử con của cha này ──
      const children = childrenByParentId.get(parent.id) ?? [];
      for (const child of children) {
        if (!child.projectCode) {
          report.warnings.push(`Project: child offer id=${child.id} thiếu projectCode — SKIP`);
          continue;
        }
        // baseCode check: mã con phải bắt đầu bằng mã cha
        if (extractBaseCode(child.projectCode) !== extractBaseCode(parentCode)) {
          throw new Error(
            `Project: child "${child.projectCode}" khác baseCode với parent "${parentCode}" — cấm ghi (Code.gs saveAffiliateAccounts_:245)`,
          );
        }
        const existingChildRow = codeToRow.get(child.projectCode);
        if (existingChildRow != null) {
          const values = buildRowValues({
            offer: child,
            sttValue: '',
            userNameById,
            warnings: report.warnings,
          });
          await upsertOfferRow({
            sheets,
            spreadsheetId,
            existingRow: existingChildRow,
            values,
            report,
          });
        } else {
          // Tính lastFamilyRow(parent): duyệt xuống từ parentRow tới khi hết dòng
          // con (dòng có STT trống và code cùng baseCode).
          const parentRow = codeToRow.get(parentCode)!;
          let lastFamRow = parentRow;
          // Đọc lại state (do có thể đã shift từ insert trước — dùng codeToRow đã cập nhật)
          // Đơn giản: đọc lại A:C từ parentRow+1 tới dataLastRow, tìm dòng cuối cùng
          // là con của họ.
          if (dataLastRow > parentRow) {
            const scan = await sheets.spreadsheets.values.get({
              spreadsheetId,
              range: `Project!A${parentRow + 1}:C${dataLastRow}`,
              valueRenderOption: 'FORMATTED_VALUE',
            });
            const rows = (scan.data.values ?? []) as string[][];
            for (const [i, r] of rows.entries()) {
              const rowNumber = parentRow + 1 + i;
              const stt = String(r[0] ?? '').trim();
              const code = String(r[2] ?? '').trim();
              if (!stt && code && extractBaseCode(code) === extractBaseCode(parentCode)) {
                lastFamRow = rowNumber;
              } else if (stt || (code && extractBaseCode(code) !== extractBaseCode(parentCode))) {
                break; // gặp cha kế hoặc dòng khác họ — dừng
              }
            }
          }
          const values = buildRowValues({
            offer: child,
            sttValue: '',  // dòng con để trống STT
            userNameById,
            warnings: report.warnings,
          });
          await insertChildRow({
            sheets,
            spreadsheetId,
            projectGid,
            lastFamilyRow: lastFamRow,
            values,
            report,
          });
          // insertDimension shift mọi dòng ≥ lastFamRow+1 lên +1
          const shiftFrom = lastFamRow + 1;
          for (const [c, r] of codeToRow.entries()) {
            if (r >= shiftFrom && c !== child.projectCode) codeToRow.set(c, r + 1);
          }
          codeToRow.set(child.projectCode, shiftFrom);
          dataLastRow += 1;
          if (prevParentRow >= shiftFrom) prevParentRow += 1;
        }
      }
    }

    report.notes.push(
      `Project: ${report.rowsInserted} dòng chèn · ${report.rowsUpdated} dòng cập nhật · ${report.cellsWritten} cell ghi`,
    );

    // Chống cảnh báo TS về import chưa dùng ở vài path
    void colLetter;
  };
}
