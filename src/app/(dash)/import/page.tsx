import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { redirect } from 'next/navigation';
import ImportClient from './ImportClient';

export const dynamic = 'force-dynamic';

export default async function ImportPage() {
  const session = await requireSession();
  if (!await hasWsRole(session, 'STAFF')) redirect('/dashboard');
  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-strong mb-1">Manual JSON Import</h1>
      <p className="muted text-sm mb-6">Dán dữ liệu JSON để nhập tài khoản và chiến dịch thủ công.</p>
      <ImportClient />
    </div>
  );
}
