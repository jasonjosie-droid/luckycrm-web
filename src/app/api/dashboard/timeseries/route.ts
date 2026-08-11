import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const accFilter = await visibleAccountsFilter(session);
  // 🟡 NỢ (2026-08-11 khối S) — `CampaignDailyMetric.cost/clicks/impressions`
  // là SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
  // Hệ quả CỤ THỂ ở đây: `/api/dashboard/timeseries` là endpoint chung cho các
  // widget vẽ chuỗi thời gian — mỗi ngày sẽ là tổng luỹ kế đến ngày đó, không
  // phải chi trong ngày ⇒ chuỗi PHẲNG theo thời gian (bậc thang khi sync mới).
  // Chưa vá — cần đường B từ AccountStatementPeriod cho trục kỳ tháng.
  const metrics = await prisma.campaignDailyMetric.findMany({
    where: { campaign: { account: accFilter } },
    orderBy: { date: 'asc' },
  });
  const grouped = new Map<string, { date: string; clicks: number; impressions: number; cost: number }>();
  for (const m of metrics) {
    const prev = grouped.get(m.date) || { date: m.date, clicks: 0, impressions: 0, cost: 0 };
    grouped.set(m.date, {
      date: m.date,
      clicks: prev.clicks + (m.clicks || 0),
      impressions: prev.impressions + (m.impressions || 0),
      cost: prev.cost + Number(m.cost ?? 0),
    });
  }
  const series = [...grouped.values()];
  // audit-wave-3 F-29: return empty when no data (previously synthesized fake
  // wave data → misleading UX). Client decides how to render empty state.
  return NextResponse.json({ ok: true, series });
}
