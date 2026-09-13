// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D423 · D420 · D426
// /affiliate-accounts — minimal SSR list. Marketplace shared vs self-hosted 1-1
// per D426. Reveal password FOUNDER+ (D104) via row → /affiliate-accounts/[id].
// Minimal styling — kỳ 3 K-AFFPROFILE-PAGES-V2 restyles per Jason spec.

import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';

export const dynamic = 'force-dynamic';

export default async function AffiliateAccountsPage() {
  const session = await requireSession();
  const scope = await visibleProfilesFilter(session);
  const accounts = await prisma.affiliateNetworkAccount.findMany({
    where: { profile: scope },
    take: 500,
    orderBy: [{ id: 'desc' }],
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true } },
      selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl p-6">
      <header className="mb-4">
        <h1 className="text-xl font-semibold">Affiliate Accounts</h1>
        <p className="text-sm opacity-70">
          Persona × Network — marketplace (dùng chung) hoặc self-hosted (mỗi program một dòng riêng). Xem mật khẩu: chỉ Founder trở lên.
        </p>
      </header>

      {accounts.length === 0 ? (
        <div className="rounded-md border p-8 text-center">
          <p className="text-sm">Chưa có network account nào. Vào /affiliate-profiles để thêm.</p>
        </div>
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-2 text-left">Profile</th>
              <th className="p-2 text-left">Network</th>
              <th className="p-2 text-left">Kind</th>
              <th className="p-2 text-left">Self-hosted offer</th>
              <th className="p-2 text-left">Login email</th>
              <th className="p-2 text-left">Payout</th>
              <th className="p-2 text-left">Status</th>
              <th className="p-2 text-left">Password</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className="border-b">
                <td className="p-2">
                  <Link href={`/affiliate-profiles/${a.profile.id}`} className="font-mono underline">
                    {a.profile.profileCode}
                  </Link>
                  <span className="ml-1 text-xs opacity-70">{a.profile.fullName}</span>
                </td>
                <td className="p-2">
                  <Link href={`/affiliate-accounts/${a.id}`} className="underline">{a.networkKey}</Link>
                </td>
                <td className="p-2 text-xs opacity-70">
                  {a.selfHostedOfferId ? 'self-hosted' : 'marketplace'}
                </td>
                <td className="p-2 text-xs">
                  {a.selfHostedOffer ? (
                    <Link href={`/affiliate-offers/${a.selfHostedOffer.id}`} className="font-mono underline">
                      {a.selfHostedOffer.projectCode ?? `#${a.selfHostedOffer.id}`}
                    </Link>
                  ) : (
                    <span className="opacity-70">—</span>
                  )}
                </td>
                <td className="p-2 text-xs">{a.loginEmail ?? '—'}</td>
                <td className="p-2 text-xs">{a.payoutMethod ?? '—'}</td>
                <td className="p-2 text-xs">{a.approvalStatus ?? '—'}</td>
                <td className="p-2 text-xs">
                  {a.passwordEnc ? 'set' : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
