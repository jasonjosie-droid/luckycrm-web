// K-AFFPROFILE-PAGES-V2 · kỳ 3 · β (w-app-b · 2026-09-15) · Canvas 1 Main
// AffiliateProfileDetailClient — 5-tab shell + Identity Header + Meta + Sidebar.
// Wires `MasterDataDetailShell` (α) with `variant='app'` per D440 PATH-B.

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  MasterDataDetailShell,
  IdentityHeader,
  Avatar,
  MetaStrip,
  KpiStrip,
  HandoverPill,
  RelatedSidebar,
  PersonaSummaryCard,
  StatusPill,
  ExportXlsxButton,
  FormGroup,
} from '@/components/master-data-detail';
import { AuditTimeline } from '@/components/audit/AuditTimeline';
import { MSIcon } from '@/components/shell/icons';
import { fmtDate, fmtMoney } from '@/lib/format';
import { avatarHueForId, initialsFor } from '@/lib/avatar-hash';
import { resolveNetworkName } from '@/lib/affiliate-account/network-resolver.mjs';
import type { AuditRow, TabConfig } from '@/components/master-data-detail/types';

type NetworkAccount = {
  id: number;
  networkKey: string;
  selfHostedOfferId: number | null;
  selfHostedOffer: { id: number; projectCode: string | null; offerName: string; landingDomain: string; affiliateNetwork: string | null } | null;
  loginEmail: string | null;
  approvalStatus: string | null;
  payoutMethod: string | null;
  payoutDestination: string | null;
  registeredAt: string | null;
};

type Participation = {
  id: number;
  code: string;
  regStatus: string | null;
  registeredAt: string | null;
  offer: { id: number; projectCode: string | null; offerName: string; landingDomain: string };
  networkAccount: {
    networkKey: string;
    selfHostedOfferId: number | null;
    selfHostedOffer: { projectCode: string | null; affiliateNetwork: string | null } | null;
  };
  refLinks: Array<{ id: number; code: string; currentViaCode: string | null; active: boolean }>;
};

type Stats = {
  totalCommission: number;
  commissionReceived: number;
  commissionPending: number;
  participationCount: number;
  accountsCount: number;
  refLinksActive: number;
};

export type ProfileDetail = {
  id: number;
  workspaceId: number;
  profileCode: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  mail: string | null;
  paypalMail: string | null;
  address1: string | null;
  phone1: string | null;
  address2: string | null;
  phone2: string | null;
  facebook: string | null;
  instagram: string | null;
  youtube: string | null;
  tiktok: string | null;
  twitter: string | null;
  linkedin: string | null;
  companyName: string | null;
  companyWebsite: string | null;
  aboutMe: string | null;
  howPromote: string | null;
  whyJoin: string | null;
  status: string;
  ownerUserId: number;
  owner: { id: number; name: string; email: string; role: string | null };
  createdAt: string;
  updatedAt: string;
  networkAccounts: NetworkAccount[];
  participations: Participation[];
  stats: Stats;
};

type TabId = 'overview' | 'details' | 'accounts' | 'participations' | 'history';

export function AffiliateProfileDetailClient({
  initial,
  activeTabId,
  canManage,
}: {
  initial: ProfileDetail;
  activeTabId: TabId;
  canManage: boolean;
}) {
  const router = useRouter();
  const [p, setP] = useState<ProfileDetail>(initial);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [activityRows, setActivityRows] = useState<AuditRow[] | null>(null);

  useEffect(() => {
    if (activeTabId !== 'overview' && activeTabId !== 'history') return;
    const limit = activeTabId === 'history' ? 50 : 4;
    if (activityRows != null && activityRows.length >= limit) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/affiliate-profiles/${p.id}/activity?limit=${limit}`, { credentials: 'include' });
        const j = await res.json().catch(() => null);
        if (cancelled) return;
        if (j?.ok && Array.isArray(j.rows)) {
          setActivityRows(
            j.rows.map((r: {
              id: number;
              action: string;
              actor: { id: number | null; name: string; email?: string };
              createdAt: string;
              target?: string | null;
              targetId?: string | null;
              metaJson?: string | null;
            }) => ({
              id: r.id, action: r.action, actor: r.actor, createdAt: r.createdAt,
              target: r.target ?? null, targetId: r.targetId ?? null, metaJson: r.metaJson ?? null,
            })),
          );
        }
      } catch { /* silent · activity is best-effort */ }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabId, p.id]);

  const isActive = p.status === 'ACTIVE';
  const personaHue = avatarHueForId(p.id);

  const tabs: TabConfig[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'dashboard', href: `/affiliate-profiles/${p.id}?tab=overview` },
    { id: 'details', label: 'Hồ sơ', icon: 'badge', href: `/affiliate-profiles/${p.id}?tab=details` },
    { id: 'accounts', label: 'Network accounts', icon: 'account_circle', href: `/affiliate-profiles/${p.id}?tab=accounts`, badge: p.stats.accountsCount },
    { id: 'participations', label: 'Participations', icon: 'campaign', href: `/affiliate-profiles/${p.id}?tab=participations`, badge: p.stats.participationCount },
    { id: 'history', label: 'Lịch sử', icon: 'history', href: `/affiliate-profiles/${p.id}?tab=history` },
  ];

  async function saveEdits(patch: Partial<ProfileDetail>) {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-profiles/${p.id}`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      setP((s) => ({ ...s, ...patch }));
      setEditing(false);
      router.refresh();
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  async function handover(toUserId: number) {
    if (!Number.isFinite(toUserId) || toUserId <= 0) { setError('Nhập User ID hợp lệ để bàn giao'); return; }
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-profiles/${p.id}/handover`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toUserId }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      setHandoverOpen(false);
      router.refresh();
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  async function archive() {
    if (!confirm('Lưu trữ profile này? (soft archive · có thể un-archive sau)')) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-profiles/${p.id}/archive`, {
        method: 'POST', credentials: 'include',
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      router.push('/affiliate-profiles');
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  function exportXlsx() {
    window.location.href = `/api/affiliate-profiles/export.xlsx?scope=${p.id}`;
  }

  const breadcrumb = (
    <>
      <Link href="/">Operations</Link>
      <span className="app-crumb-sep">›</span>
      <Link href="/affiliate-profiles">Affiliate Profiles</Link>
      <span className="app-crumb-sep">›</span>
      <span>{p.profileCode}</span>
    </>
  );

  const header = (
    <IdentityHeader
      variant="app"
      avatar={<Avatar variant="app" hue={personaHue}>{initialsFor(p.fullName)}</Avatar>}
      code={p.profileCode}
      title={p.fullName}
      statusPill={
        <StatusPill variant="app" status={isActive ? 'active' : 'archived'}>{p.status}</StatusPill>
      }
      subtitleRow={
        <>
          {p.mail ? (
            <span className="app-hero-contact-item">
              <MSIcon name="mail" size={14} /> {p.mail}
            </span>
          ) : null}
          {p.mail && p.paypalMail ? <span>·</span> : null}
          {p.paypalMail ? (
            <span className="app-hero-contact-item">
              <MSIcon name="credit_card" size={14} /> PayPal: {p.paypalMail}
            </span>
          ) : null}
        </>
      }
      handoverPill={
        <HandoverPill
          variant="app"
          currentOwner={{ id: p.owner.id, name: p.owner.name, role: p.owner.role }}
          onOpenPicker={() => setHandoverOpen(true)}
          canManage={canManage}
        />
      }
      actions={
        <>
          {activeTabId === 'details' && editing ? null : (
            <button
              type="button"
              className="app-btn app-btn-fill"
              onClick={() => { setEditing(true); router.push(`/affiliate-profiles/${p.id}?tab=details`); }}
              disabled={!canManage || !isActive}
            >
              <MSIcon name="edit" size={14} /> Sửa hồ sơ
            </button>
          )}
          <ExportXlsxButton variant="app" onClick={exportXlsx} label="Export XLSX" />
          {isActive ? (
            <button
              type="button"
              className="app-btn app-btn-line"
              onClick={archive}
              disabled={!canManage || busy}
            >
              <MSIcon name="archive" size={14} /> Lưu trữ
            </button>
          ) : null}
        </>
      }
    />
  );

  const meta = (
    <MetaStrip
      variant="app"
      items={[
        { label: 'Tạo lúc', value: fmtDate(p.createdAt) },
        { label: 'Cập nhật', value: fmtDate(p.updatedAt) },
        { label: 'Workspace', value: `#${p.workspaceId}` },
        { label: 'Persona code', value: p.profileCode, mono: true },
        { label: 'Owner ID', value: `#${p.ownerUserId}`, mono: true },
      ]}
    />
  );

  const sidebar = (
    <>
      <RelatedSidebar
        variant="app"
        sections={[
          {
            header: 'Related',
            icon: 'hub',
            items: [
              { icon: 'account_circle', label: 'Network accounts', count: p.stats.accountsCount, href: `/affiliate-profiles/${p.id}?tab=accounts` },
              { icon: 'campaign', label: 'Participations', count: p.stats.participationCount, href: `/affiliate-profiles/${p.id}?tab=participations` },
              { icon: 'link', label: 'Ref links', count: p.stats.refLinksActive, href: `/affiliate-profiles/${p.id}?tab=participations` },
              { icon: 'attach_money', label: 'Total commission', value: fmtMoney(p.stats.totalCommission, 'USD'), href: `/affiliate-profiles/${p.id}?tab=history` },
            ],
          },
        ]}
      />
      <div className="app-side-card">
        <div className="app-side-card-header">
          <MSIcon name="bolt" size={14} /> Quick actions
        </div>
        <div className="app-quick-actions">
          <Link href={`/affiliate-profiles/${p.id}?tab=accounts`} className="app-btn app-btn-fill">
            <MSIcon name="add_circle" size={14} /> Thêm network account
          </Link>
          <Link href={`/affiliate-profiles/${p.id}?tab=participations`} className="app-btn app-btn-line">
            <MSIcon name="campaign" size={14} /> Join offer mới
          </Link>
          {canManage ? (
            <button type="button" className="app-btn app-btn-line" onClick={() => setHandoverOpen(true)}>
              <MSIcon name="swap_horiz" size={14} /> Bàn giao xuống dưới
            </button>
          ) : null}
          <button type="button" className="app-btn app-btn-line" onClick={exportXlsx}>
            <MSIcon name="download" size={14} /> Export chi tiết
          </button>
        </div>
      </div>
      <PersonaSummaryCard
        variant="app"
        header="Persona summary"
        icon="info"
        items={[
          { label: 'Full name', value: p.fullName },
          { label: 'First / Last', value: `${p.firstName ?? '—'} / ${p.lastName ?? '—'}` },
          { label: 'Facebook', value: p.facebook ?? '—', href: p.facebook ?? undefined },
          { label: 'Instagram', value: p.instagram ?? '—' },
          { label: 'Company', value: p.companyName ?? '—' },
          { label: 'Website', value: p.companyWebsite ?? '—', href: p.companyWebsite ?? undefined },
        ]}
        footerNote={`Sửa hồ sơ → xem toàn bộ 21 field ở tab "Hồ sơ"`}
      />
    </>
  );

  const tabBody = renderTabBody({
    activeTabId,
    p,
    activityRows,
    editing,
    setEditing,
    saveEdits,
    busy,
    canManage,
  });

  return (
    <>
      <MasterDataDetailShell
        variant="app"
        breadcrumb={breadcrumb}
        header={header}
        meta={meta}
        tabs={tabs}
        activeTabId={activeTabId}
        tabBody={tabBody}
        sidebar={sidebar}
      />
      {error ? (
        <div style={{ position: 'fixed', bottom: 20, right: 20, background: 'var(--app-pill-refunded-bg)', color: 'var(--app-pill-refunded-fg)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--app-pill-refunded-border)', maxWidth: 320 }}>
          {error}
          <button
            type="button"
            onClick={() => setError(null)}
            style={{ marginLeft: 8, background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >×</button>
        </div>
      ) : null}
      {handoverOpen ? (
        <HandoverPickerModal
          onClose={() => setHandoverOpen(false)}
          onSubmit={handover}
          busy={busy}
        />
      ) : null}
    </>
  );
}

/* ─── Tab body dispatch ───────────────────────────────────────────────── */

function renderTabBody({
  activeTabId,
  p,
  activityRows,
  editing,
  setEditing,
  saveEdits,
  busy,
  canManage,
}: {
  activeTabId: TabId;
  p: ProfileDetail;
  activityRows: AuditRow[] | null;
  editing: boolean;
  setEditing: (v: boolean) => void;
  saveEdits: (patch: Partial<ProfileDetail>) => Promise<void>;
  busy: boolean;
  canManage: boolean;
}) {
  switch (activeTabId) {
    case 'overview':
      return <OverviewTabBody p={p} activityRows={activityRows} />;
    case 'details':
      return <DetailsTabBody p={p} editing={editing} setEditing={setEditing} saveEdits={saveEdits} busy={busy} canManage={canManage} />;
    case 'accounts':
      return <AccountsTabBody p={p} />;
    case 'participations':
      return <ParticipationsTabBody p={p} />;
    case 'history':
      return <HistoryTabBody p={p} activityRows={activityRows} />;
  }
}

/* ─── Overview tab ────────────────────────────────────────────────────── */

function OverviewTabBody({
  p,
  activityRows,
}: {
  p: ProfileDetail;
  activityRows: AuditRow[] | null;
}) {
  return (
    <>
      <KpiStrip
        variant="app"
        items={[
          {
            key: 'participations',
            hue: 'participations',
            label: 'Participations',
            icon: 'campaign',
            value: p.stats.participationCount,
            sub: p.stats.participationCount > 0 ? `${p.stats.participationCount} đang chạy` : '—',
          },
          {
            key: 'accounts',
            hue: 'accounts',
            label: 'Network accounts',
            icon: 'account_circle',
            value: p.stats.accountsCount,
            sub: describeAccountsMix(p.networkAccounts),
          },
          {
            key: 'reflinks',
            hue: 'reflinks',
            label: 'Ref links active',
            icon: 'link',
            value: p.stats.refLinksActive,
            sub: p.stats.refLinksActive > 0 ? `${p.stats.refLinksActive} link đang chạy` : 'Chưa có link',
          },
          {
            key: 'commission',
            hue: 'commission',
            label: 'Commission (accrual)',
            icon: 'attach_money',
            value: fmtMoney(p.stats.totalCommission, 'USD'),
            sub: `Received ${fmtMoney(p.stats.commissionReceived, 'USD')} · Pending ${fmtMoney(p.stats.commissionPending, 'USD')}`,
          },
        ]}
      />
      <div className="app-section">
        <div className="app-section-header">
          <span className="app-section-title">
            <MSIcon name="account_circle" size={18} /> Network accounts
            <span className="app-section-count">· {p.networkAccounts.length}</span>
          </span>
          <Link href={`/affiliate-profiles/${p.id}?tab=accounts`} className="app-section-action">Xem tất cả →</Link>
        </div>
        <NetworkAccountsInlineTable rows={p.networkAccounts.slice(0, 5)} />
      </div>
      <div className="app-section">
        <div className="app-section-header">
          <span className="app-section-title">
            <MSIcon name="campaign" size={18} /> Đang tham gia offer
            <span className="app-section-count">· {p.participations.length}</span>
          </span>
          <Link href={`/affiliate-profiles/${p.id}?tab=participations`} className="app-section-action">Xem tất cả →</Link>
        </div>
        <ParticipationsInlineTable rows={p.participations.slice(0, 5)} profileCode={p.profileCode} />
      </div>
      <div className="app-section">
        <div className="app-section-header">
          <span className="app-section-title">
            <MSIcon name="history" size={18} /> Hoạt động gần đây
          </span>
          <Link href={`/affiliate-profiles/${p.id}?tab=history`} className="app-section-action">Xem toàn bộ →</Link>
        </div>
        <AuditTimeline
          variant="app"
          rows={activityRows ?? []}
          emptyStateLabel="Chưa có hoạt động nào."
        />
      </div>
    </>
  );
}

function describeAccountsMix(accounts: NetworkAccount[]): string {
  const marketplace = accounts.filter((a) => a.selfHostedOfferId == null).length;
  const selfHosted = accounts.filter((a) => a.selfHostedOfferId != null).length;
  if (marketplace === 0 && selfHosted === 0) return '—';
  const parts: string[] = [];
  if (marketplace > 0) parts.push(`${marketplace} marketplace`);
  if (selfHosted > 0) parts.push(`${selfHosted} self-hosted`);
  return parts.join(' · ');
}

/* ─── Inline tables (used in Overview + also full tabs) ──────────────────── */

function NetworkAccountsInlineTable({ rows }: { rows: NetworkAccount[] }) {
  if (rows.length === 0) {
    return (
      <div className="app-placeholder-note">
        Chưa có network account. <Link href="/affiliate-accounts">+ Thêm network account</Link>
      </div>
    );
  }
  return (
    <table className="app-inline-table">
      <thead>
        <tr>
          <th style={{ width: 200 }}>Network</th>
          <th>Login</th>
          <th>Payout</th>
          <th style={{ width: 110 }}>Status</th>
          <th style={{ width: 110 }}>Registered</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => {
          const displayName = resolveNetworkName(a);
          const kind: 'marketplace' | 'self-hosted' = a.selfHostedOfferId != null ? 'self-hosted' : 'marketplace';
          const status = normalizeAccountStatus(a.approvalStatus);
          return (
            <tr key={a.id} onClick={() => (window.location.href = `/affiliate-accounts/${a.id}`)}>
              <td>
                <span className="app-network-cell">
                  <span className="app-network-icon">{displayName.slice(0, 2)}</span>
                  <span className="app-network-name">{displayName}</span>
                  <span className="app-kind-tag" data-kind={kind}>{kind}</span>
                </span>
              </td>
              <td>{a.loginEmail ?? '—'}</td>
              <td>{a.payoutMethod ? `${a.payoutMethod}${a.payoutDestination ? ' · ' + a.payoutDestination : ''}` : '—'}</td>
              <td>
                <StatusPill variant="app" status={status}>{(a.approvalStatus ?? '—').toUpperCase()}</StatusPill>
              </td>
              <td><span className="app-date-cell">{a.registeredAt ? fmtDate(a.registeredAt) : '—'}</span></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ParticipationsInlineTable({ rows, profileCode }: { rows: Participation[]; profileCode: string }) {
  if (rows.length === 0) {
    return (
      <div className="app-placeholder-note">
        Chưa tham gia offer nào. Join một offer để bắt đầu chạy commission.
      </div>
    );
  }
  return (
    <table className="app-inline-table">
      <thead>
        <tr>
          <th>Offer</th>
          <th>Participation code</th>
          <th>Ref links</th>
          <th style={{ width: 130 }}>Network</th>
          <th style={{ width: 110 }}>Since</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((pp) => (
          <tr key={pp.id} onClick={() => (window.location.href = `/affiliate-offers/${pp.offer.id}?profilecode=${encodeURIComponent(profileCode)}`)}>
            <td>
              <div className="app-name-cell">
                <span className="app-name-primary">{pp.offer.offerName}</span>
                <span className="app-name-sub">{pp.offer.landingDomain}</span>
              </div>
            </td>
            <td><span className="app-code-badge">{pp.code}</span></td>
            <td>
              {pp.refLinks.length === 0 ? <span style={{ color: 'var(--app-mute-2)' }}>—</span> : null}
              {pp.refLinks.map((l) => (
                <span key={l.id} className="app-reflink-chip" data-active={l.active ? undefined : 'false'}>
                  {l.code.split('-').pop() ?? l.code}
                </span>
              ))}
            </td>
            <td><span className="app-network-name">{resolveNetworkName(pp.networkAccount)}</span></td>
            <td><span className="app-date-cell">{pp.registeredAt ? fmtDate(pp.registeredAt) : '—'}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function normalizeAccountStatus(s: string | null): 'active' | 'pending' | 'archived' {
  const v = (s ?? '').toLowerCase();
  if (v === 'approved' || v === 'active') return 'active';
  if (v === 'archived' || v === 'rejected' || v === 'declined') return 'archived';
  return 'pending';
}

/* ─── Details tab (Hồ sơ · 21-field 6-group) ─────────────────────────── */

const FIELD_GROUPS: Array<{ title: string; fields: Array<{ k: keyof ProfileDetail; label: string; textarea?: boolean; wide?: boolean }> }> = [
  {
    title: 'Basic',
    fields: [
      { k: 'fullName', label: 'Full name' },
      { k: 'firstName', label: 'First name' },
      { k: 'lastName', label: 'Last name' },
    ],
  },
  {
    title: 'Contact',
    fields: [
      { k: 'mail', label: 'Mail' },
      { k: 'paypalMail', label: 'PayPal Mail' },
      { k: 'phone1', label: 'Phone 1' },
      { k: 'phone2', label: 'Phone 2' },
    ],
  },
  {
    title: 'Address',
    fields: [
      { k: 'address1', label: 'Address 1 (US/CA)', wide: true },
      { k: 'address2', label: 'Address 2 (HK/SG)', wide: true },
    ],
  },
  {
    title: 'Social',
    fields: [
      { k: 'facebook', label: 'Facebook' },
      { k: 'instagram', label: 'Instagram' },
      { k: 'youtube', label: 'Youtube' },
      { k: 'tiktok', label: 'Tiktok' },
      { k: 'twitter', label: 'Twitter' },
      { k: 'linkedin', label: 'Linkedin' },
    ],
  },
  {
    title: 'Company',
    fields: [
      { k: 'companyName', label: 'Company name' },
      { k: 'companyWebsite', label: 'Company website' },
    ],
  },
  {
    title: 'Story',
    fields: [
      { k: 'aboutMe', label: 'About me', textarea: true, wide: true },
      { k: 'howPromote', label: 'How would you promote our product?', textarea: true, wide: true },
      { k: 'whyJoin', label: 'Why interested in joining?', textarea: true, wide: true },
    ],
  },
];

function DetailsTabBody({
  p,
  editing,
  setEditing,
  saveEdits,
  busy,
  canManage,
}: {
  p: ProfileDetail;
  editing: boolean;
  setEditing: (v: boolean) => void;
  saveEdits: (patch: Partial<ProfileDetail>) => Promise<void>;
  busy: boolean;
  canManage: boolean;
}) {
  const [draft, setDraft] = useState<Partial<ProfileDetail>>({});
  function onChange(k: keyof ProfileDetail, v: string) {
    setDraft((s) => ({ ...s, [k]: v.length ? v : null }));
  }
  function readValue(k: keyof ProfileDetail): string {
    const v = draft[k] !== undefined ? draft[k] : p[k];
    return v == null ? '' : String(v);
  }
  async function onSave() {
    if (Object.keys(draft).length === 0) { setEditing(false); return; }
    await saveEdits(draft);
    setDraft({});
  }
  return (
    <>
      {FIELD_GROUPS.map((g, gi) => (
        <FormGroup variant="app" key={g.title} title={g.title} delay={0.02 * gi + 0.05}>
          {g.fields.map((f) => (
            <label key={String(f.k)} className="app-form-field" data-wide={f.wide ? 'true' : undefined}>
              <span className="app-form-label">{f.label}</span>
              {f.textarea ? (
                <textarea
                  className="app-form-input-shape"
                  data-textarea="true"
                  value={readValue(f.k)}
                  onChange={(e) => onChange(f.k, e.target.value)}
                  readOnly={!editing}
                  disabled={!editing}
                  rows={3}
                />
              ) : (
                <input
                  className="app-form-input-shape"
                  type="text"
                  value={readValue(f.k)}
                  onChange={(e) => onChange(f.k, e.target.value)}
                  readOnly={!editing}
                  disabled={!editing}
                />
              )}
            </label>
          ))}
        </FormGroup>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        {editing ? (
          <>
            <button type="button" className="app-btn app-btn-fill" onClick={onSave} disabled={busy}>
              <MSIcon name="save" size={14} /> {busy ? 'Đang lưu…' : 'Lưu'}
            </button>
            <button type="button" className="app-btn app-btn-line" onClick={() => { setEditing(false); setDraft({}); }} disabled={busy}>
              Huỷ
            </button>
          </>
        ) : (
          <button
            type="button"
            className="app-btn app-btn-fill"
            onClick={() => setEditing(true)}
            disabled={!canManage || p.status === 'ARCHIVED'}
          >
            <MSIcon name="edit" size={14} /> Sửa hồ sơ
          </button>
        )}
      </div>
    </>
  );
}

/* ─── Accounts tab (full · reuse inline table styling) ────────────────── */

function AccountsTabBody({ p }: { p: ProfileDetail }) {
  return (
    <div className="app-section">
      <div className="app-section-header">
        <span className="app-section-title">
          <MSIcon name="account_circle" size={18} /> Network accounts
          <span className="app-section-count">· {p.networkAccounts.length}</span>
        </span>
        <Link href="/affiliate-accounts" className="app-section-action">Trang tổng →</Link>
      </div>
      <NetworkAccountsInlineTable rows={p.networkAccounts} />
    </div>
  );
}

/* ─── Participations tab (full) ───────────────────────────────────────── */

function ParticipationsTabBody({ p }: { p: ProfileDetail }) {
  return (
    <div className="app-section">
      <div className="app-section-header">
        <span className="app-section-title">
          <MSIcon name="campaign" size={18} /> Đang tham gia offer
          <span className="app-section-count">· {p.participations.length}</span>
        </span>
      </div>
      <ParticipationsInlineTable rows={p.participations} profileCode={p.profileCode} />
    </div>
  );
}

/* ─── History tab (full audit list) ───────────────────────────────────── */

function HistoryTabBody({
  p,
  activityRows,
}: {
  p: ProfileDetail;
  activityRows: AuditRow[] | null;
}) {
  return (
    <div className="app-section">
      <div className="app-section-header">
        <span className="app-section-title">
          <MSIcon name="history" size={18} /> Lịch sử · {p.profileCode}
        </span>
      </div>
      <AuditTimeline
        variant="app"
        rows={activityRows ?? []}
        emptyStateLabel="Chưa có hoạt động nào."
      />
    </div>
  );
}

/* ─── Handover picker modal (simple prompt · Phase 2 upgrade to searchable) */

function HandoverPickerModal({
  onClose,
  onSubmit,
  busy,
}: {
  onClose: () => void;
  onSubmit: (toUserId: number) => Promise<void>;
  busy: boolean;
}) {
  const [uid, setUid] = useState('');
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 12, 8, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 'var(--z-modal)' as unknown as number }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--app-surface)', borderRadius: 'var(--app-radius-lg)', padding: 20, minWidth: 320, maxWidth: 480, boxShadow: 'var(--app-shadow-btn-hover)' }}
      >
        <h3 style={{ margin: '0 0 8px', fontSize: 'var(--app-fs-16)', fontWeight: 650 }}>Bàn giao profile</h3>
        <p style={{ margin: '0 0 12px', fontSize: 'var(--app-fs-12)', color: 'var(--app-mute)' }}>
          Chỉ được bàn giao xuống vai thấp hơn (Founder → Leader/Staff · Leader → Staff). D410.
        </p>
        <label className="app-form-field">
          <span className="app-form-label">User ID người nhận</span>
          <input
            className="app-form-input-shape"
            type="number"
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="Ví dụ: 42"
            autoFocus
          />
        </label>
        <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
          <button type="button" className="app-btn app-btn-line" onClick={onClose} disabled={busy}>Huỷ</button>
          <button
            type="button"
            className="app-btn app-btn-fill"
            onClick={() => onSubmit(Number(uid))}
            disabled={busy || !uid.trim()}
          >
            <MSIcon name="swap_horiz" size={14} /> Giao
          </button>
        </div>
      </div>
    </div>
  );
}
