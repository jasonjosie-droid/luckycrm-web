// K-TRAFFIC-V2-β · ENCRYPTION guard (2026-09-11) — source-truth over key-encryptor.ts.
// TS runtime import không khả dụng trong .mjs test runner (khuôn kt-k6b1) —
// guard invariants via readFileSync + regex. Roundtrip verification lives at
// integration test kỳ (post-γ nếu Master phán).
//
// Guard chain — 10 assertion:
//   M1 · file exists at src/lib/enrichment/key-encryptor.ts (NEW · β mint)
//   M2 · algorithm = 'aes-256-gcm' (D104 · mirror D361 AiKey pattern)
//   M3 · IV_BYTES = 12 (AES-GCM standard nonce size)
//   M4 · KEY_BYTES = 32 (256-bit key)
//   M5 · env var reads process.env.ENRICHMENT_PROVIDER_KEY_ENC_SECRET
//   M6 · env miss throws with generation hint (`node -e ... crypto.randomBytes(32)`)
//   M7 · getSecret accepts hex64 OR base64 32-byte
//   M8 · encryptKey returns 3-part `iv:cipher:tag` base64 format
//   M9 · decryptKey rejects parts.length !== 3 with 'malformed-key-enc'
//   M10 · decryptKey rejects iv.length !== IV_BYTES with 'invalid-iv-length'
//   M11 · keyPreview returns •••• + last-4 · silent catch on malformed
//   M12 · CẤM ref LP_AI_KEY_ENC_SECRET or AI_KEY_ENC_SECRET (rename triệt để)

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ENC_PATH = join(ROOT, 'src/lib/enrichment/key-encryptor.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K-TRAFFIC-V2-β · ENCRYPTION · 12 assertion');

assert(existsSync(ENC_PATH), 'M1 · key-encryptor.ts exists at src/lib/enrichment/');
const src = existsSync(ENC_PATH) ? readFileSync(ENC_PATH, 'utf8') : '';

assert(
  /const ALG\s*=\s*['"]aes-256-gcm['"]/.test(src),
  'M2 · algorithm = aes-256-gcm (D104 mirror)',
);
assert(
  /const IV_BYTES\s*=\s*12/.test(src),
  'M3 · IV_BYTES = 12 (AES-GCM standard)',
);
assert(
  /const KEY_BYTES\s*=\s*32/.test(src),
  'M4 · KEY_BYTES = 32 (256-bit)',
);
assert(
  /process\.env\.ENRICHMENT_PROVIDER_KEY_ENC_SECRET/.test(src),
  'M5 · reads env ENRICHMENT_PROVIDER_KEY_ENC_SECRET',
);
assert(
  /ENRICHMENT_PROVIDER_KEY_ENC_SECRET not set[\s\S]*?crypto[\s\S]*?randomBytes\(32\)/.test(src),
  'M6 · env miss throws with generation hint (crypto.randomBytes(32))',
);
assert(
  /\/\^\[0-9a-fA-F\]\{64\}\$\//.test(src) && /Buffer\.from\(raw,\s*['"]base64['"]\)/.test(src),
  'M7 · getSecret accepts hex64 OR base64 32-byte',
);
assert(
  /toString\(['"]base64['"]\)[\s\S]*?:[\s\S]*?toString\(['"]base64['"]\)[\s\S]*?:[\s\S]*?toString\(['"]base64['"]\)/.test(src),
  'M8 · encryptKey returns 3-part iv:cipher:tag base64',
);
assert(
  /parts\.length\s*!==\s*3[\s\S]*?['"]malformed-key-enc['"]/.test(src),
  'M9 · decryptKey rejects parts.length !== 3 with malformed-key-enc',
);
assert(
  /iv\.length\s*!==\s*IV_BYTES[\s\S]*?['"]invalid-iv-length['"]/.test(src),
  'M10 · decryptKey rejects iv.length !== IV_BYTES with invalid-iv-length',
);
assert(
  /\?\s*`••••\$\{dec\.slice\(-4\)\}`\s*:\s*['"]••••['"]/.test(src)
    && /catch\s*\{\s*return\s*['"]••••['"]/.test(src),
  'M11 · keyPreview returns ••••+last-4 · silent catch on malformed',
);
assert(
  !/LP_AI_KEY_ENC_SECRET|AI_KEY_ENC_SECRET/.test(src),
  'M12 · CẤM ref LP_AI_KEY_ENC_SECRET / AI_KEY_ENC_SECRET (rename triệt để)',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
