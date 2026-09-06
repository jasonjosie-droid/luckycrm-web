// K-ADS-SCANNER-UX-EXTRACT · O8 OUTBOUND · generic long-running-batch status banner.
//
// Consumers: Ads Scanner ExtractStatusBanner (C5 · workspace singleton Extract All job).
// Future: Bulk Extract Traffic, Bulk Campaign, any batch needing workspace-scope
// concurrency awareness + Xem log / Dừng affordances.

'use client';

import type { ReactNode } from 'react';
import { Icon } from '@/components/shell/icons';

export type BatchStatusBannerProps = {
  operationName: string;
  currentUserName: string | null | undefined;
  isSelf: boolean;
  done: number;
  total: number;
  extra?: ReactNode;
  onCancel?: () => void;
  onViewLog?: () => void;
  canCancel?: boolean;
};

export function BatchStatusBanner({
  operationName, currentUserName, isSelf, done, total,
  extra, onCancel, onViewLog, canCancel = false,
}: BatchStatusBannerProps) {
  const byWho = isSelf ? 'bạn' : (currentUserName ?? 'người khác');
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--sp-3)',
        padding: 'var(--sp-3) var(--sp-4)',
        border: '1px solid var(--cat-orange-stroke)',
        background: 'var(--cat-orange-fill)',
        color: 'var(--cat-orange-text)',
        borderRadius: 6,
        fontSize: 12,
      }}
    >
      <Icon name="bolt" size={14} />
      <span style={{ flex: 1 }}>
        <strong>{operationName}</strong> đang chạy: {done}/{total} (bởi {byWho})
        {extra ? <span style={{ marginLeft: 'var(--sp-3)' }}>{extra}</span> : null}
      </span>
      {onViewLog && (
        <button
          type="button"
          onClick={onViewLog}
          style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'transparent', color: 'var(--cat-orange-text)', border: '1px solid var(--cat-orange-stroke)', borderRadius: 4, cursor: 'pointer' }}
        >Xem log</button>
      )}
      {onCancel && canCancel && (
        <button
          type="button"
          onClick={onCancel}
          style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'var(--cat-orange-text)', color: 'white', border: '1px solid var(--cat-orange-text)', borderRadius: 4, cursor: 'pointer' }}
        >Dừng</button>
      )}
    </div>
  );
}
