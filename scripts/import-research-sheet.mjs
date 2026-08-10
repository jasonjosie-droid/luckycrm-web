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
const preview = [];
const skipped = [];

for (const r of dataRows) {
  const landingDomain = normDomain(r.E);
  const offerName = r.D ? String(r.D).trim() : null;
  if (!landingDomain && !offerName) continue;

  // Chống trùng dự án theo (workspaceId, landingDomain) — check ở hàng cha.
  const existing = landingDomain
    ? await prisma.affiliateOffer.findFirst({
        where: {
          workspaceId: WORKSPACE_ID,
          landingDomain,
          parentOfferId: null,
        },
        select: { id: true, offerName: true, createdById: true, createdAt: true },
      })
    : null;

  const parsed = {
    workspaceId: WORKSPACE_ID,
    offerName: offerName ?? '(chưa đặt tên)',
    landingDomain: landingDomain ?? '',
    searchedAt:     parseSearchedAt(r.B),
    projectCode:    r.C ? String(r.C).trim().slice(0, 8) : null,
    niche:          r.F ? String(r.F).trim().slice(0, 64) : null,
    trafficMonthly: parseTraffic(r.G),
    commissionPct:  parseCommissionPct(r.H),
    minPay:         parseDecimal(r.I),
    payoutModel:    parsePayoutModel(r.J) ?? undefined, // undefined = giữ default CPA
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

  if (existing) {
    skipped.push({
      landingDomain,
      offerName: existing.offerName,
      existingId: existing.id,
      createdById: existing.createdById,
      createdAt: existing.createdAt,
    });
    continue;
  }
  preview.push(parsed);
}

// ─── In bảng preview ───────────────────────────────────────────────────
console.log(`─── PREVIEW (sẽ ${DRY_RUN ? 'KHÔNG' : ''} tạo mới ${preview.length} dự án) ──`);
if (preview.length > 0) {
  console.table(
    preview.slice(0, 20).map((p) => ({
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
  if (preview.length > 20) console.log(`  … (còn ${preview.length - 20} dòng nữa)`);
}
console.log('');
console.log(`─── SKIPPED (đã tồn tại theo workspaceId + landingDomain) ──`);
if (skipped.length > 0) {
  console.table(skipped.slice(0, 20).map((s) => ({
    landingDomain: s.landingDomain,
    existingOfferName: (s.offerName || '').slice(0, 24),
    existingId: s.existingId,
    createdById: s.createdById,
    createdAt: s.createdAt?.toISOString?.().slice(0, 10),
  })));
  if (skipped.length > 20) console.log(`  … (còn ${skipped.length - 20} dòng nữa)`);
}
console.log('');

// ─── Apply ─────────────────────────────────────────────────────────────
if (APPLY && preview.length > 0) {
  let created = 0;
  for (const p of preview) {
    try {
      await prisma.affiliateOffer.create({ data: p });
      created++;
    } catch (e) {
      console.error(`  ✗ create failed for ${p.landingDomain}: ${e.message}`);
    }
  }
  console.log(`✅ đã tạo ${created} / ${preview.length} dự án.`);
} else if (APPLY) {
  console.log('Không có dòng nào để ghi.');
} else {
  console.log('DRY-RUN — không ghi. Thêm --apply để commit.');
}

await prisma.$disconnect();
