import { requireSession } from '@/lib/auth';
import { searchAll, getHistory } from '@/lib/search';
import SearchClient from './SearchClient';

export const dynamic = 'force-dynamic';

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const q = (sp.q || '').trim();
  const category = sp.type || 'all';

  const [result, history] = await Promise.all([
    q ? searchAll(q, session, { category, limit: 200 }) : Promise.resolve(null),
    getHistory(session.sub, 20),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Search</h1>
      <p className="muted text-sm mb-4">Full-text search với ranked scoring (BM25-lite). Gõ nhiều từ cách nhau bằng space → AND. Ctrl+K bất cứ đâu để mở palette nhanh.</p>
      <SearchClient
        initialQ={q}
        initialCategory={category}
        initialResult={result}
        history={history.map((h) => ({ ...h, createdAt: h.createdAt.toISOString() }))}
      />
    </div>
  );
}
