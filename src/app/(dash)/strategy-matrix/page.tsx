// Analytics Hub · Phase C · Strategy Matrix (LEADER+ only, D2).
// FIX-F1 · MEMBER hits direct URL → 403 + audit `role.escalation.attempt`
// + Telegram SECURITY (via recordRoleEscalation). Never 404: the route
// visibly exists (Dashboard widget W17 hints), just role-gated.
//
// Header KPI reuses `payload.w17_strategyMatrix` — RULE-9 verbatim.
// Cell drill via URL ?strategy=… & ?audience=… → CellDrillDrawer RSC.

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { redirect } from 'next/navigation';
import { getEffectiveRole, requireSession, hasAtLeast, type Role } from '@/lib/auth';
import { recordRoleEscalation } from '@/lib/access-alert';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng
// và truyền vào TimeframePillShared (prop cũng đã nới lên TimeframeInput).
import { resolveTimeframe } from '@/lib/dashboard/timeframe';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import TrackPageView from '../analytics-hub/_components/TrackPageView';
import TimeframePillShared from '../analytics-hub/_components/TimeframePillShared';
import MatrixGrid from './_components/MatrixGrid';
import CellDrillDrawer from './_components/CellDrillDrawer';

export const dynamic = 'force-dynamic';

const LEADER_MIN: Role = 'LEADER';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function StrategyMatrixPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const { wsRole } = await getEffectiveRole(session);
  const isLeaderOrAbove =
    session.isSystem
    || (!!wsRole && hasAtLeast(wsRole, LEADER_MIN));

  if (!isLeaderOrAbove) {
    // FIX-F1 · dispatch role-escalation tripwire BEFORE rendering 403 UI.
    // Never throws — silent-fail on Telegram/audit issue keeps 403 UX clean.
    await recordRoleEscalation(session, {
      target: '/strategy-matrix',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'MEMBER',
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-xl border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Strategy Matrix chỉ dành cho LEADER trở lên. Nếu cần quyền, liên hệ Owner workspace.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) {
    if (typeof v === 'string') sp.set(k, v);
  }
  const parsed = parseDeepLink('strategy-matrix', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

  let payload;
  try {
    payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN');
  } catch (e) {
    if (e instanceof MembershipInactiveError) redirect('/limbo');
    throw e;
  }
  const matrix = payload.w17_strategyMatrix;

  const range = resolveTimeframe(tf);

  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full space-y-4">
      <TrackPageView action="campaigns.strategy-matrix.view" />
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-primary">Strategy Matrix</h1>
          <div className="text-xs text-secondary mt-1">
            Heatmap ROI trung bình theo bidStrategy × audience · click ô để mở list campaign.
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <TimeframePillShared defaultActive={tf} />
        </div>
      </header>

      {matrix === null || matrix.dataAvailability.lowDataWarning ? (
        <div className="rounded-xl border border-status-warn-line bg-status-warn-bg px-4 py-3 text-sm text-status-warn-fg">
          Chưa đủ mẫu để render heatmap ổn định (cần ≥ 3 sample per cell + ≥ 30 total).
          Bật thêm setupProfile trong AffiliateOffer để mở khoá.
        </div>
      ) : null}

      <div className={parsed.strategy && parsed.audience ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] gap-4' : ''}>
        <div>
          {matrix ? (
            <MatrixGrid matrix={matrix} />
          ) : (
            <div className="rounded-xl border border-decorative bg-surface-panel p-8 text-center text-sm text-secondary">
              Không có dữ liệu heatmap cho scope hiện tại.
            </div>
          )}
        </div>
        {parsed.strategy && parsed.audience ? (
          <CellDrillDrawer
            session={session}
            strategy={parsed.strategy}
            audience={parsed.audience}
            from={range.from}
            to={range.to}
          />
        ) : null}
      </div>
    </div>
  );
}
