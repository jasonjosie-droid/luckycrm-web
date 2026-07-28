export type CsvColumn<T> = { header: string; value: (row: T) => unknown };

function escape(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s: string;
  if (value instanceof Date) s = value.toISOString();
  else if (typeof value === 'object') {
    try { s = JSON.stringify(value); } catch { s = String(value); }
  } else s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function buildCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const header = columns.map((c) => escape(c.header)).join(',');
  const lines = rows.map((r) => columns.map((c) => escape(c.value(r))).join(','));
  return '﻿' + [header, ...lines].join('\n');
}

export function csvResponse(filenameStem: string, body: string): Response {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filenameStem}-${stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
