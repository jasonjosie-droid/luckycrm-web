// Page-level 403 render path (K-WHITEWASH Block 1 · D465).
//
// LKCRM page gates historically had TWO shapes for "you may not see this":
//   · role pages (leaderboard/expenses/treasury/…) returned an INLINE 403 div;
//   · system/feature/power gates threw notFound() → an opaque 404.
// There was no single, reusable page-level 403 surface. This component IS that
// surface: one server component any RSC page can `return` to render an honest
// 403. The API side already has its uniform 403 (src/lib/rbac-gate.ts returns a
// Response with status 403) — this is the page-level twin, not a duplicate.
//
// Scope note (Block 1 PROVIDES, does not WIRE): this block only ships the path.
// Flipping opaque-404 gates to 403 (per-site, SYSTEM-feature-hiding only; keep
// cross-tenant 404) is Block 3 (D465). Block 3 replaces the inline 403 divs and
// the feature-hiding notFound() calls with `return <Forbidden … />`.

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';

export type ForbiddenProps = {
  /** Heading. Defaults to the canonical 403 line. */
  title?: string;
  /** One-line reason shown under the heading. */
  message: string;
  /** Optional back link target. */
  backHref?: string;
  /** Optional back link label (defaults to "← Quay lại"). */
  backLabel?: string;
};

/**
 * Reusable page-level 403 surface. Renders the same visual language the role
 * pages already used inline (status-bad tokens + lock glyph), so adopting it is
 * a behaviour-preserving extraction, not a redesign.
 */
export function Forbidden({
  title = '403 · Không đủ quyền',
  message,
  backHref,
  backLabel = '← Quay lại',
}: ForbiddenProps) {
  return (
    <div className="max-w-2xl mx-auto py-sp-10 px-sp-2">
      <div className="rounded-box border border-status-bad-line bg-status-bad-bg p-8 text-center">
        <div className="flex justify-center mb-3 text-secondary">
          <Icon name="lock" size={36} />
        </div>
        <div className="text-lg font-semibold text-status-bad-fg mb-1">{title}</div>
        <p className="text-sm text-data-neg">{message}</p>
        {backHref ? (
          <div className="mt-6">
            <Link
              href={backHref}
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-field border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400"
            >
              {backLabel}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default Forbidden;
