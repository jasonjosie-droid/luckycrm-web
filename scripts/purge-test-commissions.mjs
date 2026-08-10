// project-cockpit khối R · R0 (2026-08-10)
//
// XOÁ 8 dòng CommissionEntry nhập thử (Jason xác nhận 2026-08-10):
//   currency='USD' · entryDate ∈ {2026-07-28, 2026-07-29} · gross tổng $40,028
// Không phải hoa hồng thật — form nhập chưa giống CK Team (3).xlsx, sẽ làm UI sau.
//
// 🟥 VÌ SAO đây là BƯỚC 0 (trước R2):
//   R2 mở cửa sổ rollup ra ngoài mặc định 7 ngày để phủ 29/07→02/08.
//   Cửa sổ 7 ngày HIỆN TẠI (03/08→10/08) không chạm 28-29/07 nên 8 dòng thử
//   này chưa gây hại. Ngay khi R2 kéo cửa sổ lùi, chúng sẽ vào tầm và đẻ ra
//   $40,028 lãi giả trên W8 (Monthly P&L).
//
// Cơ chế an toàn:
//   1. DRY-RUN mặc định — không cờ = chỉ in bảng PREVIEW.
//   2. Assert bất biến: đúng 8 dòng, đúng sum $40,028.00. Không khớp ⇒ exit 2,
//      không xoá gì. Người vận hành phải xem lại đầu vào trước.
//   3. --apply mới xoá thật. Dùng Prisma (KHÔNG SQL trần — cần dấu vết + Prisma
//      auto-log query cho audit).
//
// Usage:
//   docker exec luckycrm_web node scripts/purge-test-commissions.mjs
//   docker exec luckycrm_web node scripts/purge-test-commissions.mjs --apply

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const TARGET_DATES = ['2026-07-28', '2026-07-29'];
const TARGET_CURRENCY = 'USD';
const EXPECTED_COUNT = 8;
const EXPECTED_SUM = 40028; // USD, gross

const APPLY = process.argv.includes('--apply');

function pad(s, n) {
  const t = String(s ?? '');
  return t.length >= n ? t.slice(0, n) : t + ' '.repeat(n - t.length);
}

function padR(s, n) {
  const t = String(s ?? '');
  return t.length >= n ? t.slice(0, n) : ' '.repeat(n - t.length) + t;
}

async function main() {
  console.log('project-cockpit R · R0 · purge test CommissionEntry');
  console.log(APPLY ? '[MODE: --apply — XOÁ THẬT]' : '[MODE: dry-run — CHỈ IN, KHÔNG XOÁ]');
  console.log('');

  const rows = await prisma.commissionEntry.findMany({
    where: {
      currency: TARGET_CURRENCY,
      entryDate: { in: TARGET_DATES },
    },
    select: {
      id: true, entryDate: true, currency: true, grossAmount: true,
      status: true, affiliateOfferId: true, matchedCid: true,
      importSource: true, importBatchId: true, notes: true, createdAt: true,
    },
    orderBy: { id: 'asc' },
  });

  console.log('─── Filter ──────────────────────────────────────');
  console.log(`  currency  : ${TARGET_CURRENCY}`);
  console.log(`  entryDate : ${TARGET_DATES.join(', ')}`);
  console.log('');

  console.log(`─── PREVIEW (${rows.length} row) ────────────────────`);
  console.log(
    `  ${pad('id', 6)}  ${pad('entryDate', 10)}  ${pad('cur', 4)}  ` +
    `${padR('gross', 14)}  ${pad('status', 10)}  ${pad('offerId', 8)}  ` +
    `${pad('cid', 14)}  ${pad('importSource', 14)}  ${pad('notes', 30)}`,
  );
  let sum = 0;
  for (const r of rows) {
    const g = Number(r.grossAmount);
    sum += g;
    console.log(
      `  ${padR(r.id, 6)}  ${pad(r.entryDate, 10)}  ${pad(r.currency, 4)}  ` +
      `${padR(g.toFixed(2), 14)}  ${pad(r.status ?? '', 10)}  ${pad(r.affiliateOfferId, 8)}  ` +
      `${pad(r.matchedCid ?? '', 14)}  ${pad(r.importSource ?? '', 14)}  ${pad(r.notes ?? '', 30)}`,
    );
  }
  console.log(`  ${'─'.repeat(6)}  ${'─'.repeat(10)}  ${'─'.repeat(4)}  ${'─'.repeat(14)}`);
  console.log(`  ${pad('', 6)}  ${pad('', 10)}  ${pad('SUM', 4)}  ${padR(sum.toFixed(2), 14)}`);
  console.log('');

  console.log('─── Bất biến ────────────────────────────────────');
  console.log(`  count kỳ vọng : ${EXPECTED_COUNT}   thực tế : ${rows.length}   ${rows.length === EXPECTED_COUNT ? 'OK' : 'LỆCH'}`);
  console.log(`  sum   kỳ vọng : ${EXPECTED_SUM.toFixed(2)}   thực tế : ${sum.toFixed(2)}   ${Math.abs(sum - EXPECTED_SUM) < 0.01 ? 'OK' : 'LỆCH'}`);
  console.log('');

  if (rows.length !== EXPECTED_COUNT || Math.abs(sum - EXPECTED_SUM) >= 0.01) {
    console.log('🟥 KHÔNG khớp bất biến — DỪNG (không xoá).');
    console.log('   Có thể dữ liệu đã đổi so với thời điểm plan viết (2026-08-10).');
    console.log('   Đọc lại bảng PREVIEW, tra với Jason trước khi cưỡng chế.');
    process.exitCode = 2;
    return;
  }

  if (!APPLY) {
    console.log('─── Dry-run — chưa xoá ───');
    console.log('  Chạy lại kèm --apply để xoá thật.');
    console.log(`  Lệnh: docker exec luckycrm_web node scripts/purge-test-commissions.mjs --apply`);
    return;
  }

  const ids = rows.map((r) => r.id);
  const del = await prisma.commissionEntry.deleteMany({ where: { id: { in: ids } } });
  console.log(`─── Đã xoá ───`);
  console.log(`  deleteMany count : ${del.count}`);
  if (del.count !== EXPECTED_COUNT) {
    console.log(`  🟥 Xoá lệch! Kỳ vọng ${EXPECTED_COUNT}, thực xoá ${del.count}`);
    process.exitCode = 3;
  }
}

main()
  .catch((err) => {
    console.error('LỖI:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
