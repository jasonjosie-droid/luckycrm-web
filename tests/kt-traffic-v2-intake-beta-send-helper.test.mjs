// K-TRAFFIC-V2-INTAKE-β · send-to-analysis helper source-truth guard.
// Verifies src/lib/traffic-intake/send-to-analysis.ts implements the D148 THỪA KẾ
// contract from EXECUTOR_PROMPT-β §3.1 + AMENDMENT_β §OVERRIDE-C.
//
// D264 · strip comment lines before source-matching literal strings.
//
// Guard chain — 12 assertion (≥10 per amendment):
//   M1  · normalizeDomains applies trim + toLowerCase before dedupe
//   M2  · normalizeDomains uses a Set to dedupe (not indexOf O(n²))
//   M3  · normalizeDomains rejects invalid domain strings via DOMAIN_RE
//   M4  · DEFAULT_CAP is exactly 20 (boundary anchor)
//   M5  · deepLinkCap opts override wins over DEFAULT_CAP
//   M6  · ≤ cap branch returns {kind: 'deep-link'} with encoded CSV
//   M7  · > cap branch calls fetch('/api/traffic-batches', {method: 'POST', ...})
//   M8  · POST body JSON.stringify includes {name, domains} shape
//   M9  · POST batchNameHint fallback: `${opts.source} ${today()}` when hint absent
//   M10 · batchId extracted from response.batch.id (NOT response.batchId)
//   M11 · non-2xx response throws with endpoint text (`traffic-intake:` prefix)
//   M12 · helper carries NO server-only surface (no @prisma/client, no 'server-only',
//         no workspaceId param) — client-safe per nhà chung §5

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const HELPER = join(ROOT, 'src/lib/traffic-intake/send-to-analysis.ts');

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

console.log('\n▶ kt/K-TRAFFIC-V2-INTAKE-β · SEND-HELPER · 12 assertion');

const rawSrc = readFileSync(HELPER, 'utf8');
const src = stripComments(rawSrc);

// M1 · normalizeDomains applies trim + toLowerCase before dedupe.
// Assert both string ops appear inside the exported normalizeDomains function body.
{
  const normFn = src.match(/export function normalizeDomains\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /\.trim\(\)/.test(normFn) && /\.toLowerCase\(\)/.test(normFn),
    'M1 · normalizeDomains applies trim + toLowerCase before dedupe',
  );
}

// M2 · dedupe uses Set semantics (not indexOf loop).
{
  const normFn = src.match(/export function normalizeDomains\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /new Set<string>\(\)/.test(normFn) && /seen\.has\(/.test(normFn) && /seen\.add\(/.test(normFn),
    'M2 · dedupe uses Set.has/Set.add (O(1) not O(n²))',
  );
}

// M3 · DOMAIN_RE rejects invalid strings — regex constant declared + consulted inside loop.
{
  assert(
    /const DOMAIN_RE\s*=\s*\/\^[^\/]+\$\/[a-z]*/.test(src),
    'M3.a · DOMAIN_RE constant declared with ^ and $ anchors',
  );
  const normFn = src.match(/export function normalizeDomains\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /DOMAIN_RE\.test\(d\)/.test(normFn),
    'M3.b · normalizeDomains loop consults DOMAIN_RE.test(d)',
  );
}

// M4 · DEFAULT_CAP = 20 (deep-link boundary anchor from §3.1).
assert(
  /const DEFAULT_CAP\s*=\s*20\b/.test(src),
  'M4 · DEFAULT_CAP = 20 (deep-link boundary)',
);

// M5 · deepLinkCap opts override wins over DEFAULT_CAP.
assert(
  /const cap\s*=\s*opts\.deepLinkCap\s*\?\?\s*DEFAULT_CAP/.test(src),
  'M5 · const cap = opts.deepLinkCap ?? DEFAULT_CAP (opts override wins)',
);

// M6 · ≤ cap branch returns deep-link with encoded CSV.
{
  const sendFn = src.match(/export async function sendToTrafficAnalysis\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /if \(domains\.length <= cap\)/.test(sendFn) &&
      /kind:\s*['"]deep-link['"]/.test(sendFn) &&
      /encodeURIComponent\(domains\.join\(['"],['"]\)\)/.test(sendFn),
    'M6 · ≤ cap branch → {kind:"deep-link", url: /traffic-analysis?domains=CSV encoded}',
  );
}

// M7 · > cap branch calls fetch('/api/traffic-batches', {method: 'POST'}).
{
  const sendFn = src.match(/export async function sendToTrafficAnalysis\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /fetch\(['"]\/api\/traffic-batches['"]/.test(sendFn) &&
      /method:\s*['"]POST['"]/.test(sendFn) &&
      /['"]Content-Type['"]:\s*['"]application\/json['"]/.test(sendFn),
    'M7 · > cap branch → fetch(/api/traffic-batches, POST + Content-Type: application/json)',
  );
}

// M8 · POST body includes {name, domains}.
{
  const sendFn = src.match(/export async function sendToTrafficAnalysis\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /body:\s*JSON\.stringify\(\{\s*name,\s*domains\s*\}\)/.test(sendFn),
    'M8 · POST body = JSON.stringify({name, domains})',
  );
}

// M9 · batchNameHint fallback: `${opts.source} ${today()}`.
{
  const sendFn = src.match(/export async function sendToTrafficAnalysis\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /const name\s*=\s*opts\.batchNameHint\s*\?\?\s*`\$\{opts\.source\}\s+\$\{today\(\)\}`/.test(sendFn),
    'M9 · batchNameHint fallback = `${opts.source} ${today()}` when hint absent',
  );
}

// M10 · batchId extracted from response.batch.id, NOT response.batchId.
{
  const sendFn = src.match(/export async function sendToTrafficAnalysis\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /body\.batch\?\.id/.test(sendFn) &&
      /batchId\s*=\s*body\.batch\.id/.test(sendFn) &&
      !/response\.batchId|body\.batchId(?![.])/.test(sendFn),
    'M10 · batchId extracted from body.batch.id (matches landed /api/traffic-batches POST shape)',
  );
}

// M11 · non-2xx throws with endpoint text under 'traffic-intake:' prefix.
{
  const sendFn = src.match(/export async function sendToTrafficAnalysis\([\s\S]*?\n\}\n/)?.[0] ?? '';
  assert(
    /if \(!res\.ok\)/.test(sendFn) &&
      /throw new Error\(`traffic-intake:.+res\.status.+text/s.test(sendFn),
    'M11 · non-2xx → throw new Error(`traffic-intake: … ${res.status} ${text}`)',
  );
}

// M12 · nhà chung §5 client-safe purity (no server-only surface).
{
  assert(
    !/@prisma\/client/.test(src) &&
      !/import\s+['"]server-only['"]/.test(src) &&
      !/workspaceId/.test(src),
    'M12 · helper has zero @prisma/client + zero import "server-only" + zero workspaceId (client-safe · §2.3 luật âm)',
  );
}

console.log(`\n[K-TRAFFIC-V2-INTAKE-β · SEND-HELPER] ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
