import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { checkApiRole } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/commission/template — returns XLSX template with sample rows.
export async function GET() {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const sample = [
    { date: '2026-07-28', offer_name: 'Example Offer A', network: 'Impact', gross_amount: 12.50, currency: 'USD', matched_cid: '462-052-5754', notes: 'Sale conversion' },
    { date: '2026-07-28', offer_name: 'Example Offer B', network: 'CJ', gross_amount: 45.00, currency: 'USD', matched_cid: '', notes: '' },
    { date: '2026-07-29', offer_name: 'Example Offer A', network: 'Impact', gross_amount: 8.75, currency: 'USD', matched_cid: '462-052-5754', notes: '' },
  ];

  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Commissions');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="commission-template.xlsx"',
    },
  });
}
