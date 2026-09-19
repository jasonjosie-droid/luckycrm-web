// K-MONEY-GRAIN kỳ 4 · M2 · γ · POST /api/commission/manual widened to accept
// refLinkId? + participationId? (D424 SUPERSEDES D137 · Cách A · D079). Legacy
// paths (offerId / offerName) still functional; new inputs are workspace-scoped
// + verified against the resolved offer before create.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const not = (s, needle, m) => !(typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — unexpected ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-MONEY-GRAIN kỳ 4 M2 · commission writer refLinkId widen');

const src = READ('src/app/api/commission/manual/route.ts');

console.log('\n(a) ManualBody widen · refLinkId? + participationId?');
has(src, 'refLinkId?: number', 'ManualBody accepts refLinkId? (nullable number)');
has(src, 'participationId?: number', 'ManualBody accepts participationId? (nullable number)');
has(src, 'D424', 'body block references D424 grain-shift record');
has(src, 'Cách A', 'body block cites Cách A discipline (D079 pre-golive)');

console.log('\n(b) Legacy paths preserved (Cách A)');
has(src, 'offerId?: number', 'offerId? still accepted (legacy path)');
has(src, 'offerName?: string', 'offerName? still accepted (legacy fallback)');
has(src, "checkApiRole('LEADER')", 'role gate LEADER+ preserved');
has(src, 'rateLimitCheck', 'rate limit still enforced BEFORE parse');
has(src, "'missing-offerId-or-offerName'", 'offerId/offerName mutual requirement preserved');

console.log('\n(c) IDOR guards on refLink + participation');
has(src, 'refLink-not-visible', 'refLink workspace mismatch → 400 refLink-not-visible');
has(src, 'refLink-offer-mismatch', 'refLink.participation.offerId ≠ offer.id → 400');
has(src, 'participation-refLink-mismatch', 'explicit participationId ≠ link.participationId → 400');
has(src, 'participation-not-visible', 'participation workspace mismatch → 400');
has(src, 'participation-offer-mismatch', 'participation.offerId ≠ offer.id → 400');

console.log('\n(d) Resolve chain: refLinkId → participationId + viaCodeAtRecord');
has(src, 'let refLinkId: number | null = null', 'refLinkId defaults null');
has(src, 'let participationId: number | null = null', 'participationId defaults null');
has(src, 'let viaCodeAtRecord: string | null = null', 'viaCodeAtRecord defaults null');
has(src, 'currentViaCode', 'refLink.currentViaCode read for viaCodeAtRecord freeze');
has(src, 'prisma.refLink.findFirst', 'refLink lookup scoped by workspaceId');
has(src, 'prisma.offerProfileParticipation.findFirst', 'participation lookup scoped by workspaceId');

console.log('\n(e) prisma.commissionEntry.create data widened');
// Three-tuple stored on create.
has(src, /refLinkId,\s*\n?\s*participationId,\s*\n?\s*viaCodeAtRecord,/, 'create data includes refLinkId + participationId + viaCodeAtRecord tuple');

console.log('\n(f) Audit / activity trail propagates new fields');
has(src, 'refLinkId, participationId', 'emitActivity payload carries refLinkId + participationId');

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
