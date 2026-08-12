// project-cockpit · A2-1 (2026-08-10) — DỰNG CÂY AffiliateOffer TỪ topAds
// ═══════════════════════════════════════════════════════════════════════════
// MỤC ĐÍCH:
//   Gom (domain, refCode) distinct từ `GoogleAdsAccount.topAds` của MỌI CID,
//   sau đó tạo tối thiểu bộ đôi cha/con AffiliateOffer để backfill-affiliate-
//   offer-id.mjs có thể resolve mà không còn `MISSING_PARENT_PROJECT`:
//
//     cha = (ws, landingDomain=domain, parentOfferId=NULL, refCode=NULL)
//     con = (ws, landingDomain=domain, refCode=refCode, parentOfferId=cha.id)
//
//   Cha tạo với offerName = domain (TẠM). Sheet nghiên cứu sẽ làm giàu metadata
//   sau (niche, traffic, commissionPct, …). ⚠️ Xem CẢNH BÁO ở cuối file.
//
// 🟥 NGƯỢC HƯỚNG CỜ VỚI backfill-refcode / backfill-affiliate-offer-id:
//   - 2 script kia mặc định GHI, `--dry-run` để không ghi.
//   - Script này (như import-research-sheet.mjs) mặc định DRY-RUN, `--apply`
//     mới ghi. Vì tạo CHA là hành động không tầm thường: đẻ hàng gốc cho cả
//     một dự án, sau này khó lùi. Cần thấy trước rồi mới ghi.
//
// 🟥 KHÔNG MIRROR — import từ scripts/lib/topads-ref.mjs (v3 · 10/08).
//   Cùng luật với recon + 2 backfill: 1 nguồn duy nhất
//   [[feedback_second_copy_always_drifts]].
//
// 🟥 GIỚI HẠN CỦA phép trích topAds:
//   `sync-upsert.ts:545` ghi `jsonStr(item.topAds, 20)` ⇒ CẮT 20 ad/CID.
//   ⇒ Cây dựng ở đây LÀ CẬN DƯỚI của (domain, refCode) hiện có trên hệ thống.
//   Một CID chạy 50 ad có refCode xuất hiện ở ad 25+ sẽ KHÔNG sinh child ở
//   lần chạy này — chờ topAds trôi thêm ở sync sau, hoặc chạy lại A2-1.
//
// CHẠY:
//   docker exec luckycrm_web node scripts/build-offer-tree-from-topads.mjs
//   docker exec luckycrm_web node scripts/build-offer-tree-from-topads.mjs --apply
//   (thêm --workspaceId=N để giới hạn 1 workspace; mặc định toàn bộ)
//
// ĐẦU RA: bảng TRƯỚC/SAU + danh sách cặp/domain sẽ tạo (dry-run) hoặc đã tạo.
// ═══════════════════════════════════════════════════════════════════════════

import { PrismaClient } from '@prisma/client';
import { extractPairsFromTopAds } from './lib/topads-ref.mjs';

const prisma = new PrismaClient();

// ─── Args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const DRY_RUN = !APPLY;
function argVal(name) {
  const p = args.find((a) => a.startsWith(`--${name}=`));
  return p ? p.slice(name.length + 3) : null;
}
const WORKSPACE_ID = argVal('workspaceId') ? parseInt(argVal('workspaceId'), 10) : null;

// IA/N1a (2026-08-12) — PARENT_NOTE gom về 1 nguồn cùng import-research-sheet
// (V3 SKIP→UPDATE dùng chính chuỗi này để phân biệt hàng A2-1 auto vs tay).
// Trước gộp: literal chép ở 2 nơi — feedback-second-copy-always-drifts.
import { PARENT_NOTE } from '../src/lib/offers/parent-note.mjs';

function pad(s, n) {
  const t = String(s ?? '');
  return t.length >= n ? t.slice(0, n) : t + ' '.repeat(n - t.length);
}

async function main() {
  console.log(`project-cockpit · A2-1 · dựng cây AffiliateOffer từ topAds  ${DRY_RUN ? '[DRY RUN]' : '[APPLY]'}`);
  if (WORKSPACE_ID != null) console.log(`  giới hạn workspaceId=${WORKSPACE_ID}`);
  else console.log(`  không giới hạn workspaceId (toàn bộ)`);
  console.log('');

  // ─── TRƯỚC ────────────────────────────────────────────────────────────
  const beforeParents = await prisma.affiliateOffer.count({
    where: {
      parentOfferId: null,
      ...(WORKSPACE_ID != null ? { workspaceId: WORKSPACE_ID } : {}),
    },
  });
  const beforeChildren = await prisma.affiliateOffer.count({
    where: {
      parentOfferId: { not: null },
      ...(WORKSPACE_ID != null ? { workspaceId: WORKSPACE_ID } : {}),
    },
  });
  console.log('─── TRƯỚC ───────────────────────────────');
  console.log(`  AffiliateOffer cha : ${beforeParents}`);
  console.log(`  AffiliateOffer con : ${beforeChildren}`);
  console.log('');

  // ─── Aggregate (workspaceId, domain, refCode) distinct từ MỌI CID ────
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      topAds: { not: null },
      ...(WORKSPACE_ID != null ? { workspaceId: WORKSPACE_ID } : {}),
    },
    select: { id: true, cid: true, workspaceId: true, topAds: true },
  });
  console.log(`Đọc ${accounts.length} CID có topAds NOT NULL.`);

  // triple set: "ws|domain|refCode"
  const tripleSet = new Map(); // key -> {ws, domain, refCode, cids: Set}
  // parent set: "ws|domain"
  const parentSet = new Map(); // key -> {ws, domain, cids: Set}

  for (const acc of accounts) {
    const { pairs } = extractPairsFromTopAds(acc.topAds);
    for (const p of pairs) {
      if (!p.domain) continue;
      const wsKey = acc.workspaceId ?? 'null';
      const pk = `${wsKey}|${p.domain}`;
      if (!parentSet.has(pk)) parentSet.set(pk, { ws: acc.workspaceId, domain: p.domain, cids: new Set() });
      parentSet.get(pk).cids.add(acc.cid);
      if (!p.refCode) continue;
      const tk = `${wsKey}|${p.domain}|${p.refCode}`;
      if (!tripleSet.has(tk)) tripleSet.set(tk, { ws: acc.workspaceId, domain: p.domain, refCode: p.refCode, cids: new Set() });
      tripleSet.get(tk).cids.add(acc.cid);
    }
  }

  console.log(`Aggregate xong:`);
  console.log(`  parent distinct (ws, domain)                 : ${parentSet.size}`);
  console.log(`  child  distinct (ws, domain, refCode)        : ${tripleSet.size}`);
  console.log('');

  // ─── Duyệt parent set: tạo cha nếu chưa có ────────────────────────────
  // Cha (partial unique): `(workspaceId, LOWER(landingDomain)) WHERE
  //   parentOfferId IS NULL AND landingDomain <> ''`
  // → dùng `equals + mode: 'insensitive'` để lookup, khớp luật partial.
  const willCreateParent = [];
  const parentExisted = [];
  // parentIdByKey: "ws|domain" -> AffiliateOffer.id (dùng khi resolve child)
  const parentIdByKey = new Map();

  for (const [key, info] of parentSet.entries()) {
    const existing = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId: info.ws,
        landingDomain: { equals: info.domain, mode: 'insensitive' },
        parentOfferId: null,
      },
      select: { id: true, offerName: true },
    });
    if (existing) {
      parentExisted.push({ key, ws: info.ws, domain: info.domain, existingId: existing.id, existingName: existing.offerName, cids: info.cids.size });
      parentIdByKey.set(key, existing.id);
    } else {
      willCreateParent.push({ key, ws: info.ws, domain: info.domain, cids: info.cids.size });
    }
  }

  // ─── In bảng cha ──────────────────────────────────────────────────────
  console.log('─── CHA (workspaceId, landingDomain) ────────');
  console.log(`  sẽ TẠO MỚI : ${willCreateParent.length}`);
  console.log(`  đã có      : ${parentExisted.length}`);
  if (willCreateParent.length > 0) {
    console.log('');
    console.log('  [TẠO MỚI]');
    console.log(`    ${pad('ws', 4)}${pad('domain', 34)}#CID`);
    for (const p of willCreateParent.slice(0, 30)) {
      console.log(`    ${pad(p.ws, 4)}${pad(p.domain, 34)}${p.cids}`);
    }
    if (willCreateParent.length > 30) console.log(`    … còn ${willCreateParent.length - 30} dòng`);
  }
  if (parentExisted.length > 0) {
    console.log('');
    console.log('  [ĐÃ CÓ — không đụng]');
    console.log(`    ${pad('ws', 4)}${pad('domain', 34)}${pad('offerName', 30)}id  #CID`);
    for (const p of parentExisted.slice(0, 20)) {
      console.log(`    ${pad(p.ws, 4)}${pad(p.domain, 34)}${pad((p.existingName || '').slice(0, 28), 30)}${pad(p.existingId, 4)}${p.cids}`);
    }
    if (parentExisted.length > 20) console.log(`    … còn ${parentExisted.length - 20} dòng`);
  }
  console.log('');

  // ─── Apply cha ────────────────────────────────────────────────────────
  let parentsCreated = 0;
  if (APPLY) {
    for (const p of willCreateParent) {
      try {
        const row = await prisma.affiliateOffer.create({
          data: {
            workspaceId: p.ws,
            offerName: p.domain,
            landingDomain: p.domain,
            refCode: null,
            parentOfferId: null,
            notes: PARENT_NOTE,
          },
          select: { id: true },
        });
        parentIdByKey.set(p.key, row.id);
        parentsCreated++;
      } catch (e) {
        console.error(`  ✗ create parent failed ws=${p.ws} domain=${p.domain}: ${e.message}`);
      }
    }
  }

  // ─── Duyệt triple set: tạo con nếu chưa có ────────────────────────────
  const willCreateChild = [];
  const childExisted = [];
  const childMissingParent = []; // dry-run: cha chưa tồn tại và chưa được tạo

  for (const [key, info] of tripleSet.entries()) {
    const pKey = `${info.ws ?? 'null'}|${info.domain}`;
    const parentId = parentIdByKey.get(pKey);

    const child = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId: info.ws,
        landingDomain: { equals: info.domain, mode: 'insensitive' },
        refCode: info.refCode,
        parentOfferId: { not: null },
      },
      select: { id: true },
    });

    if (child) {
      childExisted.push({ key, ws: info.ws, domain: info.domain, refCode: info.refCode, cids: info.cids.size });
      continue;
    }
    if (parentId == null) {
      // Xảy ra ở DRY-RUN cho những cha chưa tồn tại (sẽ tồn tại nếu chạy --apply).
      childMissingParent.push({ ws: info.ws, domain: info.domain, refCode: info.refCode, cids: info.cids.size });
      continue;
    }
    willCreateChild.push({ ws: info.ws, domain: info.domain, refCode: info.refCode, parentId, cids: info.cids.size });
  }

  // ─── In bảng con ──────────────────────────────────────────────────────
  console.log('─── CON (workspaceId, landingDomain, refCode) ────────');
  console.log(`  sẽ TẠO MỚI (cha đã/đang tồn tại)   : ${willCreateChild.length}`);
  console.log(`  đã có                              : ${childExisted.length}`);
  if (childMissingParent.length > 0) {
    console.log(`  🟨 dry-run · cha chưa tồn tại      : ${childMissingParent.length}  (chạy --apply sẽ đẻ cha rồi con)`);
  }
  if (willCreateChild.length > 0) {
    console.log('');
    console.log('  [TẠO MỚI]');
    console.log(`    ${pad('ws', 4)}${pad('domain', 34)}${pad('refCode', 30)}parentId  #CID`);
    for (const c of willCreateChild.slice(0, 40)) {
      console.log(`    ${pad(c.ws, 4)}${pad(c.domain, 34)}${pad(c.refCode, 30)}${pad(c.parentId, 8)}${c.cids}`);
    }
    if (willCreateChild.length > 40) console.log(`    … còn ${willCreateChild.length - 40} dòng`);
  }
  if (childMissingParent.length > 0) {
    console.log('');
    console.log('  [DRY-RUN · cha chưa tồn tại — --apply sẽ tự đẻ ở bước trên]');
    console.log(`    ${pad('ws', 4)}${pad('domain', 34)}${pad('refCode', 30)}#CID`);
    for (const c of childMissingParent.slice(0, 30)) {
      console.log(`    ${pad(c.ws, 4)}${pad(c.domain, 34)}${pad(c.refCode, 30)}${c.cids}`);
    }
    if (childMissingParent.length > 30) console.log(`    … còn ${childMissingParent.length - 30} dòng`);
  }
  console.log('');

  // ─── Apply con ────────────────────────────────────────────────────────
  let childrenCreated = 0;
  if (APPLY) {
    for (const c of willCreateChild) {
      try {
        await prisma.affiliateOffer.create({
          data: {
            workspaceId: c.ws,
            offerName: `${c.domain} · ${c.refCode}`,
            landingDomain: c.domain,
            refCode: c.refCode,
            parentOfferId: c.parentId,
            notes: PARENT_NOTE,
          },
        });
        childrenCreated++;
      } catch (e) {
        console.error(`  ✗ create child failed ws=${c.ws} domain=${c.domain} ref=${c.refCode}: ${e.message}`);
      }
    }
  }

  // ─── SAU ──────────────────────────────────────────────────────────────
  const afterParents = await prisma.affiliateOffer.count({
    where: {
      parentOfferId: null,
      ...(WORKSPACE_ID != null ? { workspaceId: WORKSPACE_ID } : {}),
    },
  });
  const afterChildren = await prisma.affiliateOffer.count({
    where: {
      parentOfferId: { not: null },
      ...(WORKSPACE_ID != null ? { workspaceId: WORKSPACE_ID } : {}),
    },
  });
  console.log('─── SAU ─────────────────────────────────');
  console.log(`  AffiliateOffer cha : ${afterParents}  (Δ ${afterParents - beforeParents})`);
  console.log(`  AffiliateOffer con : ${afterChildren}  (Δ ${afterChildren - beforeChildren})`);
  console.log('');
  console.log('─── SUMMARY ─────────────────────────────');
  console.log(`  cha CREATE ${APPLY ? '(đã ghi)' : '(sẽ ghi khi --apply)'} : ${APPLY ? parentsCreated : willCreateParent.length}`);
  console.log(`  con CREATE ${APPLY ? '(đã ghi)' : '(sẽ ghi khi --apply)'} : ${APPLY ? childrenCreated : willCreateChild.length + childMissingParent.length}`);
  console.log(`  cha đã có (không đụng)                       : ${parentExisted.length}`);
  console.log(`  con đã có (không đụng)                       : ${childExisted.length}`);
  console.log('');

  if (DRY_RUN) {
    console.log('DRY-RUN — chưa ghi gì. Thêm --apply để commit.');
  } else {
    console.log('✅ Đã ghi xong. Bước tiếp: `node scripts/backfill-affiliate-offer-id.mjs --dry-run`');
    console.log('   để nhìn MISSING_PARENT_PROJECT xuống 0 trước khi chạy live.');
  }

  // ─── CẢNH BÁO PHỐI HỢP · §6 báo cáo ───────────────────────────────────
  console.log('');
  console.log('─── ⚠️ HỆ QUẢ PHỐI HỢP · scripts/import-research-sheet.mjs ─────');
  console.log('  A2-1 tạo hàng CHA với offerName = domain (tạm). Bản import');
  console.log('  hiện tại SKIP nếu (workspaceId, landingDomain) đã có hàng cha');
  console.log('  ⇒ sheet sẽ KHÔNG bao giờ ghi được metadata (niche, traffic,');
  console.log('  commissionPct, payoutTerms, …) vào các dự án A2-1 vừa đẻ.');
  console.log('  ⇒ VÒNG RIÊNG (không làm ở đây): đổi hành vi import từ');
  console.log('    "SKIP" → "UPDATE metadata cho hàng cha đã có" — chỉ update');
  console.log('    khi hàng cha đang mang notes = PARENT_NOTE (hoặc cột');
  console.log('    metadata rỗng), để không đè lên sheet cũ đã điền.');
  console.log('');
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('BUILD-OFFER-TREE FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
