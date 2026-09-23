import { prisma } from '@/lib/db';
import { checkElevatedApi } from '@/lib/auth';
import { buildWorkbook, xlsxResponse, type WorkbookColumn } from '@/lib/export/xlsx-workbook.mjs';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = {
  createdAt: Date; userEmail: string | null; action: string;
  target: string | null; targetId: string | null;
  ipAddress: string | null; metaJson: string | null;
};

const COLUMNS: WorkbookColumn<Row>[] = [
  { header: 'When',    value: (r) => r.createdAt },
  { header: 'User',    value: (r) => r.userEmail },
  { header: 'Action',  value: (r) => r.action },
  { header: 'Target',  value: (r) => r.target },
  { header: 'Target ID', value: (r) => r.targetId },
  { header: 'IP',      value: (r) => r.ipAddress },
  { header: 'Meta',    value: (r) => r.metaJson },
];

export async function GET(req: Request) {
  // audit-wave-3 F-30: pass label for probe log observability.
  const _g = await checkElevatedApi('/api/export/audit-log'); if (_g instanceof Response) return _g; const session = _g;
  const { searchParams } = new URL(req.url);
  const rows = await prisma.auditLog.findMany({
    where: {
      action: searchParams.get('action') ? { contains: searchParams.get('action')! } : undefined,
      userEmail: searchParams.get('userEmail') ? { contains: searchParams.get('userEmail')! } : undefined,
    },
    orderBy: { createdAt: 'desc' },
    take: 5000,
  });
  await audit(session, { action: 'EXPORT.AUDIT', meta: { count: rows.length, format: 'xlsx' }, ip: ipFromRequest(req) });
  return xlsxResponse('audit-log', buildWorkbook(rows as Row[], COLUMNS, 'Audit log'));
}
