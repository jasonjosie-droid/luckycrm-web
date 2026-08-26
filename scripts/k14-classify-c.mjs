// K14 classifier · rổ C — §K14-EVIDENCE sổ phán.
// Đọc:  src/lib/pandora/atlas-edges.ndjson + plans/…/K14_DOORS_VERDICTS.ndjson
// Ghi:  plans/…/K14_EDGES_c.ndjson + plans/…/K14_LAU_c.md
// Chạy: mỗi khi atlas đổi (cùng nhịp `npm run pandora:atlas`) qua `npm run k14:classify`.
// Vì sao tồn tại: phán 5 verdict ARCH §3 cho cạnh rổ C = complement(K14a ∪
// K14b) — mọi miền còn lại. Complement: tương lai atlas thêm miền mới, rổ C
// tự bắt (không bỏ sót). Thân classifier ở `lib/k14-classify-core.mjs`; danh
// sách miền ở `lib/k14-domains.mjs`. Script này chỉ khai preread miền +
// filter + gọi runClassifier + log (§K14-EVIDENCE V5-refactor).

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runClassifier, logStats, buildPaths, edgeDomainOf, readNdjson } from './lib/k14-classify-core.mjs';
import { K14A_DOMAINS, K14B_DOMAINS } from './lib/k14-domains.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'); // lucky-crm/
const paths = buildPaths(ROOT, 'c');

// Preread atlas để tính seen-domains ⇒ scopeLabel có số miền đúng ngay khi
// runClassifier build LAU. Chi phí nhỏ (1 lần đọc thêm ~1200 rows).
const seenDomains = new Set();
for (const e of readNdjson(paths.edgesNdjsonPath)) {
  if (e.kind === 'boundary') continue;
  const d = edgeDomainOf(e.from, e.fromType);
  if (K14A_DOMAINS.has(d) || K14B_DOMAINS.has(d)) continue;
  seenDomains.add(d);
}

logStats(
  runClassifier({
    ROOT,
    ...paths,
    label: 'K14c',
    lauTitle: `# K14_LAU_c — ỨNG VIÊN LẬU rổ c · sinh lại tại HEAD hiện tại`,
    scopeLabel: `Rổ K14c · complement(K14a ∪ K14b) · ${seenDomains.size} miền`,
    scopeMemberDesc: 'rổ c (page/lib/component)',
    headLabel: 'complement(K14a ∪ K14b)',
    filterEdge: (e) => {
      if (e.kind === 'boundary') return false;
      const d = edgeDomainOf(e.from, e.fromType);
      return !K14A_DOMAINS.has(d) && !K14B_DOMAINS.has(d);
    },
  }),
  {
    label: 'K14c',
    headLabel: 'complement(K14a ∪ K14b)',
    scopedLabelSuffix: `miền: ${seenDomains.size}`,
    showDedupe: true,
    lauFilename: 'K14_LAU_c.md',
    outEdges: paths.outEdges,
    outLau: paths.outLau,
  },
);
