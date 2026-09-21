import { requireSession } from '@/lib/auth';
import BidCalculatorClient from './BidCalculatorClient';

// K-CAMPAIGN-ESTIMATOR · block α — Bid Calculator (Operations · STAFF-visible · D456).
// Server page mỏng: chỉ requireSession (đăng nhập) + render client island. KHÔNG
// query DB, KHÔNG đọc dữ liệu LKCRM (tách biệt · D454). Toán chạy 100% client.
export const dynamic = 'force-dynamic';

export default async function BidCalculatorPage() {
  await requireSession();
  return <BidCalculatorClient />;
}
