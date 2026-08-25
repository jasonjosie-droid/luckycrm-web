'use client';

// K7a-v2 · V5 — Panel Loại TK dùng KindPanel chung + nhãn cảnh báo D101a.
// Baseline K3a-v2 (V-FIX-1) đã có màn riêng — nay ẩn dưới tab Database của /settings/catalog.
// D90: DANH SÁCH MỞ. §ACCTYPE-2AXIS (D257 · 25/08): giá trị đang dùng TKCN·MCC·Invoice
// (Thường/Ngưỡng bị gộp vào TKCN; Ngưỡng soft-delete). Trục Trách nhiệm thanh toán
// (D260) sống ở CỘT TÀI KHOẢN — không thuộc panel này (SP-2 V5).

import KindPanel from './KindPanel';

export default function AccountTypesPanel() {
  return (
    <KindPanel
      kind="ACCOUNT_TYPE"
      title="Loại TK · Account Types"
      subtitle={
        <div className="text-xs text-secondary space-y-1">
          <p>
            Loại TK là DANH SÁCH MỞ (D90). Ba giá trị đang dùng sau §ACCTYPE-2AXIS:
            <code className="mx-1">TKCN</code>·<code className="mx-1">MCC</code>·<code className="mx-1">Invoice</code>.
          </p>
          <p>
            Trục <b>Trách nhiệm thanh toán</b> (Ngưỡng / Thanh Toán Đầy Đủ) nay là thuộc tính
            của TỪNG TÀI KHOẢN — quản ở <code>/accounts</code>, không ở đây (D260).
          </p>
        </div>
      }
      warningNote="Đang được CampaignTopup dùng (K3a wire). Sửa/xoá có ảnh hưởng dòng nạp hiện có — xoá sẽ tự soft-delete nếu còn tham chiếu."
      allowGlobalDefault={true}
    />
  );
}
