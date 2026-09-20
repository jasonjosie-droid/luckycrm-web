// K-MONEY-HF-δ-2 · Analytics Hub v8 · footer "§ Câu hỏi treo — chờ Jason chốt" (RSC)
// Canonical lines 541-547 · last child of <main> after S8. Copy verbatim (static canonical
// copy, not mock data). Three questions are plain <div> lines — the "1. " "2. " "3. "
// prefixes are literal text, no list markup.

export const FOOTER_TITLE = '§ Câu hỏi treo — chờ Jason chốt';

export const FOOTER_QUESTIONS: readonly string[] = [
  '1. S3 phân rã theo mode đang chọn (Accrual: 4 khoản không Pay · Cash: 4 khoản không Ads) — theo chữ ký four-tile.ts sau Patch A. Default hợp lý, chờ chốt.',
  '2. "Vị thế ròng" ở S2 chip (chiều: sống còn) + S5 tile (chiều: vị thế dòng tiền) — coi là 2 chiều hợp lệ theo §5.3, chờ chốt.',
  '3. Tax + Fee sau khi bỏ TNDN (Patch F) chỉ còn phí Gateway — ngưỡng ẩn/hiện row khi trống, chờ chốt.',
];

export const FOOTER_KBD_HINT =
  'Phím 1–8 nhảy phần · j/k lên xuống · Dữ liệu mẫu — Jason gắn field thật sau · Khóa tỷ giá Wise ₫25,400/$';

export function AnalyticsHubFooter() {
  return (
    <footer className="ahub-footer">
      <div className="ahub-footer-title">{FOOTER_TITLE}</div>
      {FOOTER_QUESTIONS.map((q) => (
        <div key={q}>{q}</div>
      ))}
      <div className="ahub-footer-kbd">{FOOTER_KBD_HINT}</div>
    </footer>
  );
}
