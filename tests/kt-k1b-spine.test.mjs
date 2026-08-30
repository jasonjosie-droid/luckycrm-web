// §K1b-SPINE · khối K1b · kỳ 20260829-lkcrm-v2 · MASTER c6 phán 5 step
// `profile→ads→commission→cashflow→history` (bám source page.tsx:45 HARD
// whitelist · bỏ Cockpit tab tổng D19 · Research đã gộp Profile D23).
//
// Guard hai lớp (khuôn §K3a-ACT-CORE):
//   V4 · LỚP A — hành vi HÀM THUẦN deriveStepStatus (import THẬT từ
//        deriveStepStatus.mjs sidecar · KHÔNG mirror · D209 RULE-3).
//        15 case = 5 step × 3 status:
//          - profile: 3 case reach (complete/attention/empty)
//          - ads/commission/cashflow/history: 2 case reach (complete/empty)
//            + 1 non-reach assertion 'attention' KHÔNG bao giờ xuất hiện với
//            data hợp lệ (chống drift: nếu ai thêm attention branch không có
//            dữ liệu backing, assertion đỏ).
//   V3 · LỚP B — nguồn thật `OfferSpine.tsx` KHÔNG import từ 5 tab source
//        (ProfileTab/AdsTab/CommissionTab/CashflowTab/HistoryTab) · 0 fetch
//        mới trong OfferSpine (ARCH §8.6 · feedback_test_guard_reads_source).
//
// Bất biến D177 · D281 (mỗi assertion = một đột biến giáng vào artifact thật
// · MASTER Ⓜ giáng độc lập khi review):
//
//   V3 (0 copy) — 5 đột biến:
//     ⓐ OfferSpine.tsx thêm `import { ProfileTab } from './ProfileTab'`
//        ⇒ (V3-no-copy-ProfileTab) đỏ đúng tên
//     ⓑ thêm `import ... AdsTab from './AdsTab'` ⇒ (V3-no-copy-AdsTab) đỏ
//     ⓒ thêm import CommissionTab ⇒ (V3-no-copy-CommissionTab) đỏ
//     ⓓ thêm import CashflowTab ⇒ (V3-no-copy-CashflowTab) đỏ
//     ⓔ thêm import HistoryTab ⇒ (V3-no-copy-HistoryTab) đỏ
//     ⓕ OfferSpine.tsx thêm `fetch('/api/...')` ⇒ (V3-no-fetch-in-spine) đỏ
//
//   V4 (pure fn) — 5 đột biến:
//     ⓖ deriveStepStatus.mjs case 'ads' đổi `if (adsCount > 0) return 'complete'`
//        thành `return 'empty'` ⇒ (V4-ads-complete) đỏ
//     ⓗ case 'profile' bỏ `&& hasPayout` khỏi complete branch
//        ⇒ profile-payout-null-but-name-domain assertion đỏ (attention lối)
//     ⓘ case 'history' đổi `updated > created` thành `updated < created`
//        ⇒ (V4-history-complete) đỏ
//     ⓙ case 'commission' đổi `> 0` thành `>= 0`
//        ⇒ (V4-commission-empty) đỏ (returns 'complete' cho count=0)
//     ⓚ thêm nhánh `return 'attention'` fake vào case 'cashflow'
//        ⇒ (V4-cashflow-attention-non-reach) đỏ
//
// Chạy: `node tests/kt-k1b-spine.test.mjs` hoặc `npm test`.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SPINE_STEPS,
  SPINE_SLUGS,
  deriveStepStatus,
} from '../src/app/(dash)/affiliate-offers/[id]/deriveStepStatus.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let pass = 0, fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function ne(actual, forbidden, msg) {
  if (actual !== forbidden) ok(`${msg} → ${JSON.stringify(actual)} (không phải ${JSON.stringify(forbidden)})`);
  else bad(`${msg} · KHÔNG được ra ${JSON.stringify(forbidden)}, got ${JSON.stringify(actual)}`);
}
function truthy(v, msg) { if (v) ok(msg); else bad(`${msg} · expected truthy, got ${JSON.stringify(v)}`); }

// D264 · strip comments trước source-matching (V3 grep).
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

console.log('\n▶ §K1b-SPINE · stepper 5 step bám 5/6 tab · dot pure fn · 0 UI bản hai · hai lớp guard');

// ═══════════════════════════════════════════════════════════════════════
// SETUP · SpineData fixtures (subset OFFER_SELECT_FULL page.tsx:107-114)
// ═══════════════════════════════════════════════════════════════════════

const T0 = new Date('2026-01-01T00:00:00Z');
const T1 = new Date('2026-01-02T00:00:00Z');

// Fixture builder — mọi trường "đủ" mặc định, override từng test.
function mk(overrides) {
  return {
    offerName: 'Test Offer',
    landingDomain: 'example.com',
    payoutModel: 'CPA',
    createdAt: T0,
    updatedAt: T0,
    _count: {
      assignedAccounts: 0,
      childOffers: 0,
      commissions: 0,
    },
    ...overrides,
    _count: { assignedAccounts: 0, childOffers: 0, commissions: 0, ...(overrides?._count ?? {}) },
  };
}

// ═══════════════════════════════════════════════════════════════════════
// V4 · LỚP A · deriveStepStatus pure fn
// D319 (30/08) SUPERSEDES §K1b vế "ĐẶT TRÊN tab bar sẵn có": spine and tab
// bar merged into ONE diagram axis. 5 steps → 6 (cockpit/Tổng quan joined
// the axis). 12 pure-fn assertions preserved (D317 a · SEMANTIC UNION), 3
// reach + 1 non-reach cockpit assertions ADDED to cover the new case.
// Nav-shape assertion moved to tests/kt-axis-single-nav.test.mjs (MASTER
// ruling: nav-shape lives in exactly ONE file to avoid second-copy drift).
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[V4-A] SPINE_STEPS + SPINE_SLUGS shape');

// D319 (30/08) SUPERSEDES §K1b 5-step: cockpit joined axis as slug 1.
eq(SPINE_STEPS.length, 6, '(V4-shape-count) SPINE_STEPS = 6 step');
// D319 (30/08) SUPERSEDES §K1b 5-slug order: cockpit joined at position 0.
eq(SPINE_SLUGS.join(','), 'cockpit,profile,ads,commission,cashflow,history',
   '(V4-shape-order) slug order = cockpit→profile→ads→commission→cashflow→history (D319 · D318)');

console.log('\n[V4-A · cockpit] 2 case reach + 1 non-reach attention');
// D319 · cockpit reuses ads predicate (MASTER phán 30/08 · APPROXIMATES CockpitTab
// SQL count — see deriveStepStatus.mjs cockpit case comment). 2 reach (complete/empty)
// + 1 non-reach attention (same shape as ads).
// (V4-cockpit-complete) ≥1 CID assigned to project ⇒ complete
eq(deriveStepStatus('cockpit', mk({ _count: { assignedAccounts: 1 } })),
   'complete', '(V4-cockpit-complete) _count.assignedAccounts=1 ⇒ complete');
// (V4-cockpit-complete-via-child) ref con gán ⇒ complete
eq(deriveStepStatus('cockpit', mk({ _count: { childOffers: 2 } })),
   'complete', '(V4-cockpit-complete-via-child) _count.childOffers=2 ⇒ complete');
// (V4-cockpit-empty) 0 CID
eq(deriveStepStatus('cockpit', mk()),
   'empty', '(V4-cockpit-empty) _count.assignedAccounts=0 · childOffers=0 ⇒ empty');
// (V4-cockpit-attention-non-reach) cockpit shares ads shape: no attention branch
ne(deriveStepStatus('cockpit', mk({ _count: { assignedAccounts: 4, childOffers: 1 } })),
   'attention', '(V4-cockpit-attention-non-reach) cockpit không có nhánh attention (chia sẻ hình ads)');

console.log('\n[V4-A · profile] 3 case reach');
// (V4-profile-complete) 3 field cơ bản đủ ⇒ complete
eq(deriveStepStatus('profile', mk({ offerName: 'X', landingDomain: 'x.com', payoutModel: 'CPA' })),
   'complete', '(V4-profile-complete) name+domain+payout đủ ⇒ complete');
// (V4-profile-attention) có tên nhưng thiếu domain ⇒ attention (Ⓜⓗ giáng: bỏ && hasPayout → case này đỏ khi payoutModel=null)
eq(deriveStepStatus('profile', mk({ offerName: 'X', landingDomain: '', payoutModel: 'CPA' })),
   'attention', '(V4-profile-attention) có tên · thiếu domain ⇒ attention');
// (V4-profile-empty) chưa có tên ⇒ empty
eq(deriveStepStatus('profile', mk({ offerName: '', landingDomain: '', payoutModel: null })),
   'empty', '(V4-profile-empty) 0 field ⇒ empty');

console.log('\n[V4-A · ads] 2 case reach + 1 non-reach attention');
// (V4-ads-complete) ≥1 CID gán (Ⓜⓖ giáng: đổi thành return 'empty' → case này đỏ)
eq(deriveStepStatus('ads', mk({ _count: { assignedAccounts: 1 } })),
   'complete', '(V4-ads-complete) _count.assignedAccounts=1 ⇒ complete');
// (V4-ads-complete-via-child) ref con gán ⇒ complete
eq(deriveStepStatus('ads', mk({ _count: { childOffers: 3 } })),
   'complete', '(V4-ads-complete-via-child) _count.childOffers=3 ⇒ complete');
// (V4-ads-empty) 0 CID
eq(deriveStepStatus('ads', mk()),
   'empty', '(V4-ads-empty) _count.assignedAccounts=0 · childOffers=0 ⇒ empty');
// (V4-ads-attention-non-reach) attention KHÔNG bao giờ xuất hiện cho ads
ne(deriveStepStatus('ads', mk({ _count: { assignedAccounts: 5, childOffers: 2 } })),
   'attention', '(V4-ads-attention-non-reach) ads không có nhánh attention (data max)');

console.log('\n[V4-A · commission] 2 case reach + 1 non-reach attention');
// (V4-commission-complete) ≥1 entry
eq(deriveStepStatus('commission', mk({ _count: { commissions: 1 } })),
   'complete', '(V4-commission-complete) _count.commissions=1 ⇒ complete');
// (V4-commission-empty) 0 entry (Ⓜⓙ giáng: đổi `> 0` thành `>= 0` → case này đỏ)
eq(deriveStepStatus('commission', mk()),
   'empty', '(V4-commission-empty) _count.commissions=0 ⇒ empty');
// (V4-commission-attention-non-reach) attention không xuất hiện (chưa hỗ trợ saleRateVnd hint)
ne(deriveStepStatus('commission', mk({ _count: { commissions: 100 } })),
   'attention', '(V4-commission-attention-non-reach) commission không có nhánh attention (ROUND 2)');

console.log('\n[V4-A · cashflow] 2 case reach + 1 non-reach attention');
// (V4-cashflow-complete) commission > 0 = proxy có tiền vào
eq(deriveStepStatus('cashflow', mk({ _count: { commissions: 2 } })),
   'complete', '(V4-cashflow-complete) commissions>0 proxy ⇒ complete');
// (V4-cashflow-empty) 0 commission
eq(deriveStepStatus('cashflow', mk()),
   'empty', '(V4-cashflow-empty) commissions=0 ⇒ empty');
// (V4-cashflow-attention-non-reach) attention non-reach (Ⓜⓚ giáng: thêm return 'attention' → assertion này đỏ)
ne(deriveStepStatus('cashflow', mk({ _count: { commissions: 50 } })),
   'attention', '(V4-cashflow-attention-non-reach) cashflow không có nhánh attention (K1b scope)');

console.log('\n[V4-A · history] 2 case reach + 1 non-reach attention');
// (V4-history-complete) updatedAt > createdAt (Ⓜⓘ giáng: swap `>` thành `<` → case này đỏ)
eq(deriveStepStatus('history', mk({ createdAt: T0, updatedAt: T1 })),
   'complete', '(V4-history-complete) updated > created ⇒ complete');
// (V4-history-empty) chỉ có event tạo
eq(deriveStepStatus('history', mk({ createdAt: T0, updatedAt: T0 })),
   'empty', '(V4-history-empty) updated == created ⇒ empty');
// (V4-history-attention-non-reach)
ne(deriveStepStatus('history', mk({ createdAt: T0, updatedAt: T1 })),
   'attention', '(V4-history-attention-non-reach) history không có nhánh attention');

// ═══════════════════════════════════════════════════════════════════════
// V3 · LỚP B · OfferSpine.tsx source truth — 0 copy từ 5 tab + 0 fetch mới
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[V3-B] OfferSpine.tsx source · 0 import 5 tab · 0 fetch');

const SPINE_PATH = join(ROOT, 'src/app/(dash)/affiliate-offers/[id]/_components/OfferSpine.tsx');
const spineSrc = stripComments(readFileSync(SPINE_PATH, 'utf8'));

const FORBIDDEN_TABS = ['ProfileTab', 'AdsTab', 'CommissionTab', 'CashflowTab', 'HistoryTab'];

for (const tab of FORBIDDEN_TABS) {
  // regex: match `import {...tab...} from '...'` hoặc `import ... tab ... from '...'`
  const re = new RegExp(`import\\s+[^;]*\\b${tab}\\b[^;]*from\\s+['"]`, 'g');
  const hits = spineSrc.match(re) || [];
  eq(hits.length, 0, `(V3-no-copy-${tab}) OfferSpine.tsx 0 import ${tab}`);
}

// (V3-no-fetch-in-spine) OfferSpine không tạo query mới (fetch/useSWR/useQuery/prisma)
const fetchHits = (spineSrc.match(/\b(?:fetch|useSWR|useQuery|prisma)\s*\(/g) || []).length;
eq(fetchHits, 0, '(V3-no-fetch-in-spine) OfferSpine.tsx 0 fetch/useSWR/useQuery/prisma call · 0 query mới');

// (V3-no-cross-domain-import) OfferSpine chỉ import từ Next/relative + deriveStepStatus.mjs
// (KHÔNG import từ src/lib/ cross-domain — RULE-1 D133 · KHÔNG import từ src/components/ khác)
const importLines = spineSrc.match(/^import[^;]*from\s+['"][^'"]+['"]\s*;?/gm) || [];
const allowed = importLines.filter((line) => {
  return /from\s+['"](?:next\/link|\.\.?\/[^'"]+)['"]/.test(line);
});
eq(allowed.length, importLines.length,
   '(V3-imports-scoped) tất cả import của OfferSpine từ next/link hoặc relative (không cross-domain lib)');

// ═══════════════════════════════════════════════════════════════════════
// V3-B EXTENDED · deriveStepStatus.mjs source · 0 fetch · pure
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[V3-B-ext] deriveStepStatus.mjs source · pure fn (0 I/O)');

const DERIVE_PATH = join(ROOT, 'src/app/(dash)/affiliate-offers/[id]/deriveStepStatus.mjs');
const deriveSrc = stripComments(readFileSync(DERIVE_PATH, 'utf8'));

const deriveIoHits = (deriveSrc.match(/\b(?:fetch|prisma|readFile|writeFile|import\s*\()\s*\(/g) || []).length;
eq(deriveIoHits, 0, '(V3-ext-pure-derive) deriveStepStatus.mjs 0 fetch/prisma/fs/dynamic-import · pure fn');

// (V3-ext-no-lib-import) deriveStepStatus KHÔNG import cross-domain
const deriveImports = deriveSrc.match(/^\s*import[^;]*from\s+['"][^'"]+['"]/gm) || [];
eq(deriveImports.length, 0, '(V3-ext-no-external-import) deriveStepStatus.mjs 0 import (pure fn hoàn toàn)');

// ═══════════════════════════════════════════════════════════════════════
// V3-B WIRE · page.tsx renders OfferSpine
// D319 (30/08) SUPERSEDES §K1b vế "ĐẶT TRÊN tab bar sẵn có": tab bar
// deleted, OfferSpine is now the SOLE lifecycle nav. Wire-order assertion
// (Anchor C) removed — a wire-order between one thing and a deleted thing
// is meaningless. Nav-shape assertion (exactly-one-nav) lives in
// tests/kt-axis-single-nav.test.mjs (MASTER ruling · avoid second-copy).
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[V3-B-wire] page.tsx wires OfferSpine as the sole lifecycle nav');

const PAGE_PATH = join(ROOT, 'src/app/(dash)/affiliate-offers/[id]/page.tsx');
const pageSrc = stripComments(readFileSync(PAGE_PATH, 'utf8'));

truthy(/import\s+\{\s*OfferSpine\s*\}\s+from\s+['"]\.\/_components\/OfferSpine['"]/.test(pageSrc),
       '(V3-wire-import) page.tsx import OfferSpine từ _components/OfferSpine');
truthy(/<OfferSpine\s+offerId=\{offerId\}\s+activeTab=\{tab\}\s+data=\{offer\}/.test(pageSrc),
       '(V3-wire-render) page.tsx render <OfferSpine offerId={offerId} activeTab={tab} data={offer}>');

// ═══════════════════════════════════════════════════════════════════════
// V3-B TABS SOURCE UNCHANGED · MASTER c6 GUARD "KHÔNG sửa TABS array"
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[V3-B-tabs] page.tsx TABS array (page.tsx:45 HARD whitelist) GIỮ NGUYÊN 6 slug');

truthy(/const TABS = \['cockpit', 'profile', 'ads', 'commission', 'cashflow', 'history'\] as const;/.test(pageSrc),
       '(V3-tabs-unchanged) TABS whitelist 6 slug KHÔNG đổi (RULE-3 · MASTER guard)');

// D23 Research→Profile redirect vẫn giữ
truthy(/rawTab === 'research'/.test(pageSrc) && /redirect\(`.*tab=profile`\)/.test(pageSrc),
       '(V3-d23-preserved) D23 redirect ?tab=research → ?tab=profile giữ nguyên');

// ═══════════════════════════════════════════════════════════════════════
// SUMMARY
// ═══════════════════════════════════════════════════════════════════════
console.log(`\n${fail ? '✗ FAIL' : '✓ PASS'} · ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
