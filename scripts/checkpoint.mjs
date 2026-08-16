#!/usr/bin/env node
// K7d-FIX-1 (2026-08-17 · luật 11 — lần thứ HAI checkpoint bị gõ sai).
//
// Ca gốc (lần 1 · K7b-FIX-1): worker chỉ chạy 2/4 đường GỐC RỄ, bỏ
// `prisma/schema.prisma` khỏi lệnh rồi báo "0 delta". Master viết trong
// FIX-1: *"checkpoint sinh ra để KHAI BÁO, không phải để cắt cho ra số
// đẹp. Lệnh đủ: git diff --stat HEAD~1..HEAD -- src/app/api/lpp/
// src/lib/analytics/ src/lib/access.ts prisma/schema.prisma"*.
//
// Lần thứ 2 (K7d, tôi): dùng `src/lib/lpp/` (path không tồn tại) thay
// vì `src/lib/payroll.ts`/`src/app/api/payroll`/`src/app/(dash)/payroll`
// khi khai deny-list. Cùng lớp lỗi (gõ sai lệnh checkpoint).
//
// Theo luật 11 (feedback_rule_violated_twice_becomes_a_guard): luật bị
// vi phạm lần thứ 2 ⇒ chuyển thành CƠ CHẾ (script), cấm nhắc lại.
//
// Script này CHỈ KHAI BÁO — in diff của GỐC RỄ 4 đường + deny-list
// RULE-1 payroll paths. Không tự bail (một số khối có D-decision cho
// chạm access.ts / prisma; script không đủ context để phán). Nhiệm vụ:
// đảm bảo lệnh CHẠY ĐỦ ĐƯỜNG, số về đúng, không cắt xén.
//
// Usage:
//   npm run checkpoint            (diff HEAD~1..HEAD — mặc định cho ship)
//   npm run checkpoint -- <BASE>  (VD npm run checkpoint -- f6d28df)
//   npm run checkpoint -- <BASE> <HEAD>

import { execSync } from 'node:child_process';

const BASE = process.argv[2] || 'HEAD~1';
const HEAD = process.argv[3] || 'HEAD';

// GỐC RỄ 4 đường — nguồn: feedback_ia_v2_cook_consistency_method + PLAN §2
// RULE-0. Ai đụng phải có D-decision cho phép (VD D110b cho access.ts).
const ROOTS = [
  'src/app/api/lpp/',
  'src/lib/analytics/',
  'src/lib/access.ts',
  'prisma/schema.prisma',
];

// Deny-list RULE-1 (PLAN §2) trong repo lucky-crm này. LPP
// `account-list.js`/`rpc-client.js`/`direct-rpc.js`/`accounts-ui.js` nằm
// ở sibling repo `lucky-player-ext`, không có trong deny-list của repo này.
// `payroll.*` là glob extension của cùng tên gốc — hôm nay chỉ có .ts, mai
// nếu ai đẻ .mjs/.d.ts cùng tên vẫn thuộc deny.
const DENY = [
  'src/lib/payroll.ts',
  'src/lib/payroll.mjs',
  'src/lib/payroll.d.ts',
  'src/lib/payroll.d.mts',
  'src/app/api/payroll',
  'src/app/(dash)/payroll',
];

function dumpGroup(label, paths) {
  console.log(`\n▶ ${label} (${BASE}..${HEAD})`);
  const args = paths.map((p) => JSON.stringify(p)).join(' ');
  let out = '';
  try {
    out = execSync(`git diff --stat ${BASE}..${HEAD} -- ${args}`, {
      encoding: 'utf8',
    }).trim();
  } catch (err) {
    console.error(`  ✗ git diff lỗi: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  if (!out) {
    console.log('  (0 delta)');
    return;
  }
  console.log(out.split('\n').map((l) => '  ' + l).join('\n'));
}

console.log('═══ CHECKPOINT · GỐC RỄ + DENY-LIST ═══');
console.log(`base=${BASE}  head=${HEAD}`);
dumpGroup('🌱 GỐC RỄ 4 đường (RULE-0 · analytics/access/lpp/prisma)', ROOTS);
dumpGroup('🚫 DENY-LIST (RULE-1 · payroll paths trong lucky-crm)', DENY);
console.log('');
console.log('LƯU Ý:');
console.log('  - GỐC RỄ có delta ⇒ phải có D-decision cho phép (VD D110b access.ts).');
console.log('  - DENY-LIST có delta ⇒ BLOCK, hỏi MASTER (không có ngoại lệ trong RULE-1).');
console.log('  - Copy nguyên output vào ⑤+⑥ ship report — CẤM cắt đường để "số đẹp".');
