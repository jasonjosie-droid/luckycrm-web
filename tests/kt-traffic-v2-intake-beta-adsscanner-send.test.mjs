// K-TRAFFIC-V2-INTAKE-β · Ads Scanner Traffic Analysis send wire source-truth guard.
// Verifies AdsScannerClient.tsx + FilterToolbar.tsx implement the Lane A augment
// (Master 4 SendMessage 2026-09-12 + AMENDMENT_β §OVERRIDE-C).
//
// D264 · strip comment lines before source-matching literal strings.
//
// Guard chain — 9 assertion (≥7 per amendment):
//   M1  · pre-β trafficHref Link REMOVED from AdsScannerClient (Lane A: in-place replacement)
//   M2  · pre-β trafficHref prop REMOVED from FilterToolbar (Lane A)
//   M3  · handleSendToTraffic async function declared inside AdsScannerBody, guards empty
//         selection with early return, and delegates to sendToTrafficAnalysis
//   M4  · handleSendToTraffic passes source:'ads-scanner' + domains:selectedDomainsForTraffic
//         + batchNameHint including 'Ads Scanner ' prefix
//   M5  · Success path calls router.push(res.url); catch surfaces InlineToast error
//   M6  · selectedDomainsForTraffic aggregation for advertiser view uses
//         ads.filter(a => selected.has(a.advertiserId)).map(a => a.domain) + dedupe
//   M7  · FilterToolbar renders <button onClick={p.onSendToTraffic}> with label
//         `Gửi {N} domain vào Traffic Analysis` (not <Link>)
//   M8  · Button HIDDEN when selectedDomainsForTrafficCount === 0 (Lane A amendment #4)
//   M9  · Traffic button appears in BOTH ads/domains AND advertisers view branches
//         (mirrors SpyHub pattern for advertiser mode)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = join(ROOT, 'src/app/(dash)/ads-scanner/AdsScannerClient.tsx');
const TOOLBAR = join(ROOT, 'src/app/(dash)/ads-scanner/_components/FilterToolbar.tsx');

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

console.log('\n▶ kt/K-TRAFFIC-V2-INTAKE-β · ADSSCANNER-SEND · 9 assertion');

const clientSrc = stripComments(readFileSync(CLIENT, 'utf8'));
const toolbarSrc = stripComments(readFileSync(TOOLBAR, 'utf8'));

// M1 · pre-β trafficHref Link REMOVED from AdsScannerClient.
assert(
  !/const\s+trafficHref\s*=/.test(clientSrc) && !/trafficHref\s*=\s*trafficHref/.test(clientSrc),
  'M1 · Lane A: trafficHref computation removed from AdsScannerClient.tsx',
);

// M2 · pre-β trafficHref prop REMOVED from FilterToolbar.
assert(
  !/trafficHref/.test(toolbarSrc),
  'M2 · Lane A: trafficHref prop removed from FilterToolbar.tsx',
);

// M3 · handleSendToTraffic async function declared with empty-guard early return
// and delegates to sendToTrafficAnalysis helper.
{
  const fn = clientSrc.match(/async function handleSendToTraffic\(\)[\s\S]*?\n  \}/)?.[0] ?? '';
  assert(
    /if \(!selectedDomainsForTraffic\.length\) return;/.test(fn) &&
      /await sendToTrafficAnalysis\(/.test(fn),
    'M3 · handleSendToTraffic guards empty selection + awaits sendToTrafficAnalysis',
  );
}

// M4 · handleSendToTraffic argument shape.
// batchNameHint is intentionally omitted at caller — helper today() default supplies the
// ISO-day suffix centrally (G-07 UI-law raw-ISO-date guard trip when caller-side
// .slice(0,10) shipped). The helper name becomes `ads-scanner ${today()}`.
{
  const fn = clientSrc.match(/async function handleSendToTraffic\(\)[\s\S]*?\n  \}/)?.[0] ?? '';
  assert(
    /source:\s*['"]ads-scanner['"]/.test(fn) &&
      /domains:\s*selectedDomainsForTraffic/.test(fn) &&
      !/batchNameHint/.test(fn),
    'M4 · call args: {source: "ads-scanner", domains: selectedDomainsForTraffic} · batchNameHint intentionally absent (helper default = `${source} ${today()}`)',
  );
}

// M5 · router.push on success + InlineToast on catch.
{
  const fn = clientSrc.match(/async function handleSendToTraffic\(\)[\s\S]*?\n  \}/)?.[0] ?? '';
  assert(
    /router\.push\(res\.url\)/.test(fn) &&
      /catch \(err\)/.test(fn) &&
      /show\(`Không gửi được sang Traffic Analysis: \$\{\(err as Error\)\.message\}`,\s*['"]error['"]\)/.test(fn),
    'M5 · success → router.push(res.url); catch → InlineToast error with endpoint message',
  );
}

// M6 · advertiser-view aggregation shape.
{
  const decl = clientSrc.match(/const selectedDomainsForTraffic[\s\S]*?;/)?.[0] ?? '';
  assert(
    /view === ['"]advertisers['"]/.test(decl) &&
      /ads\.filter\(\(a\) => selected\.has\(a\.advertiserId\)\)/.test(decl) &&
      /\.map\(\(a\) => a\.domain\)/.test(decl) &&
      /new Set/.test(decl),
    'M6 · advertiser view aggregates ads.filter(a=>selected.has(a.advertiserId)).map(a=>a.domain) deduped',
  );
}

// M7 · FilterToolbar button (not Link) with count-aware label.
{
  const trafficBtnFragment = toolbarSrc.match(/const trafficBtn[\s\S]*?:\s*null;/)?.[0] ?? '';
  assert(
    /<button[\s\S]*?onClick=\{p\.onSendToTraffic\}/.test(trafficBtnFragment) &&
      /Gửi \{p\.selectedDomainsForTrafficCount\} domain vào Traffic Analysis/.test(trafficBtnFragment),
    'M7 · FilterToolbar renders <button onClick={p.onSendToTraffic}> with count-aware Vietnamese label',
  );
}

// M8 · Button HIDDEN when count === 0 (ternary null branch).
{
  const trafficBtnFragment = toolbarSrc.match(/const trafficBtn[\s\S]*?:\s*null;/)?.[0] ?? '';
  assert(
    /p\.selectedDomainsForTrafficCount\s*>\s*0\s*\?[\s\S]*?:\s*null/.test(trafficBtnFragment),
    'M8 · trafficBtn ternary → null when count === 0 (HIDE, not disable)',
  );
}

// M9 · Traffic button rendered in BOTH view branches.
{
  // Locate the ads/domains fragment and the advertisers fragment, check each contains {trafficBtn}.
  const adsFrag = toolbarSrc.match(/\{\(p\.view === ['"]ads['"] \|\| p\.view === ['"]domains['"]\) && \([\s\S]*?\)\}/)?.[0] ?? '';
  const advFrag = toolbarSrc.match(/\{p\.view === ['"]advertisers['"] && \([\s\S]*?\)\}/)?.[0] ?? '';
  assert(
    /\{trafficBtn\}/.test(adsFrag) && /\{trafficBtn\}/.test(advFrag),
    'M9 · {trafficBtn} rendered in both ads/domains fragment AND advertisers fragment (Lane A amendment #3)',
  );
}

console.log(`\n[K-TRAFFIC-V2-INTAKE-β · ADSSCANNER-SEND] ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
