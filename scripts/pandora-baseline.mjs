#!/usr/bin/env node
// K14-s2 · BASELINE RATCHET (§3.3 ARCHITECTURE_CONTRACT)
//
// Cơ chế:
//   1. Ban luật (bảng RULES trong atlas.mjs) ⇒ scan MỘT LẦN ⇒ mọi hit hiện có
//      ghi vào file baseline SINH RA (cấm gõ tay), commit CÙNG luật.
//   2. Guard ĐỎ khi có hit NGOÀI baseline.
//   3. Baseline CHỈ ĐƯỢC CO — xoá mục khi sửa xong ⇒ được; thêm mục ⇒ ĐỎ.
//
// BA CHỖ DỄ VIẾT SAI (đã canh trong test đột biến):
//   (a) Lần tạo đầu tiên `0 → N` KHÔNG phải "phình". Ràng buộc "chỉ được co"
//       chỉ áp TỪ LẦN THỨ HAI trở đi. Viết guard mà quên vế này ⇒ không ai tạo
//       được baseline đầu tiên.
//   (b) "Co" đo bằng TẬP, KHÔNG bằng SỐ ĐẾM. Xoá 1 mục + thêm 1 mục = số đếm
//       không đổi nhưng là PHÌNH TRÁ HÌNH. So `baseline_mới ⊆ baseline_cũ`.
//   (c) Baseline phải TẤT ĐỊNH cross-platform — sort tuple. Baseline lệch nền
//       = ratchet ĐỎ GIẢ mỗi lần CI chạy → người ta tắt trong một tuần.
//
// Cách dùng:
//   node scripts/pandora-baseline.mjs                          # check mode (default) — exit 1 nếu có hit ngoài baseline
//   node scripts/pandora-baseline.mjs --update                 # write mode — cập nhật baseline (chỉ khi current ⊆ baseline)
//   node scripts/pandora-baseline.mjs --update --allow-new     # D317 vế a shared-META UNION — accept NEW items (MASTER-approved · git commit body carries the reason · stderr audit prints each addition)
//   node scripts/pandora-baseline.mjs --report                 # in báo cáo (trong baseline vs ngoài baseline)
//
// File: src/lib/pandora/baselines/duplicates.baseline.json  (SINH RA · cấm gõ tay)

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ATLAS = join(ROOT, 'src', 'lib', 'pandora', 'atlas.generated.json');
const BASELINE_DIR = join(ROOT, 'src', 'lib', 'pandora', 'baselines');
const BASELINE = join(BASELINE_DIR, 'duplicates.baseline.json');

const args = new Set(process.argv.slice(2));
const UPDATE = args.has('--update');
const REPORT = args.has('--report');
const ALLOW_NEW = args.has('--allow-new'); // D317 vế a HARD · shared-META UNION escape hatch

function loadCurrent() {
  if (!existsSync(ATLAS)) {
    console.error(`[pandora-baseline] FATAL: atlas not found at ${ATLAS} — run \`npm run pandora:atlas\` first`);
    process.exit(1);
  }
  const atlas = JSON.parse(readFileSync(ATLAS, 'utf8'));
  const items = [];
  for (const s of atlas.duplicates.symbols) items.push({ id: s.dedupeId, ruleRef: s.ruleRef });
  for (const b of atlas.duplicates.blocks) items.push({ id: b.dedupeId, ruleRef: b.ruleRef });
  // Sort tuple: (ruleRef, id) — deterministic across platforms.
  items.sort((a, b) => a.ruleRef.localeCompare(b.ruleRef) || a.id.localeCompare(b.id));
  const rules = (atlas.rules || []).map((r) => `${r.id}@${r.since}`).sort();
  return { items, rules, atlasGitSha: atlas.gitSha, atlasGeneratedAt: atlas.generatedAt };
}

function loadBaseline() {
  if (!existsSync(BASELINE)) return null;
  const raw = readFileSync(BASELINE, 'utf8');
  return JSON.parse(raw);
}

function writeBaseline(current) {
  if (!existsSync(BASELINE_DIR)) mkdirSync(BASELINE_DIR, { recursive: true });
  const out = {
    // metadata — deterministic: use atlas gitSha instead of wall clock (mirror
    // atlas.mjs commitTime pattern; wall-clock would false-positive every run).
    generatedAt: current.atlasGeneratedAt || '',
    gitSha: current.atlasGitSha || 'nogit',
    rules: current.rules,
    items: current.items, // already sorted tuple in loadCurrent
    counts: { total: current.items.length },
  };
  writeFileSync(BASELINE, JSON.stringify(out, null, 2) + '\n');
}

function diffSets(current, baseline) {
  const bSet = new Set(baseline.items.map((it) => it.id));
  const cSet = new Set(current.items.map((it) => it.id));
  const newInCurrent = current.items.filter((it) => !bSet.has(it.id));
  const removedFromBaseline = baseline.items.filter((it) => !cSet.has(it.id));
  return { newInCurrent, removedFromBaseline, bSet, cSet };
}

// FIX-1 (MASTER 2026-08-20 · luật 8g): khi rule-set đổi (bump `since` của một
// luật, hoặc thêm/xoá luật) ⇒ baseline v-cũ KHÔNG so được với current v-mới
// (định nghĩa "hit" đã đổi). Áp "chỉ được co" ở đây là ép người thi hành fork
// hai chuẩn — đúng thứ LUẬT MẸ cấm. Cho phép RE-CREATE khi rule-set khác,
// nhưng vẫn cần `--update` (rào tay người).
function rulesChanged(current, baseline) {
  const cRules = [...current.rules].sort();
  const bRules = [...(baseline.rules || [])].sort();
  if (cRules.length !== bRules.length) return true;
  for (let i = 0; i < cRules.length; i++) if (cRules[i] !== bRules[i]) return true;
  return false;
}

function run() {
  const current = loadCurrent();
  const baseline = loadBaseline();

  if (!baseline) {
    // (a) LẦN TẠO ĐẦU TIÊN `0 → N` KHÔNG phải "phình" — chỉ ràng buộc "co"
    // TỪ LẦN THỨ HAI trở đi.
    if (UPDATE) {
      writeBaseline(current);
      console.log(`[pandora-baseline] baseline CREATED (first run · ${current.items.length} items · ${current.rules.length} rules)`);
      console.log(`[pandora-baseline] file: ${BASELINE}`);
      process.exit(0);
    }
    console.error(`[pandora-baseline] no baseline at ${BASELINE}`);
    console.error(`[pandora-baseline] first-time setup: node scripts/pandora-baseline.mjs --update`);
    process.exit(1);
  }

  // FIX-1 · rule-set change branch: bump `since` hoặc thêm/xoá rule ⇒ v-cũ
  // KHÔNG so được với v-mới (định nghĩa "hit" đã đổi). Cho phép RE-CREATE khi
  // rule-set khác, còn `--update` vẫn phải gõ tay (rào người).
  if (rulesChanged(current, baseline)) {
    if (UPDATE) {
      writeBaseline(current);
      console.log(`[pandora-baseline] baseline RE-CREATED (rule-set changed · ${current.items.length} items · ${current.rules.length} rules)`);
      console.log(`[pandora-baseline] baseline v-cũ: ${baseline.rules.join(', ')}`);
      console.log(`[pandora-baseline] current v-mới: ${current.rules.join(', ')}`);
      process.exit(0);
    }
    console.error(`[pandora-baseline] RULE-SET CHANGED — baseline không tương thích:`);
    console.error(`  baseline: ${baseline.rules.join(', ')}`);
    console.error(`  current:  ${current.rules.join(', ')}`);
    console.error(`[pandora-baseline] chấp nhận: node scripts/pandora-baseline.mjs --update`);
    process.exit(1);
  }

  const { newInCurrent, removedFromBaseline } = diffSets(current, baseline);

  if (REPORT) {
    console.log(`[pandora-baseline] baseline items: ${baseline.items.length}`);
    console.log(`[pandora-baseline] current  items: ${current.items.length}`);
    console.log(`[pandora-baseline] TRONG baseline (nợ cũ đang co): ${baseline.items.length - removedFromBaseline.length}`);
    console.log(`[pandora-baseline] NGOÀI baseline (đỏ mới):        ${newInCurrent.length}`);
    console.log(`[pandora-baseline] xoá được (khi --update):        ${removedFromBaseline.length}`);
    if (newInCurrent.length > 0) {
      console.log(`\n[pandora-baseline] NGOÀI baseline chi tiết:`);
      for (const it of newInCurrent.slice(0, 20)) console.log(`  + ${it.ruleRef}  ${it.id}`);
      if (newInCurrent.length > 20) console.log(`  … +${newInCurrent.length - 20} nữa`);
    }
    process.exit(newInCurrent.length > 0 ? 1 : 0);
  }

  if (UPDATE) {
    // (b) SO TẬP, KHÔNG SO SỐ. Xoá 1 thêm 1 (số đếm không đổi) ⇒ VẪN ĐỎ vì
    // current NOT ⊆ baseline.
    if (newInCurrent.length > 0) {
      if (!ALLOW_NEW) {
        console.error(`[pandora-baseline] REFUSE UPDATE: ${newInCurrent.length} item(s) NGOÀI baseline (phình — luật cấm)`);
        for (const it of newInCurrent.slice(0, 10)) console.error(`  + ${it.ruleRef}  ${it.id}`);
        if (newInCurrent.length > 10) console.error(`  … +${newInCurrent.length - 10} nữa`);
        console.error(`[pandora-baseline] muốn thêm mục ⇒ sửa code cho hết trước, hoặc mở D-decision, hoặc pass --allow-new (D317 vế a shared-META UNION)`);
        process.exit(1);
      }
      // --allow-new · D317 vế a HARD escape · audit-log every addition to stderr
      // so the UNION is visible in CI/local logs. MASTER approval discipline
      // lives in the git commit body (the record); this stderr line makes the
      // mechanism-invocation observable at run time.
      console.error(`[pandora-baseline] --allow-new · adding ${newInCurrent.length} new item(s) to baseline (D317 vế a shared-META UNION)`);
      console.error(`[pandora-baseline] · MASTER must have D-approved this UNION per D317 vế a HARD (shared-META convention)`);
      console.error(`[pandora-baseline] · reason (from commit body / MASTER instruction) is the audit trail; git commit is the record`);
      for (const it of newInCurrent) console.error(`  + ${it.ruleRef}  ${it.id}`);
    }
    writeBaseline(current);
    console.log(`[pandora-baseline] baseline UPDATED (${current.items.length} items, ${removedFromBaseline.length} shrunk${newInCurrent.length > 0 ? ', ' + newInCurrent.length + ' added via --allow-new' : ''})`);
    process.exit(0);
  }

  // Default: check mode — ĐỎ khi có hit NGOÀI baseline
  if (newInCurrent.length > 0) {
    console.error(`[pandora-baseline] FAIL: ${newInCurrent.length} hit(s) NGOÀI baseline (ratchet ĐỎ)`);
    for (const it of newInCurrent.slice(0, 10)) console.error(`  + ${it.ruleRef}  ${it.id}`);
    if (newInCurrent.length > 10) console.error(`  … +${newInCurrent.length - 10} nữa`);
    console.error(`[pandora-baseline] fix code hoặc chấp nhận có chủ đích: node scripts/pandora-baseline.mjs --update`);
    process.exit(1);
  }
  console.log(`[pandora-baseline] OK — 0 hit NGOÀI baseline (${current.items.length}/${baseline.items.length} items · ${removedFromBaseline.length} có thể xoá)`);
  process.exit(0);
}

run();
