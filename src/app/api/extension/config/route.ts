import { NextResponse } from 'next/server';
import { checkDeviceToken } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

// GET /api/extension/config
// Extension bootstrap: probe server availability + return server capabilities.
// Called by "Test kết nối" button in options page.
export async function GET(req: Request) {
  const authOk = checkDeviceToken(req);
  return NextResponse.json({
    ok: true,
    authenticated: authOk,
    server: 'lucky-crm',
    version: '1.0',
    envelopeVersionSupported: [1, 2],
    endpoints: {
      sync: '/api/extension/sync/google-ads',
      register: '/api/extension/register',
      heartbeat: '/api/extension/heartbeat',
      ack: '/api/extension/ack',
      stream: '/api/extension/stream',
    },
    features: {
      gpmProfileAttribution: true,
      envelopeV2: true,
      billingAccounting: true,
      finalUrls: true,
      topAds: true,
    },
    now: new Date().toISOString(),
  });
}
