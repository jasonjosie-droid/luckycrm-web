// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · D441 core client wrapper
// Consumes α NetworkTablist + KindTag + StatusPill + emits γ-local `.aac-*`
// atoms for filter chips · search · summary row · table cells.
//
// K-MONEY-ε HF-2 follow-up · caller contract ε.6.1 (D444): this client
// prepends the "Tất cả" tab (`key='all'` · count = Σ networks · hueSlug 'all')
// so the canonical NetworkTablist-v2 chip order is "Tất cả" first. Default
// active tab is 'all' · its body rows are the union of every network's rows
// (networks order · dedupe by row id).

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { MSIcon } from '@/components/shell/icons';
import { NetworkTablist } from '@/components/master-data-detail';
import type { NetworkTab } from '@/components/master-data-detail';
import { StatusPill } from '@/components/master-data-detail';
import { KindTag } from '@/components/master-data-detail';
import type { AvatarHue, PillStatus } from '@/components/master-data-detail';

type Account = {
  id: number;
  networkKey: string;
  selfHostedOfferId: number | null;
  loginEmail: string | null;
  payoutMethod: string | null;
  payoutDestination: string | null;
  approvalStatus: string | null;
  registeredAt: string | null;
  hasPassword: boolean;
  profile: { id: number; profileCode: string; fullName: string };
  selfHostedOffer: { id: number; projectCode: string | null; offerName: string; landingDomain: string; affiliateNetwork: string | null } | null;
  participationsCount: number;
};

// Deterministic hue from string (D376 pattern · avatar-hash monogram).
function avatarHue(seed: string): AvatarHue {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const hues: readonly AvatarHue[] = ['violet', 'cyan', 'orange', 'green', 'rose', 'amber'];
  return hues[h % hues.length];
}

function monogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase() || '?';
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

// "Tất cả" synthetic tab (caller contract ε.6.1 · D444). Chip renders no icon
// square (NetworkTablist skips it for key 'all'); the mobile disclosure row
// and hero tile show the canonical "∗" glyph.
const ALL_KEY = 'all';
const ALL_ICON = '∗';

// Approval-status label → PillStatus mapping.
function pillStatus(raw: string | null): PillStatus {
  switch ((raw ?? '').toLowerCase()) {
    case 'approved': return 'approved';
    case 'pending':  return 'pending';
    case 'rejected': return 'rejected';
    default:         return 'pending';
  }
}

export function AffiliateAccountsListClient({
  networks,
  rowsByNetwork,
  totalAccounts,
}: {
  networks: NetworkTab[];
  rowsByNetwork: Record<string, Account[]>;
  totalAccounts: number;
}) {
  // Caller contract ε.6.1 (D444): "Tất cả" is always the first chip.
  const tabs = useMemo<NetworkTab[]>(
    () => [
      {
        key: ALL_KEY,
        displayName: 'Tất cả',
        count: networks.reduce((sum, n) => sum + n.count, 0),
        hueSlug: 'all',
        iconInitials: ALL_ICON,
      },
      ...networks,
    ],
    [networks],
  );
  const [activeKey, setActiveKey] = useState<string>(ALL_KEY);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const isAll = activeKey === ALL_KEY;

  const activeNetwork = useMemo(
    () => tabs.find((n) => n.key === activeKey),
    [tabs, activeKey],
  );

  // 'all' → union of every network's rows in networks order (dedupe by id ·
  // a row resolved under two networks appears once) · else the network's rows.
  const activeRowsAll = useMemo<Account[]>(() => {
    if (!isAll) return rowsByNetwork[activeKey] ?? [];
    const seen = new Set<number>();
    const union: Account[] = [];
    for (const n of networks) {
      for (const a of rowsByNetwork[n.key] ?? []) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        union.push(a);
      }
    }
    return union;
  }, [isAll, activeKey, networks, rowsByNetwork]);

  // Filter chips (mutually exclusive · default 'all') + search over profile
  // code + fullName + login email.
  const activeRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRowsAll.filter((a) => {
      if (statusFilter !== 'all') {
        if ((a.approvalStatus ?? '').toLowerCase() !== statusFilter) return false;
      }
      if (q.length > 0) {
        const bag = [
          a.profile.profileCode,
          a.profile.fullName,
          a.loginEmail ?? '',
        ].join(' ').toLowerCase();
        if (!bag.includes(q)) return false;
      }
      return true;
    });
  }, [activeRowsAll, statusFilter, search]);

  const counts = useMemo(() => {
    const c = { all: activeRowsAll.length, approved: 0, pending: 0, rejected: 0 };
    for (const a of activeRowsAll) {
      const s = (a.approvalStatus ?? '').toLowerCase();
      if (s === 'approved') c.approved += 1;
      else if (s === 'pending') c.pending += 1;
      else if (s === 'rejected') c.rejected += 1;
    }
    return c;
  }, [activeRowsAll]);

  const isSelfHostedNetwork = activeRowsAll.some((a) => a.selfHostedOfferId != null);
  // Column divergence: a single network is either marketplace or self-hosted;
  // "Tất cả" mixes both kinds → show both columns.
  const showOfferCol = isAll || isSelfHostedNetwork;
  const showPayoutCol = isAll || !isSelfHostedNetwork;
  const colCount = 6 + (showOfferCol ? 1 : 0) + (showPayoutCol ? 1 : 0);

  // 'all' → every network listed · else every other network.
  const summaryOthers = networks
    .filter((n) => isAll || n.key !== activeKey)
    .map((n) => `${n.displayName} ${n.count}`)
    .join(' · ');

  // Total participations + ref links proxy (participationsCount only · ref
  // links kept out of γ scope · β Overview surfaces them).
  const activeParticipations = activeRowsAll.reduce((s, a) => s + a.participationsCount, 0);

  if (totalAccounts === 0) {
    return (
      <div className="aac-shell">
        <div className="aac-list-header">
          <div>
            <h1 className="aac-title">Affiliate Accounts</h1>
            <p className="aac-subtitle">
              Tài khoản đăng nhập persona × affiliate network — marketplace dùng chung hoặc self-hosted 1-1. Password AES-GCM · reveal Founder+.
            </p>
          </div>
        </div>
        <div className="aac-empty-fallback">
          <MSIcon name="lock" size={32} />
          <div className="aac-empty-fallback-title">Chưa có network account nào</div>
          <div className="aac-empty-fallback-sub">
            Mở /affiliate-profiles để thêm profile · sau đó gắn account network hoặc self-hosted offer.
          </div>
          <Link href="/affiliate-profiles" className="aac-btn aac-btn-fill">
            <MSIcon name="group_add" size={16} /> Đến Affiliate Profiles
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="aac-shell">
      <div className="aac-list-header">
        <div>
          <h1 className="aac-title">Affiliate Accounts</h1>
          <p className="aac-subtitle">
            Tài khoản đăng nhập persona × affiliate network — marketplace dùng chung (Impact · CJ · ShareASale) hoặc self-hosted 1-1 (Rewardful · UpPromote · GoAffPro · Everbee). Password AES-GCM · reveal Founder+.
          </p>
        </div>
        <div className="aac-toolbar-right">
          <button className="aac-btn aac-btn-line" type="button">
            <MSIcon name="download" size={16} /> Export XLSX
          </button>
          <Link href="/affiliate-profiles" className="aac-btn aac-btn-fill">
            <MSIcon name="add" size={16} /> Thêm account
          </Link>
        </div>
      </div>

      <NetworkTablist
        networks={tabs}
        activeKey={activeKey}
        onSelect={setActiveKey}
      >
        <div className="aac-tab-body-header">
          <div className="aac-net-hero">
            <div
              className="aac-net-hero-icon"
              data-net={activeNetwork?.hueSlug}
            >
              {activeNetwork?.iconInitials}
            </div>
            <div className="aac-net-hero-info">
              <span className="aac-net-hero-name">{activeNetwork?.displayName}</span>
              <span className="aac-net-hero-sub">
                {isAll
                  ? `${networks.length} network${networks.length === 1 ? '' : 's'}`
                  : isSelfHostedNetwork ? 'Self-hosted network' : 'Marketplace network'}
                <span className="aac-dot" aria-hidden="true" />
                {activeRowsAll.length} persona{activeRowsAll.length === 1 ? '' : 's'} tham gia
              </span>
            </div>
          </div>
          <div className="aac-tab-body-actions">
            <button className="aac-btn aac-btn-fill" type="button">
              <MSIcon name="add" size={16} />{' '}
              {isAll ? 'Thêm account' : `Thêm profile vào ${activeNetwork?.displayName ?? ''}`}
            </button>
          </div>
        </div>

        <div className="aac-filter-row">
          <span
            className="aac-chip"
            data-active={statusFilter === 'all' ? 'true' : undefined}
            onClick={() => setStatusFilter('all')}
            role="button"
            tabIndex={0}
          >
            Tất cả<span style={{ opacity: 0.7, marginLeft: 2 }}>{counts.all}</span>
          </span>
          <span
            className="aac-chip"
            data-active={statusFilter === 'approved' ? 'true' : undefined}
            onClick={() => setStatusFilter('approved')}
            role="button"
            tabIndex={0}
          >
            Approved<span style={{ opacity: 0.7, marginLeft: 2 }}>{counts.approved}</span>
          </span>
          <span
            className="aac-chip"
            data-active={statusFilter === 'pending' ? 'true' : undefined}
            onClick={() => setStatusFilter('pending')}
            role="button"
            tabIndex={0}
          >
            Pending<span style={{ opacity: 0.7, marginLeft: 2 }}>{counts.pending}</span>
          </span>
          <span
            className="aac-chip"
            data-active={statusFilter === 'rejected' ? 'true' : undefined}
            onClick={() => setStatusFilter('rejected')}
            role="button"
            tabIndex={0}
          >
            Rejected<span style={{ opacity: 0.7, marginLeft: 2 }}>{counts.rejected}</span>
          </span>
          <div className="aac-search">
            <span className="aac-search-icon" aria-hidden="true"><MSIcon name="search" size={14} /></span>
            <input
              type="text"
              placeholder="Tìm theo profile · email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <table className="aac-table">
          <thead>
            <tr>
              <th style={{ width: 240 }}>Persona</th>
              {showOfferCol ? <th style={{ width: 200 }}>Program (Offer)</th> : null}
              <th>Login email</th>
              {showPayoutCol ? <th style={{ width: 160 }}>Payout method</th> : null}
              <th style={{ width: 120 }}>Kind</th>
              <th style={{ width: 110 }}>Status</th>
              <th style={{ width: 90 }}>Vault</th>
              <th style={{ width: 110 }}>Registered</th>
              <th style={{ width: 80 }} aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {activeRows.map((a) => (
              <tr
                key={a.id}
                onClick={() => {
                  window.location.href = `/affiliate-accounts/${a.id}`;
                }}
              >
                <td>
                  <div className="aac-profile-cell">
                    <span
                      className="aac-owner-mono"
                      data-hue={avatarHue(a.profile.profileCode)}
                    >
                      {monogram(a.profile.fullName)}
                    </span>
                    <div className="aac-profile-info">
                      <span className="aac-profile-code">{a.profile.profileCode}</span>
                      <span className="aac-profile-name">{a.profile.fullName}</span>
                    </div>
                  </div>
                </td>
                {showOfferCol ? (
                  <td>
                    {a.selfHostedOffer ? (
                      <Link
                        href={`/affiliate-offers/${a.selfHostedOffer.id}`}
                        className="aac-selfhosted-target"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {a.selfHostedOffer.projectCode ?? a.selfHostedOffer.landingDomain}
                      </Link>
                    ) : (
                      <span className="aac-mute-cell">—</span>
                    )}
                  </td>
                ) : null}
                <td>
                  <span className="aac-mono">{a.loginEmail ?? '—'}</span>
                </td>
                {showPayoutCol ? (
                  <td className="aac-mute-cell">
                    {a.payoutMethod
                      ? `${a.payoutMethod}${a.payoutDestination ? ` · ${a.payoutDestination}` : ''}`
                      : '—'}
                  </td>
                ) : null}
                <td>
                  <KindTag
                    variant="aac"
                    kind={a.selfHostedOfferId != null ? 'self-hosted' : 'marketplace'}
                  />
                </td>
                <td>
                  <StatusPill variant="aac" status={pillStatus(a.approvalStatus)}>
                    {(a.approvalStatus ?? 'PENDING').toUpperCase()}
                  </StatusPill>
                </td>
                <td>
                  {a.hasPassword ? (
                    <span className="aac-vault-set">
                      <MSIcon name="lock" size={14} /> Set
                    </span>
                  ) : (
                    <span className="aac-vault-unset">— chưa set</span>
                  )}
                </td>
                <td>
                  <span className="aac-date-cell">{fmtDate(a.registeredAt)}</span>
                </td>
                <td>
                  <div className="aac-actions-cell">
                    <button
                      className="aac-icon-btn"
                      type="button"
                      title="Xem chi tiết"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.location.href = `/affiliate-accounts/${a.id}`;
                      }}
                    >
                      <MSIcon name="chevron_right" size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {activeRows.length === 0 ? (
              <tr>
                <td
                  colSpan={colCount}
                  style={{ textAlign: 'center', padding: '32px 16px' }}
                >
                  <span className="aac-mute-cell">Không có row nào khớp bộ lọc hiện tại.</span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>

        <div className="aac-summary-row">
          <span>
            {activeRowsAll.length} persona{activeRowsAll.length === 1 ? '' : 's'} đang chạy {isAll ? 'tất cả network' : activeNetwork?.displayName} · {activeParticipations} participation{activeParticipations === 1 ? '' : 's'}
          </span>
          {summaryOthers.length > 0 ? (
            <span>{isAll ? 'Theo network: ' : 'Tab khác: '}{summaryOthers}</span>
          ) : null}
        </div>
      </NetworkTablist>
    </div>
  );
}
