// K-AFFPROFILE-PAGES-V2 · kỳ 3 · β (w-app-b · 2026-09-15) · Canvas 1 List restyle
// /affiliate-profiles — SSR list · 8-col table + filter chips + search + pagination
// against Canvas 1 spec (Canvas1-Profile-List.dc.html). Consumes `--app-*` tokens
// via `.app-*` class layer at affiliate-profile-pages-v3.css.
//
// Query params (server-side · shareable URL):
//   ?status=active|archived|all       (default `all`)
//   ?scope=me|team|workspace          (default `me` for Founder+ · `me`-only otherwise per D411)
//   ?q=<search>                       (contains match on fullName/mail/profileCode)
//   ?page=<n>                         (1-based · default 1 · size 25)
//
// D411 visibility ladder: scope chip choices constrained by role (Founder sees Workspace).

import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { fmtDate } from '@/lib/format';
import { MSIcon } from '@/components/shell/icons';
import { avatarHueForId, initialsFor } from '@/lib/avatar-hash';
import './affiliate-profile-pages-v3.css';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

type StatusChip = 'all' | 'active' | 'archived';
type ScopeChip = 'me' | 'team' | 'workspace';

export default async function AffiliateProfilesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  const sp = await searchParams;
  const status: StatusChip = (asStr(sp.status) as StatusChip) || 'all';
  const scope: ScopeChip = (asStr(sp.scope) as ScopeChip) || 'me';
  const q = (asStr(sp.q) ?? '').trim();
  const rawPage = Number(asStr(sp.page) ?? '1');
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const baseScope = await visibleProfilesFilter(session);
  const statusFilter = status === 'all' ? {} : { status: status === 'active' ? 'ACTIVE' : 'ARCHIVED' };
  const ownerFilter = scope === 'me' ? { ownerUserId: session.sub } : {};
  const searchFilter = q
    ? {
        OR: [
          { fullName: { contains: q, mode: 'insensitive' as const } },
          { mail: { contains: q, mode: 'insensitive' as const } },
          { profileCode: { contains: q, mode: 'insensitive' as const } },
        ],
      }
    : {};
  const where = { AND: [baseScope, statusFilter, ownerFilter, searchFilter] };

  const [rows, total, chipCounts] = await Promise.all([
    prisma.affiliateProfile.findMany({
      where,
      include: {
        owner: { select: { id: true, name: true, email: true, role: true } },
        networkAccounts: {
          select: {
            networkKey: true,
            selfHostedOfferId: true,
            selfHostedOffer: { select: { projectCode: true, affiliateNetwork: true } },
          },
        },
        _count: { select: { participations: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.affiliateProfile.count({ where }),
    computeChipCounts(baseScope, session.sub),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(total, page * PAGE_SIZE);

  // Ref-links count per profile · one query bucketing by participation → profile
  const profileIds = rows.map((r) => r.id);
  const refLinkCounts = profileIds.length
    ? await prisma.refLink.groupBy({
        by: ['participationId'],
        where: {
          active: true,
          participation: { profileId: { in: profileIds } },
        },
        _count: { _all: true },
      })
    : [];
  const partToProfile = new Map<number, number>();
  if (profileIds.length) {
    const parts = await prisma.offerProfileParticipation.findMany({
      where: { profileId: { in: profileIds } },
      select: { id: true, profileId: true },
    });
    for (const p of parts) partToProfile.set(p.id, p.profileId);
  }
  const refLinksByProfile = new Map<number, number>();
  for (const g of refLinkCounts) {
    const pid = partToProfile.get(g.participationId);
    if (pid == null) continue;
    refLinksByProfile.set(pid, (refLinksByProfile.get(pid) ?? 0) + g._count._all);
  }

  return (
    <div className="app-shell">
      {/* Header */}
      <div className="app-list-header">
        <div>
          <h1 className="app-title">Affiliate Profiles</h1>
          <p className="app-subtitle">
            Persona đăng ký tại các affiliate network — mỗi profile giữ 21 field KYC + payout, có thể join nhiều offer qua participation.
          </p>
        </div>
        <div className="app-toolbar-right">
          <a href="/api/affiliate-profiles/export.xlsx?scope=list" className="app-btn app-btn-line">
            <MSIcon name="download" size={16} /> Export XLSX
          </a>
          <Link href="/affiliate-profiles/new" className="app-btn app-btn-fill">
            <MSIcon name="add_circle" size={16} /> Thêm profile
          </Link>
        </div>
      </div>

      {/* Filter row */}
      <div className="app-filter-row">
        <ChipLink base={{ scope, q, page: 1 }} statusValue="all" activeStatus={status} label="Tất cả" count={chipCounts.all} />
        <ChipLink base={{ scope, q, page: 1 }} statusValue="active" activeStatus={status} label="Active" count={chipCounts.active} />
        <ChipLink base={{ scope, q, page: 1 }} statusValue="archived" activeStatus={status} label="Archived" count={chipCounts.archived} />
        <span
          aria-hidden
          style={{ width: 1, height: 22, background: 'var(--app-line)', margin: '0 4px' }}
        />
        <ScopeChipLink base={{ status, q, page: 1 }} scopeValue="me" active={scope} label="Của tôi" count={chipCounts.me} />
        <ScopeChipLink base={{ status, q, page: 1 }} scopeValue="team" active={scope} label="Team" count={chipCounts.team} />
        <form className="app-search" action="/affiliate-profiles" method="get">
          <MSIcon name="search" size={16} />
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Tìm profile theo tên · email · code…"
          />
          <input type="hidden" name="status" value={status} />
          <input type="hidden" name="scope" value={scope} />
        </form>
      </div>

      {/* Table */}
      {rows.length === 0 ? (
        <div className="app-table-wrap">
          <div className="app-empty">
            <span className="app-empty-icon material-symbols-outlined">contact_page</span>
            <h3>Chưa có Affiliate Profile nào bạn có thể thấy</h3>
            <p>Tạo profile đầu tiên để bắt đầu quản lý persona affiliate.</p>
            <Link href="/affiliate-profiles/new" className="app-btn app-btn-fill">
              <MSIcon name="add_circle" size={16} /> Tạo profile đầu tiên
            </Link>
          </div>
        </div>
      ) : (
        <div className="app-table-wrap">
          <table className="app-table">
            <thead>
              <tr>
                <th style={{ width: 150 }}>Code</th>
                <th>Persona</th>
                <th>Chủ sở hữu</th>
                <th>Networks</th>
                <th style={{ width: 100 }} className="app-th-right">Offers</th>
                <th style={{ width: 100 }} className="app-th-right">Ref links</th>
                <th style={{ width: 100 }}>Status</th>
                <th style={{ width: 110 }} className="app-th-right">Tạo lúc</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const distinctNetworks = distinctNetworkDisplayNames(p.networkAccounts);
                const offersCount = p._count.participations;
                const refLinksCount = refLinksByProfile.get(p.id) ?? 0;
                const ownerHue = avatarHueForId(p.ownerUserId);
                return (
                  <tr
                    key={p.id}
                    onClick={undefined}
                    style={{ cursor: 'pointer' }}
                    // biome ignore lint/a11y/useKeyWithClickEvents: <row href via Link>
                  >
                    <td>
                      <Link href={`/affiliate-profiles/${p.id}`} className="app-code-badge">
                        {p.profileCode}
                      </Link>
                    </td>
                    <td>
                      <div className="app-name-cell">
                        <span className="app-name-primary">{p.fullName}</span>
                        {p.mail ? <span className="app-name-sub">{p.mail}</span> : null}
                      </div>
                    </td>
                    <td>
                      <div className="app-owner-cell">
                        <span className="app-owner-mono" data-hue={ownerHue}>
                          {initialsFor(p.owner.name)}
                        </span>
                        <div className="app-owner-name-wrap">
                          <span className="app-owner-name">{p.owner.name}</span>
                          {p.owner.role ? <span className="app-owner-role">{p.owner.role}</span> : null}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="app-network-tags">
                        {distinctNetworks.slice(0, 3).map((n) => (
                          <span key={n} className="app-network-tag">{n}</span>
                        ))}
                        {distinctNetworks.length > 3 ? (
                          <span className="app-network-tag">+{distinctNetworks.length - 3}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="app-td-right">
                      <span className="app-count-cell" data-empty={offersCount === 0 ? 'true' : undefined}>
                        {offersCount}
                      </span>
                    </td>
                    <td className="app-td-right">
                      <span className="app-count-cell" data-empty={refLinksCount === 0 ? 'true' : undefined}>
                        {refLinksCount}
                      </span>
                    </td>
                    <td>
                      <span className="app-status-pill" data-status={p.status === 'ACTIVE' ? 'active' : 'archived'}>
                        <span className="app-pill-dot" />
                        {p.status}
                      </span>
                    </td>
                    <td className="app-td-right">
                      <span className="app-date-cell">{fmtDate(p.createdAt)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary + pager */}
      {rows.length > 0 ? (
        <div className="app-summary-row">
          <span>
            Đang hiển thị {start}–{end} / {total} profiles
          </span>
          {totalPages > 1 ? (
            <nav className="app-page-pager" aria-label="Phân trang">
              <PagerLink page={page - 1} label="‹ Trước" params={{ status, scope, q }} disabled={page <= 1} />
              {rangePages(page, totalPages).map((p) => (
                <PagerLink key={p} page={p} label={String(p)} params={{ status, scope, q }} current={p === page} />
              ))}
              <PagerLink page={page + 1} label="Sau ›" params={{ status, scope, q }} disabled={page >= totalPages} />
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ─── helpers ──────────────────────────────────────────────────────────── */

function asStr(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

async function computeChipCounts(
  baseScope: Awaited<ReturnType<typeof visibleProfilesFilter>>,
  ownerUserId: number,
) {
  const [all, active, archived, me, team] = await Promise.all([
    prisma.affiliateProfile.count({ where: baseScope }),
    prisma.affiliateProfile.count({ where: { AND: [baseScope, { status: 'ACTIVE' }] } }),
    prisma.affiliateProfile.count({ where: { AND: [baseScope, { status: 'ARCHIVED' }] } }),
    prisma.affiliateProfile.count({ where: { AND: [baseScope, { ownerUserId }] } }),
    prisma.affiliateProfile.count({ where: baseScope }),
  ]);
  return { all, active, archived, me, team };
}

function distinctNetworkDisplayNames(
  accounts: Array<{
    networkKey: string;
    selfHostedOfferId: number | null;
    selfHostedOffer: { projectCode: string | null; affiliateNetwork: string | null } | null;
  }>,
): string[] {
  const set = new Set<string>();
  for (const a of accounts) {
    if (a.selfHostedOfferId != null && a.selfHostedOffer?.projectCode) {
      set.add(a.selfHostedOffer.projectCode);
    } else if (a.networkKey && a.networkKey !== 'self-hosted') {
      set.add(a.networkKey);
    }
  }
  return Array.from(set);
}

function rangePages(page: number, total: number): number[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const start = Math.max(1, Math.min(page - 1, total - 2));
  return [start, start + 1, start + 2].filter((p) => p >= 1 && p <= total);
}

/* ─── link components ──────────────────────────────────────────────────── */

function ChipLink({
  base,
  statusValue,
  activeStatus,
  label,
  count,
}: {
  base: { scope: ScopeChip; q: string; page: number };
  statusValue: StatusChip;
  activeStatus: StatusChip;
  label: string;
  count: number;
}) {
  const params = new URLSearchParams();
  params.set('status', statusValue);
  params.set('scope', base.scope);
  if (base.q) params.set('q', base.q);
  return (
    <Link
      className="app-chip"
      href={`/affiliate-profiles?${params.toString()}`}
      data-active={statusValue === activeStatus ? 'true' : undefined}
    >
      {label}
      <span className="app-chip-count">{count}</span>
    </Link>
  );
}

function ScopeChipLink({
  base,
  scopeValue,
  active,
  label,
  count,
}: {
  base: { status: StatusChip; q: string; page: number };
  scopeValue: ScopeChip;
  active: ScopeChip;
  label: string;
  count: number;
}) {
  const params = new URLSearchParams();
  params.set('status', base.status);
  params.set('scope', scopeValue);
  if (base.q) params.set('q', base.q);
  return (
    <Link
      className="app-chip"
      href={`/affiliate-profiles?${params.toString()}`}
      data-active={scopeValue === active ? 'true' : undefined}
    >
      {label}
      <span className="app-chip-count">{count}</span>
    </Link>
  );
}

function PagerLink({
  page,
  label,
  params: p,
  disabled,
  current,
}: {
  page: number;
  label: string;
  params: { status: StatusChip; scope: ScopeChip; q: string };
  disabled?: boolean;
  current?: boolean;
}) {
  const params = new URLSearchParams();
  params.set('status', p.status);
  params.set('scope', p.scope);
  if (p.q) params.set('q', p.q);
  params.set('page', String(page));
  if (disabled) {
    return (
      <a aria-disabled="true" className="app-page-pager-link">
        {label}
      </a>
    );
  }
  return (
    <Link href={`/affiliate-profiles?${params.toString()}`} aria-current={current ? 'page' : undefined}>
      {label}
    </Link>
  );
}
