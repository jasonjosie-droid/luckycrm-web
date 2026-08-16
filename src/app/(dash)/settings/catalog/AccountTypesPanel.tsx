'use client';

// K7a-v2 · V5 — Panel Loại TK dùng KindPanel chung + nhãn cảnh báo D101a.
// Baseline K3a-v2 (V-FIX-1) đã có màn riêng — nay ẩn dưới tab Database của /settings/catalog.
// D90: DANH SÁCH MỞ · phân biệt = TRÁCH NHIỆM THANH TOÁN, không phải cách giữ tiền.

import KindPanel from './KindPanel';

export default function AccountTypesPanel() {
  return (
    <KindPanel
      kind="ACCOUNT_TYPE"
      title="Loại TK · Account Types"
      subtitle={
        <ul className="text-xs text-secondary pl-4 list-disc space-y-0.5">
          <li>
            <code>Ngưỡng</code> (automatic payments): trả theo Total Pay · Bonus không phải trả (D31b)
          </li>
          <li>
            <code>Invoice</code>: Agency cấp / xuất hoá đơn
          </li>
          <li>
            <code>Thường</code> · <code>MCC Google</code>: phải thanh toán ĐẦY ĐỦ tất cả
          </li>
        </ul>
      }
      warningNote="Đang được CampaignTopup dùng (K3a wire). Sửa/xoá có ảnh hưởng dòng nạp hiện có — xoá sẽ tự soft-delete nếu còn tham chiếu."
      allowGlobalDefault={true}
    />
  );
}
