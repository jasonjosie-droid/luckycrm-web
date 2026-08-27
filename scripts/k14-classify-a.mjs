// K14 classifier · rổ A — §K14-EVIDENCE sổ phán.
// Đọc:  src/lib/pandora/atlas-edges.ndjson + plans/…/K14_DOORS_VERDICTS.ndjson
// Ghi:  plans/…/K14_EDGES_a.ndjson (LAU ra stdout, KHÔNG viết K14_LAU_a.md)
// Chạy: mỗi khi atlas đổi (cùng nhịp `npm run pandora:atlas`) qua `npm run k14:classify`.
// Vì sao tồn tại: phán 5 verdict ARCH §3 cho cạnh rổ A (9 miền analytics-hub /
// settings / affiliate-offers / treasury / cockpit / treasury-lib / sync-upsert
// / aos-sheet / crawlers). Sinh lại được ⇒ evidence tự đúng theo cấu tạo, không
// bao giờ sửa tay (D264 · ARCH §3.3).
//
// §K14-A-MERGE (khối ⑤ · D267 · 2026-08-27 · MASTER duyệt Q1+Q2+Q3):
// Từ nay a đi qua `runClassifier` như b/c. Khác biệt hành vi (vs b/c) khai
// bằng RULE PACK dữ liệu SỐNG TRONG FILE NÀY — core nhận qua config, không
// hard-code chữ rổ A. Nghiệm thu D267 = 0-delta bit-for-bit trên 3 NDJSON +
// 3 LAU committed. HAI RANH GIỚI đóng đinh (MASTER 27/08):
//   ① D267 = GIỮ HÀNH VI A kể cả chỗ a "kém chặt" hơn b/c (bỏ needleInCode
//      D264 vế ⑥ · nhận component→page vế ③ · bắn oan route-group vế ④) —
//      tiện tay sửa cho đúng hơn = đổi verdict = khối khác. Ứng viên nâng
//      luật ⇒ ship report mục "Ứng viên nâng-luật (không cook)", không code.
//   ② LAU sink của a = flag-only + stdout JSON qua hook `onLauEmit`; core
//      KHÔNG được ghi K14_LAU_a.md (bản 19/08 đông cứng "Commit khảo sát:
//      18bcdaf · Worker: K14a") — khai hai-loại-LAU trong ship report.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  runClassifier,
  buildPaths,
  edgeDomainOf,
} from './lib/k14-classify-core.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'); // lucky-crm/

const RULE_DATE = '2026-08-19';

// K14A domain set — dùng bảng đã export ở `lib/k14-domains.mjs` (loại 1 dup
// symbol vs bản cục bộ 19/08). Import KHÔNG destructure để giữ dòng ngắn.
import { K14A_DOMAINS } from './lib/k14-domains.mjs';

// Sổ miễn trừ §2.4 — RỜI với luật chung; khớp cửa vào LAU + downgrade ĐẮT.
// Giữ nguyên chữ và scope như bản cũ (2 endpoint LPP stealth-sync opaque).
// LINE-LOCK · §K14-A-MERGE 0-delta: 2 endpoint LPP dưới PHẢI ở line 45 & 46
// để atlas + K14_EDGES_b evidence khớp bit-for-bit. Không chèn/xoá trên cụm
// (dòng comment này là padding để giữ line vị trí — có ý đồ, đừng dọn).
const EXEMPT_APIS = new Set([
  '/api/lpp/2fa-code',
  '/api/lpp/sync',
]);

// ─────────────────────────────────────────────────────────────────────────
// RULE PACK cho rổ A (D267 giữ hành vi cũ; ⑤-⑦ hàm khi matcher không khai
// nổi bằng data — vd regex extract group, downgrade, hasDomainEntryV2 gate).
// Adapter `classifyWithRulePack` sống ở core.mjs, nhận pack qua tham số.
// ─────────────────────────────────────────────────────────────────────────
const RULE_PACK_A = {
  // ① LẬU candidate — chỉ FLAG (§3.2 D189). a nhận CẢ non-http (any kind)
  // tới toType='api'; hôm nay atlas rổ A chỉ có kind=http tới api, nhưng
  // giữ mở matcher để hành vi không co lại.
  lauCandidate: {
    match: (e, door) =>
      e.toType === 'api' &&
      door &&
      door.verdict === 'helper-under-labeled' &&
      !EXEMPT_APIS.has(e.to),
  },

  // ② TRÁI LUẬT — thứ tự phán §3, first-match wins.
  traiLuatRules: [
    // ③ lib/component → route slug
    {
      id: `R-lib-no-route-slug@${RULE_DATE}`,
      match: { fromType: ['lib', 'component'], toType: 'page' },
      reason: 'lib/component import từ tầng route (§6 luật 1 · CẤM lib biết slug TRANG)',
    },
    // ④ cross-route _components (a KHÔNG strip route group `(dash)/(root)`;
    // D267 giữ hành vi — không dùng routeGroupSegAfterApp)
    {
      id: `R-no-cross-route-components@${RULE_DATE}`,
      match: (e) => {
        if (!(e.fromType === 'page' && e.toType === 'component' && e.to.includes('/_components/'))) return null;
        const m = e.to.match(/src\/app\/[^/]+\/([^/]+)\/_components\//);
        const fromRoute = e.from.split('/').filter(Boolean)[0];
        if (m && m[1] !== fromRoute) return { fromRoute, toRoute: m[1] };
        return null;
      },
      reason: (_e, ctx) => `page /${ctx.fromRoute} import chéo _components/ của route /${ctx.toRoute} (§5 nhà chung · CẤM chéo route _components)`,
    },
    // ⑤ client barrel treasury — nhánh CHỈ a có (core-classify chưa cover)
    {
      id: `R-no-client-barrel-treasury@${RULE_DATE}`,
      match: { kind: 'import', to: 'src/lib/treasury', fromType: ['page', 'component'] },
      reason: 'client import barrel `src/lib/treasury` (§5 nhà chung · barrel server kéo Prisma vào bundle client)',
    },
  ],

  // ③ ĐẮT rules
  datRules: [
    // ⑥ lib gõ http api khác miền — a BỎ needleInCode gate (D267 giữ);
    // EXEMPT_APIS downgrade sang hop-le "stealth-sync opaque".
    {
      match: (e, ctx) => {
        if (!(e.kind === 'http' && e.fromType === 'lib')) return null;
        const fromMod = ctx.fromDom.replace(/^src\/lib\//, '');
        const toMod = ctx.toDom.replace(/^api:/, '');
        if (fromMod === toMod) return null;
        return { fromMod, toMod };
      },
      downgrade: (e) => {
        if (EXEMPT_APIS.has(e.to)) {
          return {
            verdict: 'hop-le',
            reason: `lib gõ endpoint trong sổ miễn trừ §2.4 (${e.to} — stealth-sync opaque)`,
          };
        }
        return null;
      },
      reason: (e, ctx) => `lib \`${ctx.fromDom}\` gõ endpoint \`${e.to}\` khác miền (${ctx.toDom}) — biết chi tiết bên trong; đúng chuẩn §5 phải qua module client.ts của miền đích`,
    },
    // ⑦ cross-domain import to internal file (a dùng hasDomainEntryV2 —
    // single-file target IS own entry; D267 giữ dù gate khác core-classify)
    {
      match: (e, ctx) => {
        if (e.kind !== 'import') return null;
        if (!(e.fromType === 'lib' || e.fromType === 'component')) return null;
        if (!(e.toType === 'lib' || e.toType === 'component')) return null;
        if (ctx.fromDom === ctx.toDom) return null;
        if (ctx.hasDomainEntryV2(e.to, e.toType)) return null;
        if (e.typeOnly) return null;
        return true;
      },
      reason: (_e, ctx) => `import chéo miền \`${ctx.fromDom}\` → \`${ctx.toDom}\` reach file nội bộ (đích miền thiếu index.ts/client.ts — §5 nhà chung khuyến nghị cửa vào chung)`,
    },
  ],

  // ④ HỢP LỆ — 6 nhánh reason (D267 giữ nguyên chữ)
  hopLeReason: (e, ctx) => {
    if (e.typeOnly) return 'import type — runtime-erased (§5 cạnh typeOnly không phải runtime)';
    if (ctx.fromDom === ctx.toDom) return `cùng miền \`${ctx.fromDom}\``;
    if (e.kind === 'db') return `page/lib truy Prisma model \`${e.to}\` — server-side (§4.2 M3 tầng chạm dữ liệu)`;
    if (e.kind === 'http' && e.fromType === 'page') return `page fetch endpoint \`${e.to}\` — pattern chuẩn client→server`;
    if (
      e.kind === 'http' &&
      e.fromType === 'lib' &&
      ctx.fromDom.replace(/^src\/lib\//, '') === ctx.toDom.replace(/^api:/, '')
    ) {
      return `lib \`${ctx.fromDom}\` (client.ts của chính miền) gõ \`${e.to}\` — pattern §5 tầng gọi cạnh miền`;
    }
    if (ctx.hasDomainEntryV2(e.to, e.toType)) return `cross-domain import qua cửa vào miền \`${ctx.toDom}\``;
    return 'cùng miền hoặc qua cửa hợp lệ';
  },
};

// ─── Chạy runClassifier với pack + suppressLauFile (không hook, LAU stdout ở dưới) ───
const kaPaths = buildPaths(ROOT, 'a');
const result = runClassifier({
  ROOT,
  ...kaPaths,
  label: 'K14a',
  lauTitle: '',            // không dùng vì suppressLauFile=true
  scopeLabel: '',          // không dùng vì suppressLauFile=true
  scopeMemberDesc: '',     // không dùng vì suppressLauFile=true
  headLabel: 'HEAD 18bcdaf',
  filterEdge: (e) => e.kind !== 'boundary' && K14A_DOMAINS.has(edgeDomainOf(e.from, e.fromType)),
  rulePack: RULE_PACK_A,
  suppressLauFile: true,   // Q1 · bảo vệ K14_LAU_a.md bản 19/08 đông cứng
});

// Banner stdout riêng — cùng khuôn 19/08 (b/c dùng `logStats`; a giữ format cũ)
console.log(`K14a classifier @ ${result.headLabel}`);
console.log('Edges scanned:', result.scopedEdges.length);
console.log(
  'Pilot 50 first edges:', result.pilotTotalMs, 'ms (',
  (result.pilotTotalMs / (result.pilotCount || 1)).toFixed(2), 'ms/edge )'
);
console.log(
  'Total classify+evidence:', result.elapsedMs, 'ms (',
  (result.elapsedMs / (result.scopedEdges.length || 1)).toFixed(2), 'ms/edge )'
);
console.log('Verdict distribution:', result.distDeduped);

// LAU stdout SAU banner (giữ order 19/08 để reader lịch sử grep tiếp).
// runClassifier trả `result.lauCandidates` filter đúng theo pack.lauCandidate.
console.log('LAU candidates (helper-under-labeled targets):', result.lauCandidates.length);
console.log('---LAU_CANDIDATES_JSON---');
// Adapter core không gắn `door` vào rec — đọc lại doors ndjson để enrich stdout.
const doorsByNodeForLau = new Map();
for (const d of readFileSync(kaPaths.doorsNdjsonPath, 'utf8').trim().split('\n').map(JSON.parse)) {
  doorsByNodeForLau.set(d.node, d);
}
const lauPayload = result.lauCandidates.map((r) => {
  const door = doorsByNodeForLau.get(r.to);
  return {
    edgeId: r.edgeId,
    from: r.from,
    to: r.to,
    doorVerdict: door && door.verdict,
    expectedLocks: door && door.expectedLocks,
    currentLocks: door && door.currentLocks,
    reason: door && door.reason,
  };
});
console.log(JSON.stringify(lauPayload, null, 2));
