// K-MONEY-GRAIN kỳ 4 · M1 · γ (w-money-g · 2026-09-20) · shared workbook
// builder for the 5-door CSV→XLSX conversion (accounts · alerts · audit-log ·
// campaigns · employees). Consumers keep their per-endpoint role gate +
// workspace scope; this helper owns only column projection + workbook build
// + response emit. .mjs runtime + .d.mts sidecar per §NÂNG-LUẬT #8 HARD.
//
// D275 hai-cửa: `import 'server-only'` keeps this out of any client bundle.
// The 5 endpoint routes touching Prisma remain the sole data-boundary hop;
// this file has zero Prisma dependency by design.
//
// Unification debt (K-EXPORT-XLSX-UNIFY · kỳ 6+): kỳ 3 β route
// src/app/api/affiliate-profiles/export.xlsx uses inline XLSX.utils.* calls
// (pre-helper pattern) — left untouched per Master 9 phán 20/09 to keep
// β contract stable through the chain-merge collapse window.
//
// Shape parity with legacy CsvColumn<T>: WorkbookColumn<T> is a superset —
// same {header, value(row)} core plus an optional `width` char hint. Existing
// COLUMNS arrays can be reused verbatim after the type import swap.

import 'server-only';
import * as XLSX from 'xlsx';

export function buildWorkbook(rows, columns, sheetName) {
  const data = [
    columns.map((c) => c.header),
    ...rows.map((r) =>
      columns.map((c) => {
        const v = c.value(r);
        if (v == null) return '';
        if (v instanceof Date) return v.toISOString();
        return v;
      }),
    ),
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = columns.map((c) => ({
    wch: c.width ?? Math.max(String(c.header).length + 2, 12),
  }));
  const wb = XLSX.utils.book_new();
  const safeSheetName = String(sheetName).slice(0, 31).replace(/[/\\?*:\[\]]/g, '_') || 'Sheet1';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

export function xlsxResponse(filenameStem, buffer) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filenameStem}-${stamp}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
