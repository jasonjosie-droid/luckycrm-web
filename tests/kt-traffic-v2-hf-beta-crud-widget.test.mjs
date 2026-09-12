// K-TRAFFIC-V2-HF-β · β-01 · CRUD widget source-truth guard.
// Verifies EnrichmentProvidersClient.tsx now ships a form + list + revoke +
// rename UI backed by /api/enrichment/keys endpoints, mirroring D148 THỪA KẾ
// from the AiKeysClient pattern extended for personal-key CRUD (which AiKeys
// itself doesn't ship inline — see Q5 in SHIP_beta_w-tv2-hfb.md §ACK).
//
// D264 · strip comment lines before source-matching literal strings.
//
// Guard chain — 12 assertion:
//   M1  · imports ENRICHMENT_PROVIDERS from providers.mjs sidecar (D389)
//   M2  · form has provider <select> element
//   M3  · form has label <input>
//   M4  · form has key <textarea>
//   M5  · form has scope radio (personal + delegatable)
//   M6  · submit POSTs to /api/enrichment/keys with body containing provider/key/label/scope
//   M7  · revoke calls DELETE /api/enrichment/keys/${id}
//   M8  · rename PATCHes /api/enrichment/keys/${id} with { label }
//   M9  · list renders personal keys with preview column
//   M10 · list renders received grants section
//   M11 · component takes canOwn + viewerRoleForOwn props (β-02 · β-01 gate)
//   M12 · NO Prisma import in client component (D275 hai cửa)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = join(ROOT, 'src/app/(dash)/settings/enrichment-providers/EnrichmentProvidersClient.tsx');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  return src
    .split('\n')
    .filter((ln) => !/^\s*(\/\/|\/\*|\*|\*\/)/.test(ln))
    .join('\n');
}

console.log('\n▶ kt/K-TRAFFIC-V2-HF-β · β-01 · CRUD WIDGET · 12 assertion');

const rawSrc = readFileSync(CLIENT, 'utf8');
const src = stripComments(rawSrc);

assert(
  /import\s*\{\s*ENRICHMENT_PROVIDERS\s*\}\s*from\s*['"]@\/lib\/enrichment\/providers\.mjs['"]/.test(src),
  'M1 · imports ENRICHMENT_PROVIDERS from providers.mjs (D389 · D309 sidecar)',
);
assert(
  /<select[\s\S]*?value=\{form\.provider\}[\s\S]*?onChange=/.test(src),
  'M2 · form has provider <select> bound to form.provider',
);
assert(
  /<input[\s\S]*?value=\{form\.label\}/.test(src) || /placeholder=["'][^"']*label[^"']*["'][\s\S]*?value=\{form\.label\}/i.test(src),
  'M3 · form has label <input> bound to form.label',
);
assert(
  /<textarea[\s\S]*?value=\{form\.key\}/.test(src),
  'M4 · form has key <textarea> bound to form.key',
);
assert(
  /type=["']radio["'][\s\S]*?value=["']personal["']/.test(src)
    && /type=["']radio["'][\s\S]*?value=["']delegatable["']/.test(src),
  'M5 · form has scope radio (personal + delegatable)',
);
assert(
  /fetch\(\s*['"]\/api\/enrichment\/keys['"][\s\S]*?method:\s*['"]POST['"][\s\S]*?body:\s*JSON\.stringify/.test(src),
  'M6 · POST /api/enrichment/keys with body JSON.stringify',
);
assert(
  /fetch\(\s*`\/api\/enrichment\/keys\/\$\{[^}]+\}`,\s*\{\s*method:\s*['"]DELETE['"]/.test(src),
  'M7 · revoke calls DELETE /api/enrichment/keys/${id}',
);
assert(
  /fetch\(\s*`\/api\/enrichment\/keys\/\$\{[^}]+\}`,\s*\{[\s\S]*?method:\s*['"]PATCH['"][\s\S]*?body:\s*JSON\.stringify\(\s*\{\s*label:/.test(src),
  'M8 · rename PATCHes /api/enrichment/keys/${id} with { label }',
);
assert(
  /PREVIEW|preview/.test(src) && /keys\.personal\.map/.test(src),
  'M9 · list renders personal keys with preview column',
);
assert(
  /keys\.received\.map/.test(src),
  'M10 · list renders received grants section',
);
assert(
  /canOwn:\s*boolean/.test(src) && /viewerRoleForOwn:\s*string/.test(src),
  'M11 · Props type declares canOwn:boolean + viewerRoleForOwn:string',
);
assert(
  !/from\s*['"]@prisma\/client['"]/.test(src) && !/from\s*['"]\.\.\/db['"]/.test(src),
  'M12 · NO Prisma / db import in client component (D275 hai cửa)',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
