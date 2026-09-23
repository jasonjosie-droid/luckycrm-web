// K7a-v2 · V8 · GUARD LỐI VÀO — luật 11 (lần thứ BA cùng một lỗi ⇒ cơ chế).
//
// Ca gốc lặp lại: nút Fund ẩn với FOUNDER · JOB_TITLE không ai đọc · 2 màn
// (/settings/account-types, /settings/currencies) không có lối vào nào.
// Guard đọc source THẬT, tuyệt đối (không so HEAD~ · luật 8c) — mọi commit sau
// đều phải chứng minh route mới có lối vào.
//
// KHẲNG ĐỊNH DƯƠNG:
//   Mọi src/app/(dash)/settings/<slug>/page.tsx phải xuất hiện dưới dạng href
//   trong nav-data.ts hoặc trong GROUPS của settings/page.tsx.
//
// WHITELIST ĐẢO CHIỀU: (rỗng · D468 · Block 2b) — /settings/identity-reveal
//   TRƯỚC là hidden slug của Mastermind (D46) không lối vào; NAY là entry
//   elevated-mode (founderOnly) CÓ nav (D468 · Task C). Mọi route settings phải
//   reachable. Ai muốn ẩn lại một route thì thêm vào whitelist kèm lý do.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

console.log('\n▶ K7a-v2 · V8 · settings routes phải có lối vào');

const CWD = process.cwd();
const SETTINGS_DIR = resolve(CWD, 'src/app/(dash)/settings');
const NAV_DATA = readFileSync(resolve(CWD, 'src/components/shell/nav-data.ts'), 'utf8');
const SETTINGS_PAGE = readFileSync(resolve(CWD, 'src/app/(dash)/settings/page.tsx'), 'utf8');

// WHITELIST — mỗi mục phải có comment lý do; đóng, không mở rộng thầm lặng.
const HIDDEN_WHITELIST = /** @type {ReadonlyArray<{ href: string; reason: string }>} */ (Object.freeze([]));

// 1) Liệt kê mọi <slug>/page.tsx dưới settings/ (bỏ page.tsx gốc — chính nó là hub)
const slugs = [];
for (const name of readdirSync(SETTINGS_DIR)) {
  const abs = join(SETTINGS_DIR, name);
  const st = statSync(abs);
  if (!st.isDirectory()) continue;
  try {
    if (statSync(join(abs, 'page.tsx')).isFile()) {
      slugs.push(`/settings/${name}`);
    }
  } catch { /* no page.tsx in this subdir */ }
}
slugs.sort();
okLog(`đo được ${slugs.length} route dưới settings/ (${slugs.join(', ')})`);

// 2) Kiểm khẳng định dương + đảo chiều
for (const href of slugs) {
  const inNav = NAV_DATA.includes(`'${href}'`) || NAV_DATA.includes(`"${href}"`);
  const inHub = SETTINGS_PAGE.includes(`'${href}'`) || SETTINGS_PAGE.includes(`"${href}"`);
  const whitelist = HIDDEN_WHITELIST.find((w) => w.href === href);
  const reachable = inNav || inHub;

  if (whitelist) {
    // Đảo chiều: KHÔNG được có lối vào nào.
    if (reachable) {
      badLog(`WHITELIST vi phạm: ${href} có lối vào (${inNav ? 'nav-data.ts ' : ''}${inHub ? 'settings/page.tsx' : ''}). Lý do phải giữ ẩn: ${whitelist.reason}`);
    } else {
      okLog(`${href} · WHITELIST · không lối vào (đúng): ${whitelist.reason}`);
    }
  } else {
    if (!reachable) {
      badLog(`${href} KHÔNG có lối vào — thêm vào nav-data.ts hoặc GROUPS của settings/page.tsx (V8 · luật 11)`);
    } else {
      okLog(`${href} · reachable qua ${[inNav && 'nav', inHub && 'settings-hub'].filter(Boolean).join(' + ')}`);
    }
  }
}

console.log(`\n▶ ${pass} pass · ${fail} fail`);
