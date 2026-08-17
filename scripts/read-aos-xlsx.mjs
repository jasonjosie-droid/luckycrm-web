// Đọc AffiliateOS.xlsx — bản COPY chuẩn cho K7c (D134/D138).
// Chức năng:
//   node scripts/read-aos-xlsx.mjs <path>            → dump rows (mặc định 30 dòng)
//   node scripts/read-aos-xlsx.mjs <path> --limits   → đo 2 ngưỡng D138a: phạm vi công thức + phạm vi hàng tổng
//   node scripts/read-aos-xlsx.mjs <path> --sheet <name> --rows <n>
//
// Nguồn quyền: MASTER D138h — giữ lại, commit kèm K7c như công cụ tra bản chuẩn.

import XLSX from 'xlsx';

const args = process.argv.slice(2);
const path = args[0] || 'K:/Download/AffiliateOS.xlsx';
const limitsMode = args.includes('--limits');
const sheetOnly = (() => { const i = args.indexOf('--sheet'); return i > 0 ? args[i + 1] : null; })();
const rowLimitArg = (() => { const i = args.indexOf('--rows'); return i > 0 ? parseInt(args[i + 1], 10) : 30; })();

const wb = XLSX.readFile(path, { cellFormula: true, cellNF: false, cellStyles: true });

if (limitsMode) {
  reportLimits(wb);
} else {
  dumpRows(wb, sheetOnly, rowLimitArg);
}

// ─── DUMP ─────────────────────────────────────────────────────────────────
function dumpRows(wb, sheetOnly, rowLimit) {
  console.log('=== SHEET NAMES ===');
  console.log(wb.SheetNames);

  for (const name of wb.SheetNames) {
    if (sheetOnly && name !== sheetOnly) continue;
    const sh = wb.Sheets[name];
    const ref = sh['!ref'] || '';
    const range = XLSX.utils.decode_range(ref);
    console.log(`\n=== SHEET "${name}" — range=${ref} (${range.e.r + 1} rows × ${range.e.c + 1} cols) ===`);

    const rl = Math.min(range.e.r, rowLimit);
    for (let r = 0; r <= rl; r++) {
      const rowData = [];
      for (let c = 0; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = sh[addr];
        if (!cell) { rowData.push(''); continue; }
        if (cell.f) rowData.push(`{${cell.v ?? ''}=${cell.f}}`);
        else if (cell.v !== undefined && cell.v !== '') {
          const v = String(cell.v);
          rowData.push(v.length > 50 ? v.slice(0, 47) + '...' : v);
        } else rowData.push('');
      }
      console.log(`R${r + 1}: ${rowData.map((x, i) => `[${XLSX.utils.encode_col(i)}]${x}`).join(' | ')}`);
    }
  }
}

// ─── LIMITS · verify D138a ────────────────────────────────────────────────
function reportLimits(wb) {
  console.log('=== HAI NGƯỠNG GÃY ÂM THẦM (D138a) — đo lại tại HEAD ===\n');

  for (const name of wb.SheetNames) {
    const sh = wb.Sheets[name];
    const ref = sh['!ref'] || '';
    if (!ref) continue;
    const range = XLSX.utils.decode_range(ref);
    console.log(`\n─── SHEET "${name}" (range ${ref}) ───`);

    // (1) Phạm vi HÀNG TỔNG · tìm SUM/SUBTOTAL/SUMIFS trong toàn sheet, in phạm vi tối đa
    const sumRanges = [];
    for (let r = 0; r <= range.e.r; r++) {
      for (let c = 0; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = sh[addr];
        if (!cell || !cell.f) continue;
        const f = cell.f;
        const m = f.match(/(SUBTOTAL|SUM|SUMIFS)\s*\(\s*(?:9\s*,\s*)?([A-Z]+)\$?(\d+)\s*:\s*([A-Z]+)\$?(\d+)/i);
        if (m) sumRanges.push({ cell: addr, fn: m[1], startCol: m[2], startRow: +m[3], endCol: m[4], endRow: +m[5], formula: f.slice(0, 80) });
      }
    }
    if (sumRanges.length) {
      console.log('  Hàng TỔNG (SUM/SUBTOTAL/SUMIFS) — cột endRow:');
      const byCol = new Map();
      for (const s of sumRanges) {
        const key = `${s.startCol}${s.startCol !== s.endCol ? '-' + s.endCol : ''}`;
        if (!byCol.has(key) || byCol.get(key).endRow < s.endRow) byCol.set(key, s);
      }
      for (const [k, s] of byCol) console.log(`    ${k}: ${s.fn} tới R${s.endRow}  (ô ${s.cell}: ${s.formula})`);
    } else console.log('  (không có SUM/SUBTOTAL)');

    // (2) Phạm vi công thức HÀNG · tìm dòng cuối cùng có công thức ở mỗi cột
    const lastFormulaRowByCol = new Map();
    for (let r = 0; r <= range.e.r; r++) {
      for (let c = 0; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = sh[addr];
        if (!cell || !cell.f) continue;
        const col = XLSX.utils.encode_col(c);
        if (!lastFormulaRowByCol.has(col) || lastFormulaRowByCol.get(col) < r + 1) lastFormulaRowByCol.set(col, r + 1);
      }
    }
    if (lastFormulaRowByCol.size) {
      const cols = [...lastFormulaRowByCol.entries()].sort((a, b) => XLSX.utils.decode_col(a[0]) - XLSX.utils.decode_col(b[0]));
      console.log('  Công thức phủ HÀNG · cột → dòng cuối cùng có công thức:');
      for (const [col, lastRow] of cols) console.log(`    ${col}: tới R${lastRow}`);
    } else console.log('  (không có công thức nào)');

    // (3) Đếm số hàng có dữ liệu thực (không phải header/total)
    let dataRowCount = 0;
    for (let r = 3; r <= range.e.r; r++) { // giả định data bắt đầu R4
      let has = false;
      for (let c = 0; c <= range.e.c && !has; c++) {
        const cell = sh[XLSX.utils.encode_cell({ r, c })];
        if (cell && cell.v !== undefined && cell.v !== '') has = true;
      }
      if (has) dataRowCount++;
    }
    console.log(`  Dữ liệu (R4+): ${dataRowCount} dòng có nội dung.`);
  }
}
