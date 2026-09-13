// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D412
// /affiliate-profiles — minimal list SSR. Persona-first · owner=User (D409) ·
// visibility ladder (D411 · R-M1). Kỳ 3 K-AFFPROFILE-PAGES-V2 restyles against
// Jason's .dc.html spec — inline styles intentionally OMITTED here to avoid
// tripping theme-guard tier-1 checks (§1c). Baseline layout uses only structural
// classes; palette + tokens come with the spec restyle.

import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { fmtDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function AffiliateProfilesPage() {
  const session = await requireSession();
  const scope = await visibleProfilesFilter(session);
  const profiles = await prisma.affiliateProfile.findMany({
    where: scope,
    take: 200,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { networkAccounts: true, participations: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Affiliate Profiles</h1>
          <p className="text-sm opacity-70">
            Persona đăng ký tại các affiliate network (D399 · owner=User D409 · visibility ladder D179/D411).
          </p>
        </div>
        <Link href="/affiliate-profiles/new" className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium underline">
          + Thêm profile
        </Link>
      </header>

      {profiles.length === 0 ? (
        <div className="rounded-md border p-8 text-center">
          <p className="text-sm">Chưa có Affiliate Profile nào bạn có thể thấy.</p>
          <Link href="/affiliate-profiles/new" className="mt-2 inline-block text-sm underline">
            + Tạo profile đầu tiên
          </Link>
        </div>
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-2 text-left">Code</th>
              <th className="p-2 text-left">Full name</th>
              <th className="p-2 text-left">Owner</th>
              <th className="p-2 text-left">Status</th>
              <th className="p-2 text-right">Accounts</th>
              <th className="p-2 text-right">Participations</th>
              <th className="p-2 text-right">Created</th>
            </tr>
          </thead>
          <tbody>
            {profiles.map((p) => (
              <tr key={p.id} className="border-b">
                <td className="p-2">
                  <Link href={`/affiliate-profiles/${p.id}`} className="font-mono underline">
                    {p.profileCode}
                  </Link>
                </td>
                <td className="p-2">{p.fullName}</td>
                <td className="p-2 text-xs opacity-70">{p.owner.name}</td>
                <td className="p-2 text-xs">{p.status}</td>
                <td className="p-2 text-right font-mono text-xs">{p._count.networkAccounts}</td>
                <td className="p-2 text-right font-mono text-xs">{p._count.participations}</td>
                <td className="p-2 text-right text-xs opacity-70">
                  {fmtDate(p.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
