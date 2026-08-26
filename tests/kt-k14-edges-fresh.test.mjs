// §K14-EVIDENCE V4 · guard fresh — sổ phán K14_EDGES_{a,b,c}.ndjson không được trôi.
//
// 🟥 VÌ SAO CÓ GUARD NÀY:
// Cùng bệnh mà `pandora-atlas-fresh.test.mjs` đã diệt cho atlas: "một dòng
// luật" (§0.2 8b: đổi/thêm/xoá route ⇒ chạy lại pandora:atlas) trôi 11 commit
// im lặng — vì không ai kiểm. §K14-EVIDENCE mở ra vì sổ phán K14_EDGES_*
// đóng băng bằng tay, mã trôi qua nhiều khối, evidence trỏ sai chỗ (382+423+
// 389 = 1194 dòng, 408 trôi ~34% tại HEAD `dcf4bdd`). Sinh lại được ⇒ evidence
// tự đúng theo cấu tạo, không ai phải sửa tay. Guard này là cửa cuối làm cho
// bệnh KHÔNG QUAY LẠI (khuôn `pandora-atlas-fresh.test.mjs`).
//
// Cơ chế:
//   1. Chạy 3 classifier với env K14_OUT_DIR trỏ vào tmp ⇒ KHÔNG ghi đè bản
//      committed khi test chạy (khuôn `PANDORA_ATLAS_OUT`).
//   2. So bit-for-bit với `plans/20260814-kien-toan-lkcrm/K14_EDGES_{a,b,c}.ndjson`.
//   3. Khớp ⇒ XANH. Lệch ⇒ ĐỎ, thông điệp chỉ rõ `npm run k14:classify` +
//      `git add`; hoặc `UPDATE_K14_SNAPSHOT=1 npm test` để ghi đè có chủ đích.
//
// 🟥 Phụ thuộc tính TẤT ĐỊNH của classifier: 3 script không dùng Date/Random,
// mọi sort() dùng localeCompare, dedupe theo edgeId ổn định — cùng atlas ⇒
// cùng bytes. Nếu determinism gãy trong cùng commit thì phải sửa script, đừng
// nới guard (§0.2 8c: guard xanh vô nghĩa còn tệ hơn không có guard).
//
// 🟥 Guard bắt hai dạng drift:
//   (ⓐ) sổ phán bị sửa tay: bản committed lệch với bản sinh từ cùng atlas.
//   (ⓑ) mã đổi làm dịch số dòng: evidence trong bản committed trỏ sai line,
//        bản sinh mới trỏ line thật ⇒ diff.

import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const KYRO_DIR = join(ROOT, 'plans', '20260814-kien-toan-lkcrm');
const SCRIPTS = {
  a: join(ROOT, 'scripts', 'k14-classify-a.mjs'),
  b: join(ROOT, 'scripts', 'k14-classify-b.mjs'),
  c: join(ROOT, 'scripts', 'k14-classify-c.mjs'),
};
const COMMITTED = {
  a: join(KYRO_DIR, 'K14_EDGES_a.ndjson'),
  b: join(KYRO_DIR, 'K14_EDGES_b.ndjson'),
  c: join(KYRO_DIR, 'K14_EDGES_c.ndjson'),
};
const UPDATE = process.env.UPDATE_K14_SNAPSHOT === '1';
const TAG = '[kt-k14-edges-fresh]';

let pass = 0, fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }

console.log('\n▶ §K14-EVIDENCE V4 · guard fresh — 3 sổ phán không trôi');

for (const key of ['a', 'b', 'c']) {
  if (!existsSync(SCRIPTS[key])) {
    bad(`script sinh KHÔNG tồn tại: ${SCRIPTS[key].replace(ROOT + '/', '')}`);
    continue;
  }
  if (!existsSync(COMMITTED[key])) {
    bad(`sổ phán commit KHÔNG tồn tại: ${COMMITTED[key].replace(ROOT + '/', '')}`);
    continue;
  }
}
if (fail > 0) {
  console.log('');
  console.log('==================================');
  console.log(`  ${pass} pass · ${fail} fail`);
  process.exit(1);
}

const tmpDir = mkdtempSync(join(tmpdir(), 'k14-edges-'));

try {
  for (const key of ['a', 'b', 'c']) {
    const res = spawnSync(process.execPath, [SCRIPTS[key]], {
      cwd: ROOT,
      env: { ...process.env, K14_OUT_DIR: tmpDir },
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      bad(`sinh sổ phán rổ ${key.toUpperCase()} lỗi (exit ${res.status})\nstderr: ${res.stderr}`);
      continue;
    }
    const tmpOut = join(tmpDir, `K14_EDGES_${key}.ndjson`);
    if (!existsSync(tmpOut)) {
      bad(`script ${key} không tạo file ở ${tmpOut}`);
      continue;
    }
    const fresh = readFileSync(tmpOut, 'utf8');
    const committed = readFileSync(COMMITTED[key], 'utf8');

    if (fresh === committed) {
      const lines = fresh.split('\n').filter((l) => l.trim()).length;
      ok(`rổ ${key.toUpperCase()} khớp source (${lines} dòng · ${fresh.length} bytes) — không nợ regen`);
      continue;
    }

    if (UPDATE) {
      writeFileSync(COMMITTED[key], fresh);
      ok(`rổ ${key.toUpperCase()} UPDATED (UPDATE_K14_SNAPSHOT=1) — ${fresh.length} bytes ghi vào ${COMMITTED[key].replace(ROOT + '/', '')}`);
      continue;
    }

    bad(`rổ ${key.toUpperCase()}: K14_EDGES_${key}.ndjson LỆCH so với source (nợ regen)`);
    const freshLines = fresh.split('\n').filter((l) => l.trim());
    const commitLines = committed.split('\n').filter((l) => l.trim());
    console.error(`\n${TAG} rổ ${key.toUpperCase()} phân loại delta:`);
    console.error(`  commit  : ${commitLines.length} dòng · ${committed.length} bytes`);
    console.error(`  fresh   : ${freshLines.length} dòng · ${fresh.length} bytes`);
    // First 3 dòng khác
    let shownDiff = 0;
    for (let i = 0; i < Math.min(freshLines.length, commitLines.length) && shownDiff < 3; i++) {
      if (freshLines[i] !== commitLines[i]) {
        console.error(`  dòng ${i + 1} khác:`);
        console.error(`    commit: ${commitLines[i].slice(0, 160)}${commitLines[i].length > 160 ? '…' : ''}`);
        console.error(`    fresh : ${freshLines[i].slice(0, 160)}${freshLines[i].length > 160 ? '…' : ''}`);
        shownDiff++;
      }
    }
    console.error(`\n${TAG} sửa: npm run k14:classify ; git add plans/20260814-kien-toan-lkcrm/K14_EDGES_*.ndjson`);
    console.error(`${TAG} hoặc chấp nhận có chủ đích: UPDATE_K14_SNAPSHOT=1 npm test`);
  }
} finally {
  try { rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}

console.log('');
console.log('==================================');
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
