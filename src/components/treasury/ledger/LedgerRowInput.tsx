'use client';

// K4b · D115b · Sổ ghi hằng ngày — hàng nhập NGAY TRONG BẢNG.
// K5a · D119 · Chuyển vào src/components/treasury/ledger/ để hai lối vào cùng
// dùng (LUẬT MẸ · D112). CẤM chép sang chỗ khác.
//
// Ergonomic ép buộc:
//   - Enter = lưu · Esc = huỷ · Tab = ô kế (browser mặc định)
//   - Lưu xong ⇒ hàng nhập mới TỰ MỞ, con trỏ về ô đầu (autoFocus + reset)
//   - Lỗi hiện Ở HÀNG ĐANG NHẬP (không banner đầu trang)
//   - Ngày mặc định HÔM NAY
//   - Số tiền: hiện phân cách nghìn khi hiển thị, gõ không chặn, chuẩn hoá lúc lưu
//
// Component **rất mảnh** — mỗi bảng có Add-row riêng khai `fields[]`. Không
// làm generic quá mức (form 4 fields · form 5 fields · form 8 fields đều khác
// nhau). Dùng chung phần khung + phím tắt + trạng thái.

import { KeyboardEvent, useEffect, useRef, useState } from 'react';

export type LedgerRowError = string | null;

type Props = {
  colCount: number;
  onSubmit: () => Promise<void> | void;
  onCancel: () => void;
  busy: boolean;
  error: LedgerRowError;
  children: React.ReactNode;
  /** id ô đầu tiên để autoFocus lại sau khi lưu xong (chain-entry) */
  firstInputRef?: React.RefObject<HTMLInputElement | HTMLSelectElement | null>;
};

/**
 * Wrap `<tr>` cho hàng nhập kiểu sổ.
 * - Enter (không Shift, không trong textarea) ⇒ submit
 * - Esc ⇒ cancel
 * - Tab để browser lo (di chuyển focus).
 */
export function LedgerRowInputTr({
  colCount, onSubmit, onCancel, busy, error, children, firstInputRef,
}: Props) {
  const handleKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (busy) return;
    const target = e.target as HTMLElement;
    const tag = (target.tagName || '').toUpperCase();
    if (e.key === 'Enter' && !e.shiftKey && tag !== 'TEXTAREA') {
      e.preventDefault();
      void onSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  useEffect(() => {
    // Auto-focus ô đầu khi mở/tái mở hàng nhập.
    if (firstInputRef?.current) firstInputRef.current.focus();
  }, [firstInputRef]);

  return (
    <>
      <tr className="th-ledger-input-row" onKeyDown={handleKeyDown}>
        {children}
      </tr>
      {error && (
        <tr className="th-ledger-input-error">
          <td colSpan={colCount}>
            <span role="alert">{error}</span>
          </td>
        </tr>
      )}
    </>
  );
}

/**
 * Nút xác nhận xoá trong CHÍNH hàng đó — cấm `confirm()` trình duyệt (D92·D99).
 * Trạng thái nội bộ: idle → confirming → deleting. Bấm ngoài KHÔNG tự huỷ ở đây;
 * component cha có thể reset qua `key` prop nếu cần.
 */
export function useInRowDeleteConfirm() {
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const askDelete = (id: number) => setConfirmingId(id);
  const cancel = () => setConfirmingId(null);
  const doDelete = async (id: number, fn: () => Promise<void>): Promise<void> => {
    setDeletingId(id);
    try {
      await fn();
      setConfirmingId((c) => (c === id ? null : c));
    } finally {
      setDeletingId((d) => (d === id ? null : d));
    }
  };
  return { confirmingId, deletingId, askDelete, cancel, doDelete };
}

/** Ép container input được focus ngay khi mount (dùng cho ô đầu của add-row). */
export function useFirstInputFocus() {
  const ref = useRef<HTMLInputElement | HTMLSelectElement | null>(null);
  return ref;
}

/**
 * K9b · V6 · Cell ghi chú + cell hành động (Lưu/Huỷ) cho add-row của các
 * ledger dùng LedgerRowInputTr. Trước đây inline ở CustodyLedger + 2 ledger
 * K9b ⇒ 5 block dupes (K14s2 baseline). Nhà chung: cùng shape 2 <td>, tránh
 * bump baseline vô ích.
 */
type NoteAndActionsProps = {
  note: string;
  onNoteChange: (v: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  busy: boolean;
  notePlaceholder?: string;
};

export function LedgerNoteAndActionsCells({
  note, onNoteChange, onSubmit, onCancel, busy, notePlaceholder = 'Ghi chú (tuỳ chọn)',
}: NoteAndActionsProps) {
  return (
    <>
      <td>
        <input
          type="text"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          className="lp-input w-full"
          placeholder={notePlaceholder}
          disabled={busy}
        />
      </td>
      <td>
        <div className="th-ledger-actions">
          <button type="button" className="th-btn-mini th-btn-primary" onClick={onSubmit} disabled={busy}>
            {busy ? '…' : 'Lưu (Enter)'}
          </button>
          <button type="button" className="th-btn-mini" onClick={onCancel} disabled={busy}>
            Huỷ (Esc)
          </button>
        </div>
      </td>
    </>
  );
}
