import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleCidList } from '@/lib/access';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { buildWorkbook, xlsxResponse, type WorkbookColumn } from '@/lib/export/xlsx-workbook.mjs';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = {
  firstSeenAt: Date; lastSeenAt: Date; resolvedAt: Date | null;
  severity: string; type: string; title: string; message: string | null;
  status: string; relatedCid: string | null; resolvedBy: string | null;
};

const COLUMNS: WorkbookColumn<Row>[] = [
  { header: 'First seen', value: (r) => r.firstSeenAt },
  { header: 'Last seen',  value: (r) => r.lastSeenAt },
  { header: 'Severity',   value: (r) => r.severity },
  { header: 'Type',       value: (r) => r.type },
  { header: 'Title',      value: (r) => r.title },
  { header: 'Message',    value: (r) => r.message },
  { header: 'CID',        value: (r) => r.relatedCid },
  { header: 'Status',     value: (r) => r.status },
  { header: 'Resolved at',value: (r) => r.resolvedAt },
  { header: 'Resolved by',value: (r) => r.resolvedBy },
];

export async function GET(req: Request) {
  const session = await requireSession();
  // audit-wave-2 F-17: export.bulk power gate.
  if (!session.isElevated) {
    const gate = await checkFounderPowerApi('export.bulk');
    if (gate instanceof Response) return gate;
  }
  const cids = await visibleCidList(session);
  // P-B.4: scope export to visible CIDs; null-cid (system) alerts are system-only.
  const rows = await prisma.alert.findMany({
    where: cids ? { relatedCid: { in: cids } } : {},
    orderBy: [{ status: 'asc' }, { firstSeenAt: 'desc' }],
  });
  await audit(session, { action: 'EXPORT.ALERTS', meta: { count: rows.length, format: 'xlsx' }, ip: ipFromRequest(req) });
  return xlsxResponse('alerts', buildWorkbook(rows as Row[], COLUMNS, 'Alerts'));
}
