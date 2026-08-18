#!/usr/bin/env node
// HF-SNAPSHOT-DEDUPE · D140 · D141 (Jason chốt 18/08 · L77).
//
// Script dọn 950k dòng rác trong BillingSnapshot bằng LUẬT GIỮ (D140 luật 2+4 ·
// D141 việc 3). MẶC ĐỊNH `--dry-run` — in bảng số per CID để Jason nhìn TRƯỚC
// khi xoá thật. Xoá 950k dòng trong migration tự-chạy lúc Deploy là CẤM (D141);
// công cụ đo là script chạy tay, không migration.
//
// LUẬT GIỮ (chép từ dedupe.mjs · `chooseSnapshotsToKeep`):
//   (a) dòng ĐẦU per CID — không có "trước" để so
//   (b) dòng có business values ≠ dòng liền trước (theo capturedAt ASC)
//   (c) dòng CUỐI mỗi tháng — mốc pickLatestBefore của K5b/K8a/K10 (sai luật
//       này là hỏng mô hình tiền)
//   (d) dòng MỚI NHẤT per CID
//
// D79: chưa golive ⇒ được phép xoá; nhưng mốc kỳ là thứ K9a SẮP đọc ⇒ sai
// luật giữ là hỏng mô hình tiền, không hồi lại được. In số cho Jason xem
// trước, sau đó Jason bật `--execute`.
//
// Chạy:
//   node scripts/dedupe-billing-snapshots.mjs                 # dry-run (mặc định)
//   node scripts/dedupe-billing-snapshots.mjs --execute       # xoá thật
//   node scripts/dedupe-billing-snapshots.mjs --limit-cids 5  # (debug) chỉ N CID đầu

import { PrismaClient } from '@prisma/client';
import { chooseSnapshotsToKeep, isMoneyBearing } from '../src/lib/billing-snapshot/dedupe.mjs';

const args = process.argv.slice(2);
const execute = args.includes('--execute');
const limitCidsIdx = args.indexOf('--limit-cids');
const limitCids = limitCidsIdx >= 0 ? Number(args[limitCidsIdx + 1] || 0) : 0;

const prisma = new PrismaClient();

async function main() {
  console.log('');
  console.log('HF-SNAPSHOT-DEDUPE · D140·D141·D145 (18/08 · L77+L88)');
  console.log('Mode:', execute ? '🟥 EXECUTE (SẼ XOÁ THẬT)' : '🟢 dry-run (mặc định · không xoá)');
  console.log('');

  const accounts = await prisma.googleAdsAccount.findMany({
    select: { id: true, cid: true },
    orderBy: { id: 'asc' },
    ...(limitCids > 0 ? { take: limitCids } : {}),
  });
  console.log(`Số CID: ${accounts.length}${limitCids > 0 ? ` (giới hạn ${limitCids})` : ''}`);
  console.log('');

  // Header bảng
  console.log('CID'.padEnd(16), 'Total'.padStart(10), 'Keep'.padStart(10), 'Delete'.padStart(10), 'Del%'.padStart(8));
  console.log('-'.repeat(16 + 4 + 10 + 10 + 10 + 8));

  let sumTotal = 0;
  let sumKeep = 0;
  let sumDelete = 0;
  let sumEmptyCids = 0;
  // D145 · ba con số Jason cần thấy TRƯỚC khi bấm --execute:
  // ① dòng mang tiền bị XOÁ (phải = 0) — nếu ≠ 0 thì script CHẶN --execute
  // ② số mốc cuối-tháng trong tập GIỮ vs số cặp (CID × tháng) có dữ liệu (phải bằng nhau)
  // ③ số CID có tập GIỮ = 0 (phải = 0 — không CID nào bị dọn sạch)
  let sumMoneyBearingDeleted = 0;
  let sumMonthEndpointsKept = 0;
  let sumMonthPairsInData = 0;
  let sumZeroKeepCids = 0;

  for (const acc of accounts) {
    const rows = await prisma.billingSnapshot.findMany({
      where: { accountId: acc.id },
      orderBy: { capturedAt: 'asc' },
      select: {
        id: true, capturedAt: true,
        balanceAmount: true, currentThresholdAmount: true, hiddenLimitAmount: true,
        totalSpendAmount: true, netCost: true, paymentsTotal: true,
        paymentMethodType: true, paymentMethodLast4: true, paymentStatus: true, billingDate: true,
        // D145 · cột `period-diff` — dùng để kiểm "dòng mang tiền", KHÔNG để so dedupe.
        netCostUsd: true, paymentsTotalUsd: true,
      },
    });
    if (rows.length === 0) { sumEmptyCids++; continue; }
    const keepIds = chooseSnapshotsToKeep(rows);
    const total = rows.length;
    const keep = keepIds.size;
    const del = total - keep;
    sumTotal += total; sumKeep += keep; sumDelete += del;

    // D145 · đếm 3 con số per CID
    // ① dòng mang tiền bị XOÁ (kỳ vọng = 0 sau vế (e) chooseSnapshotsToKeep)
    for (const r of rows) {
      if (!keepIds.has(r.id) && isMoneyBearing(r)) sumMoneyBearingDeleted++;
    }
    // ② mốc cuối-tháng đã giữ vs số cặp (CID × tháng) có dữ liệu
    const monthsInData = new Set();
    for (const r of rows) {
      const d = r.capturedAt instanceof Date ? r.capturedAt : new Date(r.capturedAt);
      monthsInData.add(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    }
    sumMonthPairsInData += monthsInData.size;
    const monthsInKept = new Set();
    for (const r of rows) {
      if (!keepIds.has(r.id)) continue;
      const d = r.capturedAt instanceof Date ? r.capturedAt : new Date(r.capturedAt);
      monthsInKept.add(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    }
    sumMonthEndpointsKept += monthsInKept.size;
    // ③ CID có tập GIỮ = 0 (kỳ vọng = 0 — vế (a)+(d) đảm bảo ≥1)
    if (keep === 0) sumZeroKeepCids++;

    const pct = total > 0 ? ((del / total) * 100).toFixed(1) : '0.0';
    console.log(
      String(acc.cid).padEnd(16),
      String(total).padStart(10),
      String(keep).padStart(10),
      String(del).padStart(10),
      (pct + '%').padStart(8),
    );
  }

  console.log('-'.repeat(16 + 4 + 10 + 10 + 10 + 8));
  const pctAll = sumTotal > 0 ? ((sumDelete / sumTotal) * 100).toFixed(1) : '0.0';
  console.log(
    'TỔNG'.padEnd(16),
    String(sumTotal).padStart(10),
    String(sumKeep).padStart(10),
    String(sumDelete).padStart(10),
    (pctAll + '%').padStart(8),
  );
  if (sumEmptyCids > 0) {
    console.log('');
    console.log(`(${sumEmptyCids} CID không có snapshot nào — bỏ qua)`);
  }

  // D145 · ba con số Jason cần thấy TRƯỚC --execute
  console.log('');
  console.log('=== KIỂM D145 ===');
  console.log(`① Dòng MANG TIỀN (netCostUsd/paymentsTotalUsd non-null) bị XOÁ: ${sumMoneyBearingDeleted}   [kỳ vọng = 0]`);
  console.log(`② Mốc cuối-tháng đã GIỮ: ${sumMonthEndpointsKept} · số cặp (CID×tháng) có dữ liệu: ${sumMonthPairsInData}   [kỳ vọng bằng nhau]`);
  console.log(`③ CID có tập GIỮ = 0: ${sumZeroKeepCids}   [kỳ vọng = 0]`);
  console.log('');

  // 🟥 D145 · TỰ CHẶN --execute nếu dòng-mang-tiền-bị-xoá ≠ 0
  // Người vận hành KHÔNG phải là người canh — cái đếm PHẢI tự canh.
  // Chạy sau khi in bảng để Jason vẫn thấy con số.
  if (execute && sumMoneyBearingDeleted > 0) {
    console.log(`🟥 CHẶN --execute · ${sumMoneyBearingDeleted} dòng mang tiền sẽ bị xoá.`);
    console.log('   Luật GIỮ vế (e) đã hỏng · CẤM xoá cho tới khi số này = 0.');
    console.log('   (D145 · vế "dòng mang tiền ⇒ giữ vô điều kiện" phải sống trước --execute.)');
    process.exit(2);
  }

  // Chỉ xoá thật SAU khi qua chốt D145 · lặp lại lần thứ hai để chunk delete.
  if (execute) {
    // Xây map deleteIds per CID (đọc lại vì đã in bảng — chỉ tốn RAM, không DB)
    let deletedTotal = 0;
    for (const acc of accounts) {
      const rows = await prisma.billingSnapshot.findMany({
        where: { accountId: acc.id },
        orderBy: { capturedAt: 'asc' },
        select: {
          id: true, capturedAt: true,
          balanceAmount: true, currentThresholdAmount: true, hiddenLimitAmount: true,
          totalSpendAmount: true, netCost: true, paymentsTotal: true,
          paymentMethodType: true, paymentMethodLast4: true, paymentStatus: true, billingDate: true,
          netCostUsd: true, paymentsTotalUsd: true,
        },
      });
      if (rows.length === 0) continue;
      const keepIds = chooseSnapshotsToKeep(rows);
      const deleteIds = rows.filter((r) => !keepIds.has(r.id)).map((r) => r.id);
      for (let i = 0; i < deleteIds.length; i += 1000) {
        const chunk = deleteIds.slice(i, i + 1000);
        const res = await prisma.billingSnapshot.deleteMany({ where: { id: { in: chunk } } });
        deletedTotal += res.count;
      }
    }
    console.log('🟥 ĐÃ XOÁ · Tổng dòng bị xoá:', deletedTotal);
  } else {
    console.log('🟢 Dry-run · KHÔNG đụng dữ liệu. Muốn xoá thật: chạy lại với --execute');
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
