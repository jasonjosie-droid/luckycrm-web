// K-TRAFFIC-V2-HF-β · β-02 · Founder-viewer text conditional source-truth.
// Verifies the "Bạn là Leader nhưng chưa được Founder tick" hardcoded text
// now renders ONLY when viewerRoleForOwn === 'LEADER' — Founder never sees it.
//
// D264 · strip comment lines before source-matching literal strings.
//
// Guard chain — 8 assertion:
//   M1 · client Props type includes viewerRoleForOwn:string
//   M2 · component destructures viewerRoleForOwn from props
//   M3 · derives isLeaderRoleExactly from viewerRoleForOwn === 'LEADER'
//   M4 · "Bạn là Leader nhưng chưa được Founder tick" appears in source
//   M5 · that text is wrapped in && isLeaderRoleExactly guard (same JSX block)
//   M6 · a fallback branch handles forbidden-no-capability && !isLeaderRoleExactly (defense in depth)
//   M7 · page.tsx server wrapper passes viewerRoleForOwn prop to client
//   M8 · page.tsx derives viewerRoleForOwn from getEffectiveRole + session.isElevated

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = join(ROOT, 'src/app/(dash)/settings/enrichment-providers/EnrichmentProvidersClient.tsx');
const PAGE = join(ROOT, 'src/app/(dash)/settings/enrichment-providers/page.tsx');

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

console.log('\n▶ kt/K-TRAFFIC-V2-HF-β · β-02 · FOUNDER VIEWER TEXT · 8 assertion');

const rawClient = readFileSync(CLIENT, 'utf8');
const clientSrc = stripComments(rawClient);
const rawPage = readFileSync(PAGE, 'utf8');
const pageSrc = stripComments(rawPage);

assert(
  /viewerRoleForOwn:\s*string/.test(clientSrc),
  'M1 · Props type includes viewerRoleForOwn:string',
);
assert(
  /\{[^}]*viewerRoleForOwn[^}]*\}\s*:\s*Props/.test(clientSrc)
    || /function\s+\w+\s*\(\s*\{[^)]*viewerRoleForOwn/.test(clientSrc),
  'M2 · component destructures viewerRoleForOwn from Props',
);
assert(
  /isLeaderRoleExactly\s*=\s*viewerRoleForOwn\s*===\s*['"]LEADER['"]/.test(clientSrc),
  'M3 · derives isLeaderRoleExactly from viewerRoleForOwn === LEADER',
);
assert(
  /Bạn là Leader nhưng chưa được Founder tick/.test(clientSrc),
  'M4 · hardcoded Founder-tick text present in source',
);
const textIdx = clientSrc.indexOf('Bạn là Leader nhưng chưa được Founder tick');
const preceding = clientSrc.slice(Math.max(0, textIdx - 400), textIdx);
assert(
  /isLeaderRoleExactly/.test(preceding),
  'M5 · Founder-tick text sits behind isLeaderRoleExactly guard (same JSX block)',
);
assert(
  /forbidden-no-capability['"][^}]*&&\s*!isLeaderRoleExactly/.test(clientSrc),
  'M6 · fallback branch handles forbidden-no-capability && !isLeaderRoleExactly (defense in depth)',
);
assert(
  /<EnrichmentProvidersClient[\s\S]*?viewerRoleForOwn=\{viewerRoleForOwn\}/.test(pageSrc),
  'M7 · page.tsx passes viewerRoleForOwn prop to client',
);
assert(
  /session\.isElevated\s*\?\s*['"]SYSTEM['"]\s*:\s*\(?eff\.wsRole/.test(pageSrc)
    || /const viewerRoleForOwn\s*=\s*session\.isElevated/.test(pageSrc),
  'M8 · page.tsx derives viewerRoleForOwn from session.isElevated + eff.wsRole',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
