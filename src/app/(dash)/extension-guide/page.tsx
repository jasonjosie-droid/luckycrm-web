export const dynamic = 'force-dynamic';

export default function ExtensionGuide() {
  const endpoint = process.env.NEXT_PUBLIC_ENDPOINT || 'http://localhost:3000';
  const token = process.env.NEXT_PUBLIC_DEVICE_TOKEN_HINT || '(set EXTENSION_DEVICE_TOKEN trong .env)';
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold mb-1">Extension Guide</h1>
      <p className="muted text-sm mb-6">Cài Lucky Player extension và trỏ về Lucky CRM.</p>

      <div className="card p-5 space-y-3 mb-4">
        <h2 className="font-semibold">1. Cài extension</h2>
        <ol className="list-decimal pl-5 space-y-1 text-sm">
          <li>Mở <code>chrome://extensions</code> → bật Developer mode.</li>
          <li>Bấm <strong>Load unpacked</strong> → chọn thư mục <code>lucky-player-ext/</code>.</li>
          <li>Pin icon Lucky Player.</li>
        </ol>
      </div>

      <div className="card p-5 space-y-3 mb-4">
        <h2 className="font-semibold">2. Cấu hình endpoint</h2>
        <ol className="list-decimal pl-5 space-y-1 text-sm">
          <li>Click icon Lucky Player → <strong>Cài đặt</strong>.</li>
          <li>Endpoint: <code className="card-soft px-2 py-0.5 rounded">{endpoint}</code></li>
          <li>Device token: <code className="card-soft px-2 py-0.5 rounded">{token}</code></li>
          <li>Lưu → bấm <strong>Test ping background</strong> để verify.</li>
        </ol>
      </div>

      <div className="card p-5 space-y-3 mb-4">
        <h2 className="font-semibold">3. GPM Login (hàng loạt profile)</h2>
        <p className="text-sm muted">Copy thư mục <code>lucky-player-ext/</code> vào GPM extensions folder. <code>GPMInfo.json</code> với <code>LoadWithAllProfile: true</code> sẽ tự load lên mọi profile mới mở.</p>
      </div>

      <div className="card p-5 space-y-3">
        <h2 className="font-semibold">4. Đồng bộ tất cả tài khoản</h2>
        <p className="text-sm muted">Trong Options extension → section "Tài khoản đã phát hiện" → bấm <strong>Đồng bộ tất cả</strong>. Extension sẽ tự mở tab nền cho từng CID, capture xong tự đóng. Throttle 1.5s giữa CID, timeout 14s/CID.</p>
      </div>
    </div>
  );
}
