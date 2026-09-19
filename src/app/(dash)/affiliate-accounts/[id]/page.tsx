// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · Detail page (3-tab)
// /affiliate-accounts/[id] — 3-tab MasterDataDetailShell (Chi tiết · Tham gia
// offer · Lịch sử) with 8 -5e symmetry fixes baked (composite title truncate
// 24ch · KPI strip 5 metrics · [Sửa][Xóa] · VN labels · vault card split ·
// D404 profilecode link · reveal-inside-card · empty-fallback in list).

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireSession, hasWsRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { resolveNetworkName, resolveNetworkHue, resolveNetworkIconInitials } from '@/lib/affiliate-account/network-resolver.mjs';
import CurrencyToggle from '@/components/CurrencyToggle';
import {
  MasterDataDetailShell,
  IdentityHeader,
  MetaStrip,
  KpiStrip,
  StatusPill,
  KindTag,
  RelatedSidebar,
} from '@/components/master-data-detail';
import type { PillStatus, TabConfig, MetaItem, HeroKpiItem, RelatedSection } from '@/components/master-data-detail';
import { MSIcon } from '@/components/shell/icons';
import { AffiliateAccountDetailClient } from './AffiliateAccountDetailClient';
import { HistoryTab } from './_components/HistoryTab';
import { ParticipationsTab } from './_components/ParticipationsTab';
import { AccountDeleteButton } from './AccountDeleteButton';
import '../affiliate-accounts-v3.css';

export const dynamic = 'force-dynamic';

function fmtDate(iso: string | Date | null): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

function daysSince(iso: Date | null): number {
  if (!iso) return 0;
  const now = Date.now();
  const then = iso.getTime();
  const diffMs = now - then;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0;
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

function pillStatus(raw: string | null): PillStatus {
  switch ((raw ?? '').toLowerCase()) {
    case 'approved': return 'approved';
    case 'pending':  return 'pending';
    case 'rejected': return 'rejected';
    default:         return 'pending';
  }
}

// Format USD amount · number → "$1,234" (integer for KPI display · aggregate).
function fmtUsd(n: number): string {
  if (!Number.isFinite(n)) return '$0';
  const rounded = Math.round(n);
  return `$${rounded.toLocaleString('en-US')}`;
}

export default async function AffiliateAccountDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; edit?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const accountId = Number(id);
  if (!Number.isFinite(accountId) || accountId <= 0) notFound();

  const scope = await visibleProfilesFilter(session);
  const account = await prisma.affiliateNetworkAccount.findFirst({
    where: { AND: [{ id: accountId }, { profile: scope }] },
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true } },
      selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true, affiliateNetwork: true } },
    },
  });
  if (!account) notFound();

  const canReveal = await hasWsRole(session, 'FOUNDER');
  const canManage = await hasWsRole(session, 'FOUNDER');
  const effectiveWs = await resolveEffectiveWorkspaceId(session);
  const workspaceId = effectiveWs?.wsId ?? null;

  // Participations under this account (D426 · marketplace many · self-hosted 1).
  const participations = await prisma.offerProfileParticipation.findMany({
    where: { networkAccountId: account.id },
    orderBy: [{ id: 'desc' }],
    include: {
      offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
      refLinks: { select: { id: true, code: true, active: true } },
    },
  });
  const participationIds = participations.map((p) => p.id);

  // KPI aggregates (kỳ 4 K-MONEY-GRAIN debt: writers may not yet stamp
  // refLinkId/participationId · aggregate returns $0 for backfilled-only rows
  // consistent with D405 δ AdsTab "—" ship contract).
  const commissionAgg = participationIds.length
    ? await prisma.commissionEntry.aggregate({
        where: { participationId: { in: participationIds } },
        _sum: { grossAmount: true },
      })
    : { _sum: { grossAmount: null } };
  const topupAgg = participationIds.length
    ? await prisma.campaignTopup.aggregate({
        where: { participationId: { in: participationIds } },
        _sum: { amount: true },
      })
    : { _sum: { amount: null } };

  // Audit rows scoped to this account · never SystemAuditLog (D045+D078).
  const auditRowsRaw = await prisma.auditLog.findMany({
    where: {
      OR: [
        { target: { in: ['AffiliateNetworkAccount', 'affiliate_network_account', 'network_account'] }, targetId: String(account.id) },
        { metaJson: { contains: `"networkAccountId":${account.id}` } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      createdAt: true,
      action: true,
      userId: true,
      userEmail: true,
      target: true,
      targetId: true,
      metaJson: true,
    },
  });
  const actorIds = Array.from(
    new Set(auditRowsRaw.map((l) => l.userId).filter((v): v is number => v != null)),
  );
  const users = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.name || u.email || `user#${u.id}`]));
  // D442 · row-level visibility gate for PASSWORD_REVEAL: FOUNDER+ sees all
  // reveal events on this account; sub-FOUNDER sees only their own reveals
  // (Two-layer filter: profile-scope D411 already applied above via
  // visibleProfilesFilter · this second layer applies the action-level role
  // gate on top).
  const passwordActionRe = /^(ACCOUNT|AFFILIATE_NETWORK_ACCOUNT)\.PASSWORD_/;
  const auditRowsGated = auditRowsRaw.filter((r) => {
    if (!passwordActionRe.test(r.action)) return true;
    if (canReveal) return true; // FOUNDER+ sees all reveals
    return r.userId === session.sub; // sub-FOUNDER sees own reveals only
  });
  const auditRows = auditRowsGated.map((r) => ({
    id: r.id,
    action: r.action,
    actor: {
      id: r.userId ?? null,
      name: r.userId != null ? userMap.get(r.userId) ?? `user#${r.userId}` : r.userEmail ?? '—',
      email: r.userEmail ?? undefined,
    },
    createdAt: r.createdAt.toISOString(),
    metaJson: r.metaJson,
    target: r.target,
    targetId: r.targetId,
  }));

  const networkName = resolveNetworkName({
    networkKey: account.networkKey,
    selfHostedOfferId: account.selfHostedOfferId,
    selfHostedOffer: account.selfHostedOffer,
  });
  const netHue = resolveNetworkHue({
    networkKey: account.networkKey,
    selfHostedOfferId: account.selfHostedOfferId,
    selfHostedOffer: account.selfHostedOffer,
  });
  const netInitials = resolveNetworkIconInitials({
    networkKey: account.networkKey,
    selfHostedOfferId: account.selfHostedOfferId,
    selfHostedOffer: account.selfHostedOffer,
  });
  const kind: 'marketplace' | 'self-hosted' = account.selfHostedOfferId != null ? 'self-hosted' : 'marketplace';

  const kpiItems: HeroKpiItem[] = [
    { label: 'Participations', value: participations.length },
    { label: 'Commission via', value: fmtUsd(Number(commissionAgg._sum.grossAmount ?? 0)) },
    { label: 'Topup via', value: fmtUsd(Number(topupAgg._sum.amount ?? 0)) },
    { label: 'Đã đăng ký', value: daysSince(account.registeredAt), unit: 'ngày' },
    { label: 'Duyệt', value: (account.approvalStatus ?? 'PENDING').toUpperCase(), accent: true },
  ];

  const metaItems: MetaItem[] = [
    { label: 'Đăng ký', value: fmtDate(account.registeredAt) },
    { label: 'Tạo lúc', value: fmtDate(account.createdAt) },
    { label: 'Cập nhật', value: fmtDate(account.updatedAt) },
    { label: 'Chủ profile', value: account.profile.fullName },
    { label: 'Workspace', value: `#${workspaceId ?? '—'}` },
    { label: 'Account ID', value: `#${account.id}`, mono: true },
  ];

  const activeTabId = (sp.tab ?? 'details').toLowerCase();
  const editMode = sp.edit === '1';

  const tabs: TabConfig[] = [
    { id: 'details', label: 'Chi tiết', icon: 'badge', href: `/affiliate-accounts/${account.id}?tab=details` },
    { id: 'participations', label: 'Tham gia offer', icon: 'campaign', badge: participations.length, href: `/affiliate-accounts/${account.id}?tab=participations` },
    { id: 'history', label: 'Lịch sử', icon: 'history', badge: auditRows.length, href: `/affiliate-accounts/${account.id}?tab=history` },
  ];

  const relatedSections: RelatedSection[] = [
    {
      header: 'Related',
      icon: 'link',
      items: [
        {
          icon: 'person',
          label: 'Chủ profile',
          value: account.profile.profileCode,
          href: `/affiliate-profiles/${account.profile.id}`,
        },
        ...(account.selfHostedOffer
          ? [{
              icon: 'storefront' as const,
              label: 'Self-hosted offer',
              value: account.selfHostedOffer.projectCode ?? account.selfHostedOffer.landingDomain,
              href: `/affiliate-offers/${account.selfHostedOffer.id}`,
            }]
          : []),
        {
          icon: 'group',
          label: 'Participations',
          count: participations.length,
        },
      ],
    },
    {
      header: 'Network context',
      icon: 'hub',
      items: [
        { label: 'Loại', value: kind },
        { label: 'Network', value: networkName },
        ...(account.selfHostedOffer?.landingDomain
          ? [{ label: 'Domain', value: account.selfHostedOffer.landingDomain }]
          : []),
      ],
    },
  ];

  const quickActions: RelatedSection = {
    header: 'Quick actions',
    icon: 'bolt',
    items: [
      ...(kind === 'marketplace'
        ? [{
            icon: 'link' as const,
            label: '+ Tạo participation mới',
            href: `/affiliate-profiles/${account.profile.id}?tab=participations`,
          }]
        : []),
    ],
  };
  if (quickActions.items.length > 0) relatedSections.push(quickActions);

  let tabBody: React.ReactNode;
  if (activeTabId === 'participations') {
    tabBody = (
      <ParticipationsTab
        rows={participations.map((p) => ({
          id: p.id,
          code: p.code,
          registeredAt: p.registeredAt ? p.registeredAt.toISOString() : null,
          createdAt: p.createdAt.toISOString(),
          profileCode: account.profile.profileCode,
          refLinks: p.refLinks,
          offer: p.offer,
        }))}
      />
    );
  } else if (activeTabId === 'history') {
    tabBody = <HistoryTab rows={auditRows} />;
  } else {
    tabBody = (
      <AffiliateAccountDetailClient
        canReveal={canReveal}
        canManage={canManage}
        editMode={editMode}
        initial={{
          id: account.id,
          networkKey: account.networkKey,
          networkName,
          selfHostedOfferId: account.selfHostedOfferId,
          loginEmail: account.loginEmail,
          payoutMethod: account.payoutMethod,
          payoutDestination: account.payoutDestination,
          approvalStatus: account.approvalStatus,
          note: account.note,
          registeredAt: account.registeredAt ? account.registeredAt.toISOString() : null,
          hasPassword: !!account.passwordEnc,
          passwordUpdatedAt: account.updatedAt.toISOString(),
        }}
      />
    );
  }

  return (
    <MasterDataDetailShell
      variant="aac"
      currencyToggle={<div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 0' }}><CurrencyToggle /></div>}
      breadcrumb={
        <>
          <Link href="/affiliate-accounts">Affiliate Accounts</Link>
          <span className="aac-breadcrumb-sep">›</span>
          <span>{networkName}</span>
          <span className="aac-breadcrumb-sep">›</span>
          <span>{account.profile.profileCode} × {networkName}</span>
        </>
      }
      header={
        <IdentityHeader
          variant="aac"
          avatar={
            <div className="aac-hero-icon" data-net={netHue}>
              {netInitials}
            </div>
          }
          code={account.profile.profileCode}
          title={
            <h1 className="aac-hero-name">
              <span className="aac-hero-title-persona" title={account.profile.fullName}>
                {account.profile.fullName}
              </span>
              <span className="aac-hero-title-sep">×</span>
              <span className="aac-hero-title-network">{networkName}</span>
            </h1>
          }
          statusPill={
            <StatusPill variant="aac" status={pillStatus(account.approvalStatus)}>
              {(account.approvalStatus ?? 'PENDING').toUpperCase()}
            </StatusPill>
          }
          kindTag={<KindTag variant="aac" kind={kind} />}
          subtitleRow={
            <>
              {account.loginEmail ? (
                <span><MSIcon name="mail" size={12} /> {account.loginEmail}</span>
              ) : null}
              {account.payoutMethod ? (
                <span><MSIcon name="payments" size={12} /> {account.payoutMethod}</span>
              ) : null}
              {account.selfHostedOffer ? (
                <Link href={`/affiliate-offers/${account.selfHostedOffer.id}`} className="aac-selfhosted-target">
                  {account.selfHostedOffer.projectCode ?? account.selfHostedOffer.landingDomain}
                </Link>
              ) : null}
            </>
          }
          kpiStrip={<KpiStrip variant="aac" items={kpiItems} />}
          actions={
            <>
              {canManage ? (
                <Link
                  href={`/affiliate-accounts/${account.id}?tab=details&edit=1`}
                  className="aac-btn aac-btn-line"
                >
                  <MSIcon name="edit" size={16} /> Sửa account
                </Link>
              ) : null}
              {canManage ? (
                <AccountDeleteButton accountId={account.id} personaLabel={`${account.profile.profileCode} × ${networkName}`} />
              ) : null}
            </>
          }
        />
      }
      meta={<MetaStrip variant="aac" items={metaItems} />}
      tabs={tabs}
      activeTabId={activeTabId}
      tabBody={tabBody}
      sidebar={<RelatedSidebar variant="aac" sections={relatedSections} />}
    />
  );
}
