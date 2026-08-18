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
import { chooseSnapshotsToKeep } from '../src/lib/billing-snapshot/dedupe.mjs';

const args = process.argv.slice(2);
const execute = args.includes('--execute');
const limitCidsIdx = args.indexOf('--limit-cids');
const limitCids = limitCidsIdx >= 0 ? Number(args[limitCidsIdx + 1] || 0) : 0;

const prisma = new PrismaClient();

async function main() {
  console.log('');
  console.log('HF-SNAPSHOT-DEDUPE · D140·D141 (18/08 · L77)');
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

  for (const acc of accounts) {
    const rows = await prisma.billingSnapshot.findMany({
      where: { accountId: acc.id },
      orderBy: { capturedAt: 'asc' },
      select: {
        id: true, capturedAt: true,
        balanceAmount: true, currentThresholdAmount: true, hiddenLimitAmount: true,
        totalSpendAmount: true, netCost: true, paymentsTotal: true,
        paymentMethodType: true, paymentMethodLast4: true, paymentStatus: true, billingDate: true,
      },
    });
    if (rows.length === 0) { sumEmptyCids++; continue; }
    const keepIds = chooseSnapshotsToKeep(rows);
    const total = rows.length;
    const keep = keepIds.size;
    const del = total - keep;
    sumTotal += total; sumKeep += keep; sumDelete += del;
    const pct = total > 0 ? ((del / total) * 100).toFixed(1) : '0.0';
    console.log(
      String(acc.cid).padEnd(16),
      String(total).padStart(10),
      String(keep).padStart(10),
      String(del).padStart(10),
      (pct + '%').padStart(8),
    );

    if (execute && del > 0) {
      const deleteIds = rows.filter((r) => !keepIds.has(r.id)).map((r) => r.id);
      // Chunk 1000 để an toàn với query length
      for (let i = 0; i < deleteIds.length; i += 1000) {
        const chunk = deleteIds.slice(i, i + 1000);
        await prisma.billingSnapshot.deleteMany({ where: { id: { in: chunk } } });
      }
    }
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
  console.log('');
  if (!execute) {
    console.log('🟢 Dry-run · KHÔNG đụng dữ liệu. Muốn xoá thật: chạy lại với --execute');
  } else {
    console.log('🟥 ĐÃ XOÁ · Tổng dòng bị xoá:', sumDelete);
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
