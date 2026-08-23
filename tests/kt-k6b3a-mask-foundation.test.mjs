// §K6-β3-a · foundation gom mask 1 nguồn thuần (D170 · D175 · D202 · D203).
//
// Bất biến 2 vế (D203) — logic mask ở TRUNG TÂM, consumer thin:
//   VẾ 1 · HELPER    — `maskFields` tại `src/lib/permissions/mask.ts` · pure fn ·
//                      immutable · type-safe generic
//   VẾ 2 · CONSUMER  — `src/lib/**/mask.ts` CẤM tự chép loop
//                      `for (const k of KEYS/FIELDS) ... = null` — phải import
//                      `maskFields`
//
// Ranh giới với các test khác:
//   - β2a redact hàm thuần đã có sidecar `.mjs` — imported thẳng để test hành vi.
//   - β3-a helper là `.ts` KHÔNG có sidecar (tránh bẫy 8e: cùng dir không có
//     `.ts` cùng basename với `.mjs` — memory `mjs-ts-sibling-basename-collision`).
//     Đo hành vi bằng cách trích thân hàm từ source rồi eval qua `new Function()`
//     — hợp lệ cho hàm thuần 5 dòng KHÔNG import, giữ được D176 kind `hành-vi`.
//   - CẤM đọc/gọi `hasPermission` ở khối này (D170 · β3-b sau nối).
//
// ┌── BẢNG MỆNH ĐỀ (D177 · N mệnh đề ⇒ N đột biến làm chính nó đỏ) ────────
// │ U-1 · VẾ 1 DƯƠNG · file `src/lib/permissions/mask.ts` tồn tại
// │ U-2 · VẾ 1 DƯƠNG · export `maskFields` với signature `(row, fields, visible)`
// │ U-3 · VẾ 1 hành vi · `maskFields({a:1,b:2,c:3},['b','c'],false)` =
// │        `{a:1,b:null,c:null}` — mask khi visible=false
// │ U-4 · VẾ 1 hành vi · `maskFields(input,[...],true)` trả nguyên input
// │ U-5 · VẾ 1 hành vi · immutable — `out !== input` khi mask + input.b không đổi
// │ U-6 · VẾ 2 DƯƠNG · offers/mask.ts thân `maskOfferForMember` là 1 dòng
// │        `return maskFields(...)` (thin wrapper)
// │ U-7 · VẾ 2 DƯƠNG · cockpit/mask.ts thân `maskMoneyRow` là 1 dòng
// │        `return maskFields(...)` (thin wrapper)
// │ U-8 · VẾ 2 ÂM · grep `for\s*\(\s*const\s+\w+\s+of\s+\w*(KEYS|FIELDS)` toàn
// │        `src/lib/**/mask.ts` = 0 hit (loop mask CHỈ có ở permissions/mask.ts)
// │ U-9 · Chống XANH RỖNG · regex trích `maskFields` KHÔNG match ⇒ ĐỎ (verify
// │        cơ chế phát hiện qua trích thân — không giả xanh)
// │ U-10 · Card `docs/pandora/mask-foundation.md` tồn tại · owns_files có 3 file
// │
// │ 🟥 SÀN ĐỘT BIẾN (D177):
// │   ĐB-ⓐ · offers/mask.ts đảo về logic loop cũ ⇒ U-6 + U-8 ĐỎ
// │   ĐB-ⓑ · cockpit/mask.ts `maskMoneyRow` đảo về logic loop cũ ⇒ U-7 + U-8 ĐỎ
// │   ĐB-ⓒ · permissions/mask.ts bỏ `{ ...row }` (mutate trực tiếp) ⇒ U-5 ĐỎ
// │   ĐB-ⓓ · rename export `maskFields` → `maskRow` ⇒ U-2 ĐỎ (+ tsc ĐỎ ở consumer)
// │   ĐB-ⓔ · bản gốc ⇒ XANH toàn bộ
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có.
// └────────────────────────────────────────────────────────────────────────

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HELPER_PATH = join(ROOT, 'src/lib/permissions/mask.ts');
const OFFERS_MASK_PATH = join(ROOT, 'src/lib/offers/mask.ts');
const COCKPIT_MASK_PATH = join(ROOT, 'src/lib/cockpit/mask.ts');
const CARD_PATH = join(ROOT, 'docs/pandora/mask-foundation.md');
const LIB_ROOT = join(ROOT, 'src/lib');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/§K6-β3-a · foundation gom mask — VẾ 1 (helper) + VẾ 2 (consumer)');

// ─── Helper · strip TS-only cú pháp cho `new Function()` ────────────────
function stripTsAnnotations(body) {
  return body
    .replace(/as\s+unknown\s+as\s+[A-Za-z<>\[\]\s|,{}]+/g, '') // `as unknown as X`
    .replace(/as\s+Record<[^>]+>/g, '')                        // `as Record<...>`
    .replace(/as\s+T\b/g, '');                                 // `as T`
}

// ─── Helper · trích thân hàm bằng bracket-count (chịu nested generics) ──
function extractFnBody(src, fnName) {
  const re = new RegExp(`export\\s+function\\s+${fnName}\\b`);
  const m = src.match(re);
  if (!m) return null;
  const start = m.index + m[0].length;
  // Tìm `{` mở thân (sau signature)
  let paren = 0;
  let i = start;
  let sawParen = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '(') { paren++; sawParen = true; }
    else if (ch === ')') paren--;
    else if (ch === '{' && sawParen && paren === 0) break;
    i++;
  }
  if (i >= src.length) return null;
  const bodyStart = i + 1;
  // Bracket-count `{` `}` để tìm cửa đóng
  let brace = 1;
  let j = bodyStart;
  while (j < src.length && brace > 0) {
    const ch = src[j];
    if (ch === '{') brace++;
    else if (ch === '}') brace--;
    if (brace === 0) break;
    j++;
  }
  if (j >= src.length) return null;
  return {
    signature: src.slice(m.index, bodyStart - 1).trim(),
    body: src.slice(bodyStart, j),
  };
}

// ═══ U-1 · VẾ 1 DƯƠNG · file tồn tại ═══════════════════════════════════
assert(existsSync(HELPER_PATH), 'U-1 · VẾ 1 · src/lib/permissions/mask.ts tồn tại');

if (!existsSync(HELPER_PATH)) {
  console.log('\n▶ kt/§K6-β3-a · dừng vì helper thiếu');
  if (fail > 0) process.exit(1);
  process.exit(0);
}

const HELPER_SRC = readFileSync(HELPER_PATH, 'utf8');

// ═══ U-2 · VẾ 1 DƯƠNG · export maskFields signature ═══════════════════
const HELPER_FN = extractFnBody(HELPER_SRC, 'maskFields');
{
  const sig = HELPER_FN?.signature ?? '';
  // Signature phải: (a) generic `<T ...>`, (b) 3 params đúng thứ tự row/fields/visible
  const hasGeneric = /\bmaskFields\s*<[^(]*T\b/.test(sig);
  const hasParams =
    /\brow\s*:/.test(sig) &&
    /\bfields\s*:/.test(sig) &&
    /\bvisible\s*:/.test(sig);
  const paramOrder = sig.indexOf('row:') < sig.indexOf('fields:')
    && sig.indexOf('fields:') < sig.indexOf('visible:');
  assert(
    hasGeneric && hasParams && paramOrder,
    `U-2 · VẾ 1 · export \`maskFields<T>(row, fields, visible)\` — signature="${sig.replace(/\s+/g, ' ')}"`,
  );
}

// ═══ U-3·U-4·U-5 · VẾ 1 hành vi · runtime qua `new Function()` ══════════
{
  if (!HELPER_FN) {
    bad('U-3/4/5 · trích thân `maskFields` — extractFnBody KHÔNG bắt được ⇒ không dựng nổi runtime test');
  } else {
    const body = stripTsAnnotations(HELPER_FN.body);
    let fn;
    try {
      // eslint-disable-next-line no-new-func
      fn = new Function('row', 'fields', 'visible', body);
    } catch (e) {
      bad(`U-3/4/5 · new Function() throw: ${e?.message ?? e}`);
    }

    if (fn) {
      // U-3 · mask khi visible=false
      const input = { a: 1, b: 2, c: 3 };
      const inputCopy = { ...input };
      const out = fn(input, ['b', 'c'], false);
      assert(
        out.a === 1 && out.b === null && out.c === null,
        `U-3 · VẾ 1 · mask visible=false: {a:1,b:null,c:null}, got ${JSON.stringify(out)}`,
      );

      // U-4 · trả nguyên khi visible=true
      const input2 = { x: 10, y: 20 };
      const out2 = fn(input2, ['x'], true);
      assert(
        out2 === input2,
        'U-4 · VẾ 1 · visible=true trả NGUYÊN input (identity ===)',
      );

      // U-5 · immutable — `out !== input` khi mask + input không bị mutate
      assert(out !== input, 'U-5a · VẾ 1 · immutable · out !== input khi mask');
      assert(
        input.a === inputCopy.a && input.b === inputCopy.b && input.c === inputCopy.c,
        `U-5b · VẾ 1 · immutable · input KHÔNG bị mutate, input=${JSON.stringify(input)}`,
      );

      // U-5 phụ · field ngoài row KHÔNG bị thêm vào out (edge: `if (k in out)`)
      const out3 = fn({ a: 1 }, ['ghost'], false);
      assert(
        !('ghost' in out3),
        `U-5c · VẾ 1 · field không tồn tại trong row ⇒ KHÔNG thêm vào out, got ${JSON.stringify(out3)}`,
      );
    }
  }
}

// ═══ U-6 · VẾ 2 DƯƠNG · offers/mask.ts thân là thin wrapper ═════════════
{
  const src = readFileSync(OFFERS_MASK_PATH, 'utf8');
  const fn = extractFnBody(src, 'maskOfferForMember');
  assert(!!fn, 'U-6a · offers/mask.ts trích được thân `maskOfferForMember`');
  if (fn) {
    const body = fn.body.trim();
    // Thân phải là 1 dòng `return maskFields(...);` — không loop, không if
    assert(
      /^return\s+maskFields\s*\([\s\S]+?\)\s*;\s*$/.test(body),
      `U-6b · VẾ 2 · thân là 1 dòng \`return maskFields(...)\`, got: ${JSON.stringify(body)}`,
    );
    assert(
      /import\s*\{\s*maskFields\s*\}\s*from\s*['"]@\/lib\/permissions\/mask['"]/.test(src),
      'U-6c · offers/mask.ts import { maskFields } từ @/lib/permissions/mask',
    );
  }
}

// ═══ U-7 · VẾ 2 DƯƠNG · cockpit/mask.ts `maskMoneyRow` thin wrapper ═════
{
  const src = readFileSync(COCKPIT_MASK_PATH, 'utf8');
  const fn = extractFnBody(src, 'maskMoneyRow');
  assert(!!fn, 'U-7a · cockpit/mask.ts trích được thân `maskMoneyRow`');
  if (fn) {
    const body = fn.body.trim();
    // Chấp `return maskFields(...) as T;` (cast wrapper) — bản chất 1 dòng call
    assert(
      /^return\s+maskFields\s*\([\s\S]+?\)(?:\s+as\s+T)?\s*;\s*$/.test(body),
      `U-7b · VẾ 2 · thân là 1 dòng \`return maskFields(...)\`, got: ${JSON.stringify(body)}`,
    );
    assert(
      /import\s*\{\s*maskFields\s*\}\s*from\s*['"]@\/lib\/permissions\/mask['"]/.test(src),
      'U-7c · cockpit/mask.ts import { maskFields } từ @/lib/permissions/mask',
    );
  }
}

// ═══ U-8 · VẾ 2 ÂM · file-wide scan src/lib/**/mask.ts loop = 0 hit ═════
{
  const maskFiles = [];
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (name === 'mask.ts') maskFiles.push(p);
    }
  }
  walk(LIB_ROOT);

  // Loop mask CHỈ được có ở permissions/mask.ts
  const LOOP_PATTERN = /for\s*\(\s*const\s+\w+\s+of\s+\w*(?:KEYS|FIELDS)/;
  const violators = [];
  for (const f of maskFiles) {
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    if (rel === 'src/lib/permissions/mask.ts') continue; // helper ĐƯỢC PHÉP có loop
    const body = readFileSync(f, 'utf8');
    if (LOOP_PATTERN.test(body)) violators.push(rel);
  }
  assert(
    violators.length === 0,
    `U-8 · VẾ 2 ÂM · 0 hit loop mask ngoài permissions/mask.ts (scanned ${maskFiles.length} file), violators=${JSON.stringify(violators)}`,
  );

  // Đảm bảo scan có TÌM ra ≥2 mask file (offers + cockpit) — không giả xanh do
  // scanner rỗng
  assert(
    maskFiles.length >= 3,
    `U-8b · scan tìm ≥3 mask.ts (permissions + offers + cockpit), got ${maskFiles.length}: ${maskFiles.map((f) => relative(ROOT, f).replace(/\\/g, '/')).join(', ')}`,
  );

  // Helper thật sự chứa loop (kiểm regex phát hiện được — chống xanh rỗng)
  const helperBody = readFileSync(HELPER_PATH, 'utf8');
  assert(
    LOOP_PATTERN.test(helperBody) || /for\s*\(\s*const\s+\w+\s+of\s+fields\b/.test(helperBody),
    'U-8c · chống XANH RỖNG · helper CHỨA loop pattern (regex hoạt động được)',
  );
}

// ═══ U-9 · Chống XANH RỖNG · regex U-2 phát hiện đột biến ⓓ ═══════════
{
  // Đột biến ⓓ mô phỏng: rename export `maskFields` → `maskRow`.
  // extractFnBody trên `maskFields` sẽ trả null ⇒ HELPER_FN.signature không chứa
  // `maskFields<T>` ⇒ U-2 fail. Verify chuỗi phát hiện này bằng nguồn giả.
  const fakeRenamed = `export function maskRow<T>(row: T, fields: readonly string[], visible: boolean): T { return row; }`;
  const fakeFn = extractFnBody(fakeRenamed, 'maskFields');
  assert(
    fakeFn === null,
    'U-9a · chống XANH RỖNG · extractFnBody TỪ CHỐI khi export bị rename (đột biến ⓓ)',
  );

  // Đột biến ⓒ mô phỏng: bỏ `{ ...row }` — thay bằng mutate trực tiếp.
  // Immutability check (U-5a: `out !== input`) sẽ ĐỎ.
  const fakeMutate = `export function maskFields<T extends Record<string, unknown>>(row: T, fields: readonly string[], visible: boolean): T {
  if (visible) return row;
  for (const k of fields) {
    if (k in row) (row as Record<string, unknown>)[k] = null;
  }
  return row;
}`;
  const mut = extractFnBody(fakeMutate, 'maskFields');
  if (mut) {
    const body = stripTsAnnotations(mut.body);
    // eslint-disable-next-line no-new-func
    const mfn = new Function('row', 'fields', 'visible', body);
    const inp = { a: 1, b: 2 };
    const outp = mfn(inp, ['a'], false);
    assert(
      outp === inp,
      'U-9b · chống XANH RỖNG · đột biến ⓒ (bỏ spread) LÀM cho out === input (immutability check U-5a sẽ đỏ với source đó)',
    );
  } else {
    bad('U-9b · fakeMutate parse fail — cơ chế đột biến ⓒ không dựng được');
  }
}

// ═══ U-10 · Card docs/pandora/mask-foundation.md ═══════════════════════
{
  assert(existsSync(CARD_PATH), 'U-10a · docs/pandora/mask-foundation.md tồn tại');
  if (existsSync(CARD_PATH)) {
    const src = readFileSync(CARD_PATH, 'utf8');
    // owns_files phải nêu 3 file
    const owns = [
      'lucky-crm/src/lib/permissions/mask.ts',
      'lucky-crm/src/lib/offers/mask.ts',
      'lucky-crm/src/lib/cockpit/mask.ts',
    ];
    for (const f of owns) {
      assert(
        src.includes(f),
        `U-10b · card owns_files nêu ${f}`,
      );
    }
  }
}

console.log(`\n▶ kt/§K6-β3-a · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
