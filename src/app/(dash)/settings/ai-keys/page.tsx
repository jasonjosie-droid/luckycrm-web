// K-ADS-SCANNER-UX-EXTRACT · CP-7 · D361 Grant workflow inbox page.
// SSR gate: requireSession. AiKeysClient renders role-aware tabs (STAFF sees own
// requests · LEADER+/FOUNDER sees workspace inbox + own personal keys manager).

import { requireSession } from '@/lib/auth';
import { AiKeysClient } from './AiKeysClient';

export const dynamic = 'force-dynamic';

export default async function Page() {
  await requireSession();
  return <AiKeysClient />;
}
