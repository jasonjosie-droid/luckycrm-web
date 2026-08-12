// project-cockpit Phase A (2026-08-09) · Import sheet "6. Research"
// vào AffiliateOffer (cấp dự án — parentOfferId IS NULL).
//
// DATA_CONTRACT §2 mapping:
//   B → searchedAt          (Excel serial hoặc "dd/mm/yyyy")
//   C → projectCode         (BI, LI, SC…)
//   D → offerName           (sẵn có — chỉ update nếu row mới)
//   E → landingDomain       (chuẩn hoá: lowercase, bỏ www., bỏ path)
//   F → niche
//   G → trafficMonthly      ("620k" → 620000, "1.2M" → 1200000)
//   H → commissionPct       ("5%" → 0.05, "0.05" giữ nguyên) — CỘT H = %
//   I → minPay              (số)
//   J → payoutModel         (CPS | CPA | CPL) — CỘT J = loại hoa hồng
//   K → payoutTerms         ("Net 30"…)
//   L,M,N,O → tc1Nqc, tc2Trend, tc3Lifetime, tc4Enterprise (Boolean)
//   Q → affiliateNetwork    (sẵn có)
//   R → regStatus
//   S → stage
//   T → researchMeta.dashboardName
//   U → researchMeta.linkRefRaw
//   (bỏ P, V theo Jason 06/08)
//
// Usage:
//   node scripts/import-research-sheet.mjs                    (DRY-RUN mặc định)
//   node scripts/import-research-sheet.mjs --apply            (ghi thật)
//   node scripts/import-research-sheet.mjs --file=path.xlsx --workspaceId=1
//   node scripts/import-research-sheet.mjs --sheet="6. Research"
//
// Guardrails:
//   - Mặc định DRY-RUN — --apply mới ghi (RULE plan).
//   - Trùng (workspaceId, landingDomain) ở hàng cha → SKIP + báo tên người
//     đã nhập trước (D7 · HTTP 409 tương đương trong CLI).
//   - Domain chuẩn hoá TRƯỚC khi so (chống SciSpace.com vs www.scispace.com).
//   - Không import: cell rỗng → giữ null (không tự đoán).

import { PrismaClient } from '@prisma/client';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';
// project-cockpit · Phase C bước 14b — MỘT nguồn chuẩn hoá domain.
// Trước gộp: script này có hàm `normDomain` riêng khác với offer-matcher và
// topads-ref (nợ kỹ thuật D7). Import từ canonical để đường ghi 4 (import
// sheet) cùng luật với 3 đường ghi kia.
import { normalizeDomain } from '../src/lib/domain-normalize.mjs';
// IA/N1a (2026-08-12) · V3 SKIP→UPDATE. PARENT_NOTE hằng số chia sẻ với
// scripts/build-offer-tree-from-topads.mjs (A2-1) — chép chuỗi là drift.
import { PARENT_NOTE } from '../src/lib/offers/parent-note.mjs';

const prisma = new PrismaClient();

// ─── Args ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const DRY_RUN = !APPLY;
function argVal(name) {
  const p = args.find((a) => a.startsWith(`--${name}=`));
  return p ? p.slice(name.length + 3) : null;
}
const FILE_PATH = argVal('file') || resolve(process.cwd(), 'resource', 'research.xlsx');
const SHEET_NAME = argVal('sheet') || '6. Research';
const WORKSPACE_ID = argVal('workspaceId') ? parseInt(argVal('workspaceId'), 10) : null;

console.log(`project-cockpit A · import sheet "${SHEET_NAME}" ${DRY_RUN ? '[DRY RUN]' : '[APPLY]'}`);
console.log(`  file       : ${FILE_PATH}`);
console.log(`  workspaceId: ${WORKSPACE_ID ?? '(sẽ dùng default workspace của "createdBy" — cần --workspaceId=N)'}`);
console.log('');

if (!existsSync(FILE_PATH)) {
  console.error(`❌ file không tồn tại: ${FILE_PATH}`);
  console.error(`   truyền --file=<path.xlsx> (đường dẫn tuyệt đối hoặc tương đối với cwd)`);
  process.exit(1);
}
if (WORKSPACE_ID == null) {
  console.error('❌ thiếu --workspaceId=N (chưa suy được tự động — cần bơm tay từ CLI)');
  process.exit(1);
}

// ─── Parse XLSX ────────────────────────────────────────────────────────
const wb = XLSX.readFile(FILE_PATH);
if (!wb.SheetNames.includes(SHEET_NAME)) {
  console.error(`❌ sheet "${SHEET_NAME}" không có trong workbook. Có sẵn: ${wb.SheetNames.join(', ')}`);
  process.exit(1);
}
const ws = wb.Sheets[SHEET_NAME];
// header: null → dùng letter (A, B, C…) cho cell key
const rows = XLSX.utils.sheet_to_json(ws, { header: 'A', defval: null, raw: false });

// Data thường bắt đầu dòng 2 (dòng 1 là header). Cho phép bỏ qua header rỗng.
const dataRows = rows.slice(1).filter((r) => (r.D || r.E)); // cần ít nhất tên hoặc domain

console.log(`─── PARSED ────────────────────────────────`);
console.log(`  rows đọc  : ${rows.length}`);
console.log(`  rows data : ${dataRows.length}`);
console.log('');

// ─── Chuẩn hoá helpers ─────────────────────────────────────────────────
// normDomain đã chuyển sang src/lib/domain-normalize.mjs (Phase C · bước 14b).
// Giữ alias cùng tên trong file để giảm blast radius sửa 20+ call site.
const normDomain = normalizeDomain;

function parseTraffic(input) {
  if (input == null || input === '') return null;
  const s = String(input).trim().toLowerCase().replace(/,/g, '');
  if (!s) return null;
  const m = s.match(/^([\d.]+)\s*([km]?)$/);
  if (!m) {
    const n = Number(s);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  const base = parseFloat(m[1]);
  if (!Number.isFinite(base)) return null;
  const suffix = m[2];
  const mult = suffix === 'k' ? 1_000 : suffix === 'm' ? 1_000_000 : 1;
  return Math.round(base * mult);
}

function parseCommissionPct(input) {
  if (input == null || input === '') return null;
  const s = String(input).trim();
  if (!s) return null;
  const hasPct = s.endsWith('%');
  const num = parseFloat(s.replace('%', '').trim());
  if (!Number.isFinite(num)) return null;
  // "5%" → 0.05, "0.05" giữ nguyên
  return hasPct ? num / 100 : num;
}

function parseSearchedAt(input) {
  if (input == null || input === '') return null;
  // Excel số serial ngày (đã convert sang string do raw:false, thử parse Date)
  const s = String(input).trim();
  if (!s) return null;
  // dd/mm/yyyy hoặc dd-mm-yyyy
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    let y = parseInt(m[3], 10);
    if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, mo, d));
    return Number.isFinite(dt.getTime()) ? dt : null;
  }
  const dt = new Date(s);
  return Number.isFinite(dt.getTime()) ? dt : null;
}

function parseBool(input) {
  if (input == null || input === '') return false;
  const s = String(input).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'x', '✓', '✔', 'có', 'co', 'đạt', 'dat'].includes(s)) return true;
  return false;
}

function parseDecimal(input) {
  if (input == null || input === '') return null;
  const n = Number(String(input).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

function parsePayoutModel(input) {
  if (!input) return null;
  const s = String(input).trim().toUpperCase();
  if (['CPS', 'CPA', 'CPL'].includes(s)) return s;
  return null;
}

// ─── Preview + apply ───────────────────────────────────────────────────
//
// 🟥 IA/N1a (2026-08-12) — SKIP→UPDATE (nợ cockpit_c treo #2).
// Trước: bất kỳ hàng cha trùng (ws, landingDomain) đều SKIP toàn bộ metadata
//        ⇒ 15 hàng cha do A2-1 đẻ (offerName=domain, metadata NULL) mãi không
//        nạp được từ sheet.
// Sau  : UPDATE metadata khi hàng cha đang mang `notes = PARENT_NOTE` (auto
//        A2-1, chưa ai sửa tay) HOẶC cột đích đang NULL (partial update
//        không đè giá trị tay — MANUAL-WINS same rule as enrich-apply).
//
// 3 bảng: `toCreate` (mới) · `toUpdate` (nạp/vá) · `skippedManual` (giữ tay).

const toCreate = [];
const toUpdate = [];
const skippedManual = [];

// Field metadata sẽ ghi cả CREATE lẫn UPDATE (loại workspaceId + landingDomain
// vì đã là khoá check). tc1-tc4 là Boolean @default(false) — không phân biệt
// null với false ⇒ chỉ ghi khi CREATE hoặc PARENT_NOTE (auto row); MANUAL row
// KHÔNG đụng.
const META_FIELDS = [
  'offerName', 'searchedAt', 'projectCode', 'niche', 'trafficMonthly',
  'commissionPct', 'minPay', 'payoutModel', 'payoutTerms',
  'affiliateNetwork', 'regStatus', 'stage', 'researchMeta',
  'tc1Nqc', 'tc2Trend', 'tc3Lifetime', 'tc4Enterprise',
];

for (const r of dataRows) {
  const landingDomain = normDomain(r.E);
  const offerName = r.D ? String(r.D).trim() : null;
  if (!landingDomain && !offerName) continue;

  // Chống trùng dự án theo (workspaceId, landingDomain) — check ở hàng cha.
  // Đọc thêm 16 field metadata + notes để so MANUAL-WINS.
  const existing = landingDomain
    ? await prisma.affiliateOffer.findFirst({
        where: {
          workspaceId: WORKSPACE_ID,
          landingDomain,
          parentOfferId: null,
        },
        select: {
          id: true, offerName: true, notes: true,
          createdById: true, createdAt: true,
          searchedAt: true, projectCode: true, niche: true,
          trafficMonthly: true, commissionPct: true, minPay: true,
          payoutModel: true, payoutTerms: true, affiliateNetwork: true,
          regStatus: true, stage: true, researchMeta: true,
          tc1Nqc: true, tc2Trend: true, tc3Lifetime: true, tc4Enterprise: true,
        },
      })
    : null;

  const parsed = {
    offerName: offerName ?? '(chưa đặt tên)',
    searchedAt:     parseSearchedAt(r.B),
    projectCode:    r.C ? String(r.C).trim().slice(0, 8) : null,
    niche:          r.F ? String(r.F).trim().slice(0, 64) : null,
    trafficMonthly: parseTraffic(r.G),
    commissionPct:  parseCommissionPct(r.H),
    minPay:         parseDecimal(r.I),
    payoutModel:    parsePayoutModel(r.J) ?? undefined,
    payoutTerms:    r.K ? String(r.K).trim().slice(0, 32) : null,
    tc1Nqc:         parseBool(r.L),
    tc2Trend:       parseBool(r.M),
    tc3Lifetime:    parseBool(r.N),
    tc4Enterprise:  parseBool(r.O),
    affiliateNetwork: r.Q ? String(r.Q).trim() : null,
    regStatus:      r.R ? String(r.R).trim().slice(0, 16) : null,
    stage:          r.S ? String(r.S).trim().slice(0, 32) : null,
    researchMeta:   (r.T || r.U) ? {
      ...(r.T ? { dashboardName: String(r.T).trim() } : {}),
      ...(r.U ? { linkRefRaw: String(r.U).trim() } : {}),
    } : null,
  };

  if (!existing) {
    toCreate.push({
      workspaceId: WORKSPACE_ID,
      landingDomain: landingDomain ?? '',
      ...parsed,
    });
    continue;
  }

  // 🟥 SKIP→UPDATE decision:
  //   isAutoParent = notes === PARENT_NOTE (do A2-1 đẻ, chưa ai sửa tay)
  //   → nạp full metadata (auto row là giấy trắng)
  //   Ngược lại → chỉ ghi field cột đích đang NULL (MANUAL-WINS partial update)
  const isAutoParent = existing.notes === PARENT_NOTE;
  const updateData = {};
  const skippedFields = [];
  for (const f of META_FIELDS) {
    const newVal = parsed[f];
    // Không có giá trị mới ⇒ bỏ (đừng ghi null vào cột đang có giá trị)
    if (newVal === undefined || newVal === null) continue;
    // Bool tc1-tc4 với @default(false): coi false như "chưa xác nhận"
    // nhưng KHI IMPORT toàn tập (auto parent), người dùng ép giá trị theo
    // sheet ⇒ ghi cả false. Còn manual row: bỏ nếu newVal=false (giữ tay).
    if (typeof newVal === 'boolean' && !newVal && !isAutoParent) continue;
    const currentVal = existing[f];
    // Auto parent: ghi tất cả field có giá trị mới (giấy trắng).
    // Manual row: chỉ ghi khi cột hiện tại NULL/undefined.
    if (isAutoParent || currentVal == null) {
      updateData[f] = newVal;
    } else {
      skippedFields.push(f);
    }
  }

  if (Object.keys(updateData).length === 0) {
    // Không có gì để cập nhật — hàng manual đã đủ + không có field auto để đè.
    skippedManual.push({
      id: existing.id,
      landingDomain,
      existingOfferName: existing.offerName,
      notesTag: isAutoParent ? 'AUTO_A2-1' : 'MANUAL',
      createdById: existing.createdById,
      createdAt: existing.createdAt,
      skippedFieldsCount: skippedFields.length,
    });
    continue;
  }
  toUpdate.push({
    id: existing.id,
    landingDomain,
    isAutoParent,
    data: updateData,
    skippedFieldsCount: skippedFields.length,
    existingOfferName: existing.offerName,
    createdById: existing.createdById,
  });
}

// ─── In 3 bảng ─────────────────────────────────────────────────────────
console.log(`─── CREATE  (sẽ ${DRY_RUN ? 'KHÔNG' : ''} tạo mới ${toCreate.length} dự án) ──`);
if (toCreate.length > 0) {
  console.table(
    toCreate.slice(0, 20).map((p) => ({
      landingDomain: p.landingDomain,
      offerName: (p.offerName || '').slice(0, 24),
      projectCode: p.projectCode,
      niche: (p.niche || '').slice(0, 12),
      traffic: p.trafficMonthly,
      commPct: p.commissionPct,
      payoutModel: p.payoutModel,
      stage: p.stage,
      regStatus: p.regStatus,
      TC: `${p.tc1Nqc?'1':' '}${p.tc2Trend?'2':' '}${p.tc3Lifetime?'3':' '}${p.tc4Enterprise?'4':' '}`,
    })),
  );
  if (toCreate.length > 20) console.log(`  … (còn ${toCreate.length - 20} dòng nữa)`);
}
console.log('');

console.log(`─── UPDATE  (sẽ ${DRY_RUN ? 'KHÔNG' : ''} update ${toUpdate.length} hàng cha đã có) ──`);
if (toUpdate.length > 0) {
  console.table(toUpdate.slice(0, 20).map((u) => ({
    id: u.id,
    landingDomain: u.landingDomain,
    kind: u.isAutoParent ? 'AUTO_A2-1' : 'MANUAL-fill-null',
    existingOfferName: (u.existingOfferName || '').slice(0, 24),
    willWriteFields: Object.keys(u.data).length,
    skippedFields: u.skippedFieldsCount,
  })));
  if (toUpdate.length > 20) console.log(`  … (còn ${toUpdate.length - 20} dòng nữa)`);
}
console.log('');

console.log(`─── SKIPPED-MANUAL (hàng đã có giá trị tay, không đụng) ──`);
if (skippedManual.length > 0) {
  console.table(skippedManual.slice(0, 20).map((s) => ({
    id: s.id,
    landingDomain: s.landingDomain,
    kind: s.notesTag,
    existingOfferName: (s.existingOfferName || '').slice(0, 24),
    createdById: s.createdById,
    createdAt: s.createdAt?.toISOString?.().slice(0, 10),
    skippedFields: s.skippedFieldsCount,
  })));
  if (skippedManual.length > 20) console.log(`  … (còn ${skippedManual.length - 20} dòng nữa)`);
}
console.log('');

// ─── Apply ─────────────────────────────────────────────────────────────
if (APPLY) {
  let created = 0, updated = 0;
  for (const p of toCreate) {
    try {
      await prisma.affiliateOffer.create({ data: p });
      created++;
    } catch (e) {
      console.error(`  ✗ create failed for ${p.landingDomain}: ${e.message}`);
    }
  }
  for (const u of toUpdate) {
    try {
      await prisma.affiliateOffer.update({
        where: { id: u.id },
        data: u.data,
      });
      updated++;
    } catch (e) {
      console.error(`  ✗ update failed for id=${u.id} (${u.landingDomain}): ${e.message}`);
    }
  }
  console.log(`✅ đã tạo ${created} / ${toCreate.length} dự án · update ${updated} / ${toUpdate.length}.`);
} else {
  console.log('DRY-RUN — không ghi. Thêm --apply để commit.');
}

await prisma.$disconnect();
