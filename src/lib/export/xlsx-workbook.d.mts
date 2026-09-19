// Type sidecar for xlsx-workbook.mjs · §NÂNG-LUẬT #8 HARD parity.

export type WorkbookColumn<T> = {
  header: string;
  value: (row: T) => string | number | boolean | Date | null | undefined;
  /** Optional character-width hint for the column. Defaults to max(header+2, 12). */
  width?: number;
};

export declare function buildWorkbook<T>(
  rows: T[],
  columns: WorkbookColumn<T>[],
  sheetName: string,
): Buffer;

export declare function xlsxResponse(
  filenameStem: string,
  buffer: Buffer,
): Response;
