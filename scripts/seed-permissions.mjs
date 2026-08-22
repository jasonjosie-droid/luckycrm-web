#!/usr/bin/env node
// §HF-GRANT-MODEL · V5 · SCRIPT SEED DỮ LIỆU MEMBERSHIP ĐANG CÓ (D183·D184·D140).
//
// Cho membership đã tồn tại mà CHƯA có hàng `Permission` (hoặc thiếu ô seed).
// MẶC ĐỊNH `--dry-run` — in bảng ai/vai/số ô seed sẽ ghi. Chỉ ghi thật khi
// có cờ `--execute` tường minh (khuôn `dedupe-billing-snapshots.mjs` D140).
//
// Idempotent bằng `createMany({ skipDuplicates: true })` — dựa
// `@@unique([workspaceId, userId, permKey])`. Chạy lại không nhân đôi.
// KHÔNG đè hàng `grantedBy` khác NULL: skipDuplicates trên KHOÁ (ws,user,key)
// ⇒ hàng cấp tay đã có với cùng permKey ⇒ SKIP, không ghi đè `grantedBy`.
//
// Nguồn dữ liệu SEED = `defaults.ts` — script parse SOURCE bằng regex
// (khuôn `tests/kt-k6b1-permissions.test.mjs`) rồi truyền vào `seed.mjs`
// hàm thuần. Không duplicate mảng (LUẬT MẸ chống drift): parse fail ⇒ throw
// ngay, không âm thầm chạy sai. Cùng dùng `seed.mjs` hàm thuần với 4 điểm
// gắn seed (RULE-3 · MỘT hàm MỘT chỗ).
//
// Chạy:
//   node scripts/seed-permissions.mjs                    # dry-run (mặc định)
//   node scripts/seed-permissions.mjs --execute          # ghi thật
//   node scripts/seed-permissions.mjs --limit-members 5  # (debug) N membership đầu

import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedPermissionsForRole } from '../src/lib/permissions/seed.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const args = process.argv.slice(2);
const execute = args.includes('--execute');
const limitIdx = args.indexOf('--limit-members');
const limitMembers = limitIdx >= 0 ? Number(args[limitIdx + 1] || 0) : 0;

const prisma = new PrismaClient();

// Parse SOURCE của defaults.ts + registry.ts để có dữ liệu SEED — không
// duplicate mảng inline (LUẬT MẸ · bản 2 luôn drift). Parse fail ⇒ throw,
// không âm thầm chạy sai.
function parseArrayLiteralBlock(src, headerRegex) {
  const m = src.match(headerRegex);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 1;
  let j = start;
  while (j < src.length && depth > 0) {
    const ch = src[j];
    if (ch === '[') depth++;
    else if (ch === ']') depth--;
    j++;
  }
  const body = src.slice(start, j - 1);
  return [...body.matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
}

function loadDefaultsFromSource() {
  const src = readFileSync(join(ROOT, 'src/lib/permissions/defaults.ts'), 'utf8');
  const parse = (name) => {
    const keys = parseArrayLiteralBlock(
      src,
      new RegExp(`${name}_DEFAULTS\\s*:\\s*readonly[^=]*=\\s*\\[`),
    );
    if (!keys) throw new Error(`Không parse được ${name}_DEFAULTS từ defaults.ts`);
    return keys;
  };
  return {
    STAFF: parse('STAFF'),
    LEADER: parse('LEADER'),
    FOUNDER: parse('FOUNDER'),
  };
}

function loadRegistryFromSource() {
  const src = readFileSync(join(ROOT, 'src/lib/permissions/registry.ts'), 'utf8');
  const parse = (name) => {
    const keys = parseArrayLiteralBlock(
      src,
      new RegExp(`export\\s+const\\s+${name}\\s*=\\s*\\[`),
    );
    if (!keys) throw new Error(`Không parse được ${name} từ registry.ts`);
    return keys;
  };
  return [
    ...parse('PERMISSIONS_METRICS'),
    ...parse('PERMISSIONS_TOOLS'),
    ...parse('PERMISSIONS_FEATURES'),
  ];
}

async function main() {
  console.log('');
  console.log('§HF-GRANT-MODEL · V5 · seed-permissions (D183·D184·D140)');
  console.log('Mode:', execute ? '🟥 EXECUTE (SẼ GHI THẬT)' : '🟢 dry-run (mặc định · không ghi)');
  console.log('');

  const roleDefaults = loadDefaultsFromSource();
  const permKeys = loadRegistryFromSource();
  console.log(`Registry: ${permKeys.length} permKey · Defaults: STAFF=${roleDefaults.STAFF.length} · LEADER=${roleDefaults.LEADER.length} · FOUNDER=${roleDefaults.FOUNDER.length}`);
  console.log('');

  const memberships = await prisma.membership.findMany({
    select: { userId: true, workspaceId: true, role: true },
    orderBy: [{ workspaceId: 'asc' }, { userId: 'asc' }],
    ...(limitMembers > 0 ? { take: limitMembers } : {}),
  });
  console.log(`Membership: ${memberships.length}${limitMembers > 0 ? ` (giới hạn ${limitMembers})` : ''}`);
  console.log('');

  console.log('userId'.padStart(8), 'wsId'.padStart(6), 'role'.padEnd(8), 'expected'.padStart(9), 'existing'.padStart(9), 'toInsert'.padStart(9));
  console.log('-'.repeat(8 + 1 + 6 + 1 + 8 + 1 + 9 + 1 + 9 + 1 + 9));

  let sumExpected = 0;
  let sumExisting = 0;
  let sumToInsert = 0;
  let sumInserted = 0;
  let sumSkippedRoles = 0;

  for (const m of memberships) {
    const expectedKeys = seedPermissionsForRole(m.role, roleDefaults, permKeys);
    if (expectedKeys.length === 0) {
      sumSkippedRoles++;
      continue;
    }
    const existing = await prisma.permission.findMany({
      where: { workspaceId: m.workspaceId, userId: m.userId, permKey: { in: [...expectedKeys] } },
      select: { permKey: true, grantedBy: true },
    });
    const existingKeys = new Set(existing.map((r) => r.permKey));
    const toInsert = expectedKeys.filter((k) => !existingKeys.has(k));

    sumExpected += expectedKeys.length;
    sumExisting += existing.length;
    sumToInsert += toInsert.length;

    console.log(
      String(m.userId).padStart(8),
      String(m.workspaceId).padStart(6),
      String(m.role).padEnd(8),
      String(expectedKeys.length).padStart(9),
      String(existing.length).padStart(9),
      String(toInsert.length).padStart(9),
    );

    if (execute && toInsert.length > 0) {
      // Idempotent + KHÔNG đè grantedBy khác NULL (skipDuplicates trên
      // KHOÁ (ws,user,permKey) — hàng cấp tay cùng permKey sẽ được SKIP).
      const result = await prisma.permission.createMany({
        data: toInsert.map((permKey) => ({
          workspaceId: m.workspaceId,
          userId: m.userId,
          permKey,
          grantedBy: null,
        })),
        skipDuplicates: true,
      });
      sumInserted += result.count;
    }
  }

  console.log('-'.repeat(8 + 1 + 6 + 1 + 8 + 1 + 9 + 1 + 9 + 1 + 9));
  console.log(
    'TỔNG'.padStart(8),
    ''.padStart(6),
    ''.padEnd(8),
    String(sumExpected).padStart(9),
    String(sumExisting).padStart(9),
    String(sumToInsert).padStart(9),
  );
  if (sumSkippedRoles > 0) {
    console.log('');
    console.log(`(${sumSkippedRoles} membership vai lạ hoặc STAFF-mà-rỗng — bỏ qua fail-safe)`);
  }

  console.log('');
  if (execute) {
    console.log(`🟥 ĐÃ GHI · Tổng hàng insert (skipDuplicates đã trừ hàng đã có): ${sumInserted}`);
  } else {
    console.log('🟢 Dry-run · KHÔNG đụng dữ liệu. Muốn ghi thật: chạy lại với --execute');
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
