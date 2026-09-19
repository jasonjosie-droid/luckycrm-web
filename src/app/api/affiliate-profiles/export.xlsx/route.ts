// K-AFFPROFILE-PAGES-V2 · kỳ 3 · β (w-app-b · 2026-09-15) · Q-84-07 endpoint
//
// GET /api/affiliate-profiles/export.xlsx?scope=list|<id>
//   scope=list  → all visible profiles as one sheet (Persona summary)
//   scope=<id>  → one profile with 3 sheets: Persona · Network accounts · Participations
//
// Scope discipline: visibleProfilesFilter (D411) applies. STAFF+ per D409.
// Path C money-grain caveat: commission totals per-participation aren't computed
// here; kỳ 4 K-MONEY-GRAIN will add refLinkId × month rollup export.

import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { checkApiRole } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { resolveNetworkName } from '@/lib/affiliate-account/network-resolver.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const url = new URL(req.url);
  const scope = url.searchParams.get('scope') ?? 'list';
  const baseScope = await visibleProfilesFilter(session);

  if (scope === 'list') {
    const rows = await prisma.affiliateProfile.findMany({
      where: baseScope,
      include: {
        owner: { select: { id: true, name: true, email: true, role: true } },
        _count: { select: { networkAccounts: true, participations: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
    const flat = rows.map((r) => ({
      Code: r.profileCode,
      'Full name': r.fullName,
      'First name': r.firstName ?? '',
      'Last name': r.lastName ?? '',
      Mail: r.mail ?? '',
      'PayPal Mail': r.paypalMail ?? '',
      Owner: r.owner.name,
      'Owner role': r.owner.role ?? '',
      Status: r.status,
      'Network accounts': r._count.networkAccounts,
      Participations: r._count.participations,
      Facebook: r.facebook ?? '',
      Instagram: r.instagram ?? '',
      Youtube: r.youtube ?? '',
      Tiktok: r.tiktok ?? '',
      Twitter: r.twitter ?? '',
      Linkedin: r.linkedin ?? '',
      Company: r.companyName ?? '',
      'Company Website': r.companyWebsite ?? '',
      'Phone 1': r.phone1 ?? '',
      'Phone 2': r.phone2 ?? '',
      'Address 1': r.address1 ?? '',
      'Address 2': r.address2 ?? '',
      'Created at': r.createdAt.toISOString(),
      'Updated at': r.updatedAt.toISOString(),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flat), 'Affiliate Profiles');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="affiliate-profiles.xlsx"',
      },
    });
  }

  // Detail scope · one profile
  const profileId = Number(scope);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-scope' }, { status: 400 });
  }
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, baseScope] },
    include: {
      owner: { select: { id: true, name: true, email: true, role: true } },
      networkAccounts: {
        include: {
          selfHostedOffer: { select: { projectCode: true, offerName: true, affiliateNetwork: true } },
        },
      },
      participations: {
        include: {
          offer: { select: { projectCode: true, offerName: true, landingDomain: true } },
        },
      },
    },
  });
  if (!profile) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      {
        Code: profile.profileCode,
        'Full name': profile.fullName,
        'First name': profile.firstName ?? '',
        'Last name': profile.lastName ?? '',
        Mail: profile.mail ?? '',
        'PayPal Mail': profile.paypalMail ?? '',
        'Phone 1': profile.phone1 ?? '',
        'Phone 2': profile.phone2 ?? '',
        'Address 1': profile.address1 ?? '',
        'Address 2': profile.address2 ?? '',
        Facebook: profile.facebook ?? '',
        Instagram: profile.instagram ?? '',
        Youtube: profile.youtube ?? '',
        Tiktok: profile.tiktok ?? '',
        Twitter: profile.twitter ?? '',
        Linkedin: profile.linkedin ?? '',
        Company: profile.companyName ?? '',
        'Company Website': profile.companyWebsite ?? '',
        'About me': profile.aboutMe ?? '',
        'How promote': profile.howPromote ?? '',
        'Why join': profile.whyJoin ?? '',
        Owner: profile.owner.name,
        'Owner email': profile.owner.email,
        'Owner role': profile.owner.role ?? '',
        Status: profile.status,
        'Created at': profile.createdAt.toISOString(),
        'Updated at': profile.updatedAt.toISOString(),
      },
    ]),
    'Persona',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      profile.networkAccounts.map((a) => ({
        'Network (resolved)': resolveNetworkName(a),
        'Network key (raw)': a.networkKey,
        Kind: a.selfHostedOfferId != null ? 'self-hosted' : 'marketplace',
        'Self-hosted offer': a.selfHostedOffer?.projectCode ?? '',
        'Login email': a.loginEmail ?? '',
        'Approval status': a.approvalStatus ?? '',
        'Payout method': a.payoutMethod ?? '',
        'Payout destination': a.payoutDestination ?? '',
        'Registered at': a.registeredAt ? a.registeredAt.toISOString() : '',
        Note: a.note ?? '',
      })),
    ),
    'Network accounts',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      profile.participations.map((p) => ({
        Code: p.code,
        Offer: p.offer.offerName,
        'Offer code': p.offer.projectCode ?? '',
        Domain: p.offer.landingDomain,
        Status: p.regStatus ?? '',
        'Registered at': p.registeredAt ? p.registeredAt.toISOString() : '',
      })),
    ),
    'Participations',
  );
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="affiliate-profile-${profile.profileCode}.xlsx"`,
    },
  });
}
