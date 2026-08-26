// K14 classifier · rổ B — §K14-EVIDENCE sổ phán.
// Đọc:  src/lib/pandora/atlas-edges.ndjson + plans/…/K14_DOORS_VERDICTS.ndjson
// Ghi:  plans/…/K14_EDGES_b.ndjson + plans/…/K14_LAU_b.md
// Chạy: mỗi khi atlas đổi (cùng nhịp `npm run pandora:atlas`) qua `npm run k14:classify`.
// Vì sao tồn tại: phán 5 verdict ARCH §3 cho cạnh rổ B (25 miền: scripts + 13
// page + 5 lib folder + 5 lib file + 2 component). Thân classifier ở
// `lib/k14-classify-core.mjs`; danh sách miền ở `lib/k14-domains.mjs`. Script
// này chỉ khai filter + gọi runClassifier + log (§K14-EVIDENCE V5-refactor).

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runClassifier, logStats, buildPaths, edgeDomainOf } from './lib/k14-classify-core.mjs';
import { K14B_DOMAINS } from './lib/k14-domains.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'); // lucky-crm/

logStats(
  runClassifier({
    ROOT,
    ...buildPaths(ROOT, 'b'),
    label: 'K14b',
    lauTitle: `# K14_LAU_b — ỨNG VIÊN LẬU rổ b · HEAD 18bcdaf`,
    scopeLabel: `Rổ K14b · ${K14B_DOMAINS.size} miền`,
    scopeMemberDesc: 'rổ b (page/lib/script)',
    headLabel: 'HEAD 18bcdaf',
    filterEdge: (e) => e.kind !== 'boundary' && K14B_DOMAINS.has(edgeDomainOf(e.from, e.fromType)),
  }),
  { showDedupe: false, lauFilename: 'K14_LAU_b.md' },
);
