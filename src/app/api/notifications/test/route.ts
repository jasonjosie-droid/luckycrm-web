import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { notifyUser } from '@/lib/notifications';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  await notifyUser(session.sub, {
    kind: 'SYSTEM',
    severity: 'INFO',
    title: 'Test notification',
    body: 'Notification system hoạt động OK. Nếu bạn có RESEND_API_KEY + emailNotifications=true, email cũng sẽ gửi.',
    link: '/notifications',
    email: true,
  });
  await audit(session, { action: 'NOTIFICATION.TEST', ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
