// IA v2 · N2b (2026-08-12) — trang bia mộ /anomalies.
// D15: UI riêng gỡ, năng lực dò bất thường gộp vào Alerts v2 (D16).
// KHÔNG dùng notFound() vì 404 câm không nói ai người có bookmark cũ đi đâu
// (DEMO_PLAN.md §2 mục 11: "thể hiện quyết định thay vì 404 câm").
// Lib src/lib/anomaly.ts + cron GIỮ NGUYÊN, chỉ UI đổi. AnomaliesClient.tsx
// nằm cạnh file này thành dead code — không dọn ở N2b, chỉ khối UI đổi.
import Link from 'next/link';

export default function AnomaliesTombstone() {
  return (
    <div className="max-w-xl mx-auto pt-12">
      <div className="card p-6">
        <h1 className="text-2xl font-bold mb-2">Anomalies</h1>
        <p className="muted text-sm mb-5">
          Removed in IA v2 — merged into Alerts (D15).
        </p>
        <Link href="/alerts" className="lp-btn" style={{ height: 34, padding: '0 14px', fontSize: 13 }}>
          Open Alerts →
        </Link>
      </div>
    </div>
  );
}
