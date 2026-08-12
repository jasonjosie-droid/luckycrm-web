'use client';

import { useEffect } from 'react';
import { Icon } from '@/components/shell/icons';

export default function StrategyMatrixError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error('[strategy-matrix] render error', error);
  }, [error]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 py-10 bg-surface-page min-h-full">
      <div className="rounded-xl border border-decorative bg-surface-panel p-8 text-center">
        <div className="flex justify-center mb-3 text-status-warn-fg"><Icon name="warning" size={36} /></div>
        <div className="text-lg font-semibold text-primary mb-2">Strategy Matrix tạm không tải được</div>
        <div className="text-sm text-secondary mb-6">
          Có lỗi khi tổng hợp heatmap. Thử lại — nếu vẫn lỗi báo team.
          {error.digest && <> · <code className="text-xs">{error.digest}</code></>}
        </div>
        <button
          type="button"
          onClick={reset}
          className="min-h-[44px] px-5 rounded-md bg-action-primary text-white font-semibold hover:bg-action-primary-hover transition-colors"
        >
          Thử lại
        </button>
      </div>
    </div>
  );
}
