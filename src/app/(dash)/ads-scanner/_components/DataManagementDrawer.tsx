// K-ADS-SCANNER-UX-EXTRACT · CP-2 · <details> data management drawer (lines 706-712).
// Behavior-preserve: identical drawer + 2 delete buttons.

'use client';

import { btnDanger, panel } from './styles';

export type DataManagementDrawerProps = {
  selectedSize: number;
  onDeleteSelected: () => void;
  onDeleteAll: () => void;
};

export function DataManagementDrawer({ selectedSize, onDeleteSelected, onDeleteAll }: DataManagementDrawerProps) {
  return (
    <details style={panel}>
      <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>Quản lý dữ liệu Ads Scanner</summary>
      <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}>
        <button type="button" onClick={onDeleteSelected} disabled={!selectedSize} style={btnDanger}>Xoá {selectedSize} đã chọn</button>
        <button type="button" onClick={onDeleteAll} style={btnDanger}>Xoá toàn bộ AdCreative</button>
      </div>
    </details>
  );
}
