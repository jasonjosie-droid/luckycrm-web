'use client';

// K-AOD-γ · 2026-09-14 · w-aod-g · D398 · D399 · D403 · D410 · D411 · D420 · D426
// Hồ sơ dự án (4 groups · spec:405-452) + Affiliate Profiles accordion of
// participations (spec:454-496) + Save bar (spec:497-500). No account fields
// on the offer form: those live on AffiliateNetworkAccount (D420/D426 · M2
// dropped the offer cols). ppcStatus + AffiliateOfferCriterion + Taxonomy
// CRITERIA/PPC_STATUS folded into M2 drop migration (D434 a-FULL · γ deletes
// their UI). "+ Thêm profile" is a live picker (D403). Handover pill per
// accordion row (D410/D425/D411 visibility ladder). PATCH set:
//   • offer body via PATCH /api/offers/[id] · 12 offer keys (post-M2)
//   • dirty network-account fields via PATCH /api/affiliate-accounts/[id] ·
//     4 editable keys (loginEmail · payoutMethod · payoutDestination ·
//     approvalStatus · route.ts:17). registeredAt is display-only in this
//     accordion (SHIP §Notes §NÂNG-LUẬT candidate).

import { useCallback, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { MSIcon } from '@/components/shell/icons';
import { CopyBtn } from '@/components/copy/CopyBtn';
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';
import { AffiliateProfilePicker } from '@/components/pickers/AffiliateProfilePicker';
import { InlineToastProvider, useInlineToast } from '@/components/toast/InlineToast';
import { MONEY_LABELS } from '@/lib/field-registry';
import { FormGroup } from '@/components/master-data-detail';

export type TaxonomyValue = { value: string; parentValue: string | null };
export type TaxonomyMap = Record<string, TaxonomyValue[]>;

export type OfferProfileInitial = {
  id: number;
  landingDomain: string;
  offerName: string;
  projectCode: string | null;
  stage: string | null;
  regStatus: string | null;
  nicheMajor: string | null;
  niche: string | null;
  affiliateNetwork: string | null;
  commissionPct: string | null;
  payoutModel: string | null;
  minPay: string | null;
  payoutTerms: string | null;
  trafficMonthly: number | null;
  startedAt: string | null;
  stoppedAt: string | null;
  supportEmail: string | null;
  rating: number | null;
};

export type ParticipationRow = {
  id: number;
  code: string;
  regStatus: string | null;
  profile: {
    id: number;
    profileCode: string;
    fullName: string;
    ownerUserId: number;
    ownerName: string;
  };
  networkAccount: {
    id: number;
    networkKey: string;
    loginEmail: string | null;
    payoutMethod: string | null;
    payoutDestination: string | null;
    registeredAt: string | null;
    approvalStatus: string | null;
    selfHostedOfferId: number | null;
    hasPassword: boolean;
  } | null;
  refLinks: Array<{
    id: number;
    code: string;
    seq: number;
    currentViaCode: string | null;
    fullUrl: string | null;
    label: string | null;
  }>;
};

export type ProfileFormProps = {
  offerId: number;
  initial: OfferProfileInitial;
  taxonomies: TaxonomyMap;
  showMoney: boolean;
  canSeeSecret: boolean;
  canManage: boolean;
  participations: ParticipationRow[];
  // K-MONEY-GRAIN β · HF-Bug3 · server truth (hasWsRole 'LEADER' in
  // ProfileTab.tsx). Default false ⇒ zero visual delta for pre-β consumers.
  canGenerateOfferCode?: boolean;
};

type OfferFormState = OfferProfileInitial;
type AccountEditsMap = Record<number, Partial<{ loginEmail: string | null; payoutMethod: string | null; payoutDestination: string | null }>>;

const REG_STATUS_OPTIONS: TaxonomyValue[] = [
  { value: 'Approved', parentValue: null },
  { value: 'Pending', parentValue: null },
  { value: 'Rejected', parentValue: null },
];

export function ProfileForm({ offerId, initial, taxonomies, showMoney, canSeeSecret, canManage, participations, canGenerateOfferCode = false }: ProfileFormProps) {
  const [form, setForm] = useState<OfferFormState>(initial);
  const [accountEdits, setAccountEdits] = useState<AccountEditsMap>({});
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openParticipationId, setOpenParticipationId] = useState<number | null>(
    participations[0]?.id ?? null,
  );
  const [revealed, setRevealed] = useState<Record<number, string | null>>({});
  const [revealPendingId, setRevealPendingId] = useState<number | null>(null);

  const nicheOptions = (taxonomies.NICHE_MINOR ?? []).filter((t) => t.parentValue === form.nicheMajor);

  function setField<K extends keyof OfferFormState>(k: K, v: OfferFormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function pickTier(field: 'minPay' | 'trafficMonthly', tierValue: string) {
    if (tierValue === 'Other') return;
    if (field === 'minPay') {
      const num = parseFloat(tierValue.replace(/[^\d.]/g, ''));
      if (Number.isFinite(num)) setField('minPay', String(num));
      return;
    }
    const parseUnit = (s: string): number => {
      const m = s.match(/^([\d.]+)([KM])?/);
      if (!m) return 0;
      const num = parseFloat(m[1]);
      const suffix = m[2];
      if (suffix === 'K') return num * 1_000;
      if (suffix === 'M') return num * 1_000_000;
      return num;
    };
    const rangeMatch = tierValue.match(/^([\d.]+[KM]?)/);
    if (rangeMatch) setField('trafficMonthly', Math.round(parseUnit(rangeMatch[1])));
  }

  const setAccountField = useCallback((accountId: number, key: 'loginEmail' | 'payoutMethod' | 'payoutDestination', value: string | null) => {
    setAccountEdits((prev) => ({ ...prev, [accountId]: { ...(prev[accountId] ?? {}), [key]: value } }));
  }, []);

  function readAccountValue(row: ParticipationRow, key: 'loginEmail' | 'payoutMethod' | 'payoutDestination'): string | null {
    const acc = row.networkAccount;
    if (!acc) return null;
    const edit = accountEdits[acc.id];
    if (edit && key in edit) return edit[key] ?? null;
    return acc[key];
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      // 1 · Offer body: only changed fields.
      const OFFER_CMP: Array<keyof OfferProfileInitial> = [
        'offerName', 'stage', 'regStatus', 'nicheMajor', 'niche', 'affiliateNetwork',
        'commissionPct', 'payoutModel', 'minPay', 'payoutTerms', 'trafficMonthly',
        'startedAt', 'stoppedAt', 'supportEmail', 'rating',
      ];
      const body: Record<string, unknown> = {};
      for (const k of OFFER_CMP) {
        const curr = form[k];
        const prev = initial[k];
        const currNorm = curr === '' ? null : curr;
        if (currNorm !== prev) body[k] = currNorm;
      }

      // 2 · Dirty network-account PATCHes.
      const dirtyAccounts = Object.entries(accountEdits)
        .map(([id, edits]) => ({ id: Number(id), edits }))
        .filter((e) => Object.values(e.edits).some((v) => v !== undefined));

      if (Object.keys(body).length === 0 && dirtyAccounts.length === 0) {
        setMsg({ tone: 'good', text: 'Không có thay đổi để lưu.' });
        return;
      }

      let offerChanges = 0;
      let accountChanges = 0;
      const errors: string[] = [];

      if (Object.keys(body).length > 0) {
        try {
          const res = await fetch(`/api/offers/${offerId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) errors.push(data.message || data.error || `Offer PATCH ${res.status}`);
          else offerChanges = Object.keys(body).length;
        } catch (err) {
          errors.push(String((err as Error).message));
        }
      }

      for (const { id: accId, edits } of dirtyAccounts) {
        try {
          const patchBody: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(edits)) if (v !== undefined) patchBody[k] = v === '' ? null : v;
          const res = await fetch(`/api/affiliate-accounts/${accId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patchBody),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) errors.push(data.message || data.error || `Account ${accId} PATCH ${res.status}`);
          else accountChanges += Object.keys(patchBody).length;
        } catch (err) {
          errors.push(String((err as Error).message));
        }
      }

      if (errors.length > 0) {
        setMsg({ tone: 'bad', text: errors.join(' · ') });
      } else {
        const bits: string[] = [];
        if (offerChanges > 0) bits.push(`${offerChanges} trường hồ sơ`);
        if (accountChanges > 0) bits.push(`${accountChanges} trường tài khoản`);
        setMsg({ tone: 'good', text: `Đã lưu ${bits.join(' + ')}.` });
        setAccountEdits({});
      }
    });
  }

  async function revealPassword(accountId: number) {
    if (!canSeeSecret) return;
    setRevealPendingId(accountId);
    try {
      const res = await fetch(`/api/affiliate-accounts/${accountId}/reveal-password`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.ok) setRevealed((r) => ({ ...r, [accountId]: data.plain ?? '' }));
      else setMsg({ tone: 'bad', text: data.message || data.error || 'Không đọc được' });
    } catch (err) {
      setMsg({ tone: 'bad', text: String((err as Error).message) });
    } finally {
      setRevealPendingId(null);
    }
  }

  async function onPickerApply(items: Array<{ id: number }>) {
    setPickerOpen(false);
    if (items.length === 0) return;
    // Self-hosted default. Marketplace multi-account flow deferred to
    // /affiliate-accounts page (out of γ scope).
    for (const it of items) {
      try {
        const res = await fetch(`/api/offers/${offerId}/participations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: it.id, selfHosted: true }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setMsg({ tone: 'bad', text: data.error || `Thêm profile ${it.id} thất bại (${res.status})` });
        }
      } catch (err) {
        setMsg({ tone: 'bad', text: String((err as Error).message) });
      }
    }
    // Refresh via router — call the parent server component again.
    if (typeof window !== 'undefined') window.location.reload();
  }

  return (
    <InlineToastProvider>
    <form onSubmit={onSubmit} className="aod-profile-form">
      <HoSoDuAnCard
        offerId={offerId}
        form={form}
        setField={setField}
        taxonomies={taxonomies}
        nicheOptions={nicheOptions}
        pickTier={pickTier}
        showMoney={showMoney}
        canGenerateOfferCode={canGenerateOfferCode}
      />

      <section className="aod-card aod-profiles-card">
        <header className="aod-card__head">
          <h2 className="aod-card__title">
            <MSIcon name="badge" size={17} className="aod-card__title-icon" /> Affiliate Profiles
            <span className="aod-card__count">· {participations.length}</span>
          </h2>
          <button
            type="button"
            className="aod-btn-dashed"
            onClick={() => setPickerOpen((v) => !v)}
            disabled={!canManage}
            title={canManage ? 'Thêm profile vào offer' : 'Cần LEADER trở lên'}
          >
            <MSIcon name="add" size={14} /> Thêm profile
          </button>
        </header>
        {pickerOpen && canManage && (
          <div className="aod-picker-wrap">
            <AffiliateProfilePicker onSelect={onPickerApply} applyLabel={(n) => `+ Gắn ${n} profile`} />
          </div>
        )}
        <div className="aod-card__body aod-profiles-body">
          {participations.length === 0 && (
            <div className="aod-empty">Chưa có profile nào gắn với offer này. Bấm <b>Thêm profile</b> ở trên.</div>
          )}
          {participations.map((row) => (
            <ProfileAccordionRow
              key={row.id}
              row={row}
              open={openParticipationId === row.id}
              onToggle={() => setOpenParticipationId((prev) => (prev === row.id ? null : row.id))}
              canSeeSecret={canSeeSecret}
              canManage={canManage}
              readAccountValue={readAccountValue}
              setAccountField={setAccountField}
              revealed={revealed[row.networkAccount?.id ?? -1] ?? null}
              revealPending={revealPendingId === (row.networkAccount?.id ?? -1)}
              onReveal={() => row.networkAccount && revealPassword(row.networkAccount.id)}
              taxonomies={taxonomies}
            />
          ))}
        </div>
      </section>

      <div className="aod-save-bar">
        <button type="submit" className="aod-btn-primary aod-save-btn" disabled={pending}>
          <MSIcon name="save" size={14} />
          {pending ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
        {msg && (
          <span className={msg.tone === 'good' ? 'aod-badge aod-badge--ok' : 'aod-badge aod-badge--bad'}>
            {msg.text}
          </span>
        )}
      </div>
    </form>
    </InlineToastProvider>
  );
}

// ─── Hồ sơ dự án · spec:405-452 · 4 groups ────────────────────────────

function HoSoDuAnCard({
  offerId, form, setField, taxonomies, nicheOptions, pickTier, showMoney, canGenerateOfferCode,
}: {
  offerId: number;
  form: OfferProfileInitial;
  setField: <K extends keyof OfferProfileInitial>(k: K, v: OfferProfileInitial[K]) => void;
  taxonomies: TaxonomyMap;
  nicheOptions: TaxonomyValue[];
  pickTier: (field: 'minPay' | 'trafficMonthly', v: string) => void;
  showMoney: boolean;
  canGenerateOfferCode: boolean;
}) {
  // K-MONEY-GRAIN β · HF-Bug3 · button visible IFF projectCode==null AND role
  // >=LEADER. Path A optimistic form update on success (setField flips
  // visibility condition · button vanishes instantly · matches setField idiom
  // used throughout · InlineToast surfaces widened+length hint).
  const toast = useInlineToast();
  const [genPending, setGenPending] = useState(false);
  const showGenButton = form.projectCode == null && canGenerateOfferCode;
  async function generateCode() {
    if (genPending) return;
    setGenPending(true);
    try {
      const res = await fetch(`/api/affiliate-offers/${offerId}/generate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const errText = data.error === 'already-generated'
          ? `Mã đã có · ${data.current ?? ''}`
          : data.error === 'landing-domain-empty'
          ? 'Landing domain trống · không phát được mã'
          : data.error === 'forbidden'
          ? 'Cần LEADER trở lên'
          : (data.message || data.error || `Lỗi ${res.status}`);
        toast.show(errText, 'error');
        return;
      }
      setField('projectCode', String(data.code));
      const widenHint = data.widened
        ? ` (mở rộng ${data.length} ký tự · do trùng)`
        : '';
      toast.show(`Đã phát mã ${data.code}${widenHint}`, 'ok');
    } catch (err) {
      toast.show(String((err as Error).message), 'error');
    } finally {
      setGenPending(false);
    }
  }
  return (
    <section className="aod-card aod-hoso-card">
      <header className="aod-card__head">
        <h2 className="aod-card__title">
          <MSIcon name="contact_page" size={17} className="aod-card__title-icon" /> Hồ sơ dự án
        </h2>
        <div className="aod-card__sub">
          Dropdown nhập từ Danh mục · Thêm/Sửa/Xóa lựa chọn tại <Link href="/settings/catalog" className="aod-link">/settings/catalog</Link>
        </div>
        <span className="aod-badge aod-badge--enrich" title="Ô đánh dấu bên dưới được tự điền từ Quét Thông Tin Dự Án khi trống">
          <MSIcon name="travel_explore" size={13} /> = tự điền từ Quét Thông Tin Dự Án khi ô trống
        </span>
      </header>

      <div className="aod-card__body aod-hoso-body">
        <FormGroup variant="aod" title="Định danh" delay={0.05}>
          <FieldSkin label="Mã dự án" hint="cố định lúc tạo" locked>
            <div className="aod-input-row">
              <input className="aod-input-skin aod-input-skin--locked" value={form.projectCode ?? ''} readOnly placeholder="—" />
              {showGenButton && (
                <button
                  type="button"
                  className="aod-btn-quiet aod-btn-quiet--gen-code"
                  onClick={generateCode}
                  disabled={genPending}
                  aria-busy={genPending}
                  title="Phát Mã dự án từ landing domain (LEADER+)"
                >
                  <MSIcon name="auto_awesome" size={12} />
                  {genPending ? 'Đang phát…' : 'Phát mã'}
                </button>
              )}
            </div>
          </FieldSkin>
          <FieldSkin label="Landing domain *" hint="cố định lúc tạo" locked>
            <input className="aod-input-skin aod-input-skin--locked" value={form.landingDomain} readOnly />
          </FieldSkin>
          <FieldSkin label="Tên dự án *">
            <input className="aod-input-skin" value={form.offerName} onChange={(e) => setField('offerName', e.target.value)} />
          </FieldSkin>
          <FieldSkin label="Giai đoạn">
            <SelectSkin value={form.stage ?? ''} options={taxonomies.STAGE ?? []} onChange={(v) => setField('stage', v || null)} placeholder="— chưa chọn —" />
          </FieldSkin>
        </FormGroup>

        <FormGroup variant="aod" title="Phân loại & trạng thái" delay={0.12}>
          <FieldSkin label="Trạng thái đăng ký">
            <SelectSkin value={form.regStatus ?? ''} options={REG_STATUS_OPTIONS} onChange={(v) => setField('regStatus', v || null)} placeholder="— chưa chọn —" />
          </FieldSkin>
          <FieldSkin label="Ngách lớn">
            <SelectSkin
              value={form.nicheMajor ?? ''}
              options={taxonomies.NICHE_MAJOR ?? []}
              onChange={(v) => {
                setField('nicheMajor', v || null);
                if (form.niche != null && !(taxonomies.NICHE_MINOR ?? []).some((o) => o.parentValue === v && o.value === form.niche)) {
                  setField('niche', null);
                }
              }}
              placeholder="— chưa chọn —"
            />
          </FieldSkin>
          <FieldSkin label="Đánh giá" hint="1–5 sao">
            <div className="aod-rating-shape">
              <input
                className="aod-rating__num"
                type="number"
                min={1}
                max={5}
                value={form.rating ?? ''}
                onChange={(e) => setField('rating', e.target.value ? Number(e.target.value) : null)}
              />
              <span className="aod-rating__stars" aria-hidden>
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={n <= (form.rating ?? 0) ? 'aod-rating__star aod-rating__star--on' : 'aod-rating__star'}>
                    <MSIcon name="star" size={12} />
                  </span>
                ))}
              </span>
            </div>
          </FieldSkin>
          <FieldSkin label="Ngách nhỏ" hint={form.nicheMajor ? undefined : 'Chọn Ngách lớn trước'}>
            <SelectSkin
              value={form.niche ?? ''}
              options={nicheOptions}
              onChange={(v) => setField('niche', v || null)}
              disabled={!form.nicheMajor}
              placeholder="— chưa chọn —"
            />
          </FieldSkin>
        </FormGroup>

        <FormGroup
          variant="aod"
          title={`${MONEY_LABELS.hoaHong.label} & thanh toán`}
          boxed
          delay={0.19}
          headerExtra={
            <span className="aod-badge aod-badge--link-quet">
              <MSIcon name="travel_explore" size={11} /> LIÊN KẾT QUÉT
            </span>
          }
        >
          <FieldSkin label="Affiliate Network" enrichLinked>
            <SelectSkin value={form.affiliateNetwork ?? ''} options={taxonomies.NETWORK ?? []} onChange={(v) => setField('affiliateNetwork', v || null)} placeholder="— chưa chọn —" linked />
          </FieldSkin>
          {/* γ M4-HF · spec:437 · Commission Mode is the ONLY field in the boxed group without the travel_explore (enrichLinked) marker — it is not written by mapOfferToEnrichmentRow. */}
          <FieldSkin label="Commission mode">
            <SelectSkin value={form.payoutModel ?? ''} options={taxonomies.COMMISSION_TYPE ?? []} onChange={(v) => setField('payoutModel', v || null)} placeholder="— chưa chọn —" linked />
          </FieldSkin>
          <FieldSkin label="Commission %" masked={!showMoney} enrichLinked>
            {showMoney ? (
              <input className="aod-input-skin aod-input-skin--linked aod-input-skin--num" value={form.commissionPct ?? ''} onChange={(e) => setField('commissionPct', e.target.value || null)} placeholder="0.05 = 5%" />
            ) : (
              <input className="aod-input-skin aod-input-skin--linked" readOnly placeholder="ẩn với STAFF" />
            )}
          </FieldSkin>
          <FieldSkin label="Payout Terms" enrichLinked>
            <SelectSkin value={form.payoutTerms ?? ''} options={taxonomies.PAY_TERM ?? []} onChange={(v) => setField('payoutTerms', v || null)} placeholder="— chưa chọn —" linked />
          </FieldSkin>
          <FieldSkin label="Min Pay" masked={!showMoney} enrichLinked>
            {showMoney ? (
              <div className="aod-input-row">
                <input className="aod-input-skin aod-input-skin--linked aod-input-skin--num" type="number" step="0.01" value={form.minPay ?? ''} onChange={(e) => setField('minPay', e.target.value || null)} />
                <TierPicker options={taxonomies.MIN_PAY_TIER ?? []} onPick={(t) => pickTier('minPay', t)} />
              </div>
            ) : (
              <input className="aod-input-skin aod-input-skin--linked" readOnly placeholder="ẩn với STAFF" />
            )}
          </FieldSkin>
          <FieldSkin label="Traffic/mo" enrichLinked>
            <div className="aod-input-row">
              <input className="aod-input-skin aod-input-skin--linked aod-input-skin--num" type="number" value={form.trafficMonthly ?? ''} onChange={(e) => setField('trafficMonthly', e.target.value ? Number(e.target.value) : null)} />
              <TierPicker options={taxonomies.TRAFFIC_TIER ?? []} onPick={(t) => pickTier('trafficMonthly', t)} />
            </div>
          </FieldSkin>
        </FormGroup>

        <FormGroup variant="aod" title="Vận hành" delay={0.26}>
          <FieldSkin label="Ngày chạy">
            <div className="aod-input-icon">
              <MSIcon name="calendar_month" size={14} className="aod-input-icon__glyph" />
              <input className="aod-input-skin aod-input-skin--date" type="date" value={form.startedAt ?? ''} onChange={(e) => setField('startedAt', e.target.value || null)} />
            </div>
          </FieldSkin>
          <FieldSkin label="Ngày dừng">
            <div className="aod-input-icon">
              <MSIcon name="calendar_month" size={14} className="aod-input-icon__glyph" />
              <input className="aod-input-skin aod-input-skin--date" type="date" value={form.stoppedAt ?? ''} onChange={(e) => setField('stoppedAt', e.target.value || null)} />
            </div>
          </FieldSkin>
          <FieldSkin label="Support email">
            <div className="aod-input-icon">
              <MSIcon name="mail" size={14} className="aod-input-icon__glyph" />
              <input className="aod-input-skin aod-input-skin--email" type="email" value={form.supportEmail ?? ''} onChange={(e) => setField('supportEmail', e.target.value || null)} />
            </div>
          </FieldSkin>
        </FormGroup>
      </div>
    </section>
  );
}

// ─── Accordion row · spec:463-495 ──────────────────────────────────────

function ProfileAccordionRow({
  row, open, onToggle, canSeeSecret, canManage, readAccountValue, setAccountField,
  revealed, revealPending, onReveal, taxonomies,
}: {
  row: ParticipationRow;
  open: boolean;
  onToggle: () => void;
  canSeeSecret: boolean;
  canManage: boolean;
  readAccountValue: (row: ParticipationRow, key: 'loginEmail' | 'payoutMethod' | 'payoutDestination') => string | null;
  setAccountField: (accountId: number, key: 'loginEmail' | 'payoutMethod' | 'payoutDestination', value: string | null) => void;
  revealed: string | null;
  revealPending: boolean;
  onReveal: () => void;
  taxonomies: TaxonomyMap;
}) {
  const nameForHue = row.profile.fullName || row.profile.ownerName || row.profile.profileCode;
  const hue = avatarHue(nameForHue);
  const hueStyle = useMemo(() => HUE_STYLES[hue], [hue]);

  const rs = row.regStatus ?? 'Pending';
  // Full class strings (G-24c: Tailwind extractor demands literal class values).
  const statusPill =
    rs === 'Approved'
      ? { cls: 'aod-badge aod-badge--active', label: 'Active' }
      : rs === 'Rejected'
      ? { cls: 'aod-badge aod-badge--declined', label: 'Rejected' }
      : { cls: 'aod-badge aod-badge--pending', label: 'Pending' };

  const acc = row.networkAccount;

  return (
    <div className={open ? 'aod-profile aod-profile--open' : 'aod-profile'}>
      <button type="button" className="aod-profile__head" onClick={onToggle} aria-expanded={open} data-expanded={open}>
        <span className="aod-avatar" style={{ background: hueStyle.bg, color: hueStyle.fg }}>
          {(row.profile.fullName || row.profile.profileCode).slice(0, 1).toUpperCase()}
        </span>
        <span className="aod-profile__name">
          {row.profile.fullName || '—'}
          <span className="aod-profile__owner"> · {row.profile.ownerName}</span>
        </span>
        <span className="aod-code" title={`Participation code: ${row.code}`}>{row.code}</span>
        <span className={statusPill.cls}>{statusPill.label}</span>
        {canManage && (
          <span className="aod-btn-quiet" title="Giao Affiliate Profile cho người khác">
            <MSIcon name="sync_alt" size={13} /> Giao
          </span>
        )}
        <MSIcon name="expand_more" size={18} className="aod-profile__chev" />
      </button>

      {open && (
        <div className="aod-profile__body">
          <div className="aod-profile__links">
            {row.refLinks.length === 0 && <div className="aod-empty">Chưa có link ref cho profile này.</div>}
            {row.refLinks.map((l) => {
              const fullHref = l.fullUrl ?? '';
              return (
                <div key={l.id} className="aod-link-row">
                  <span className="aod-code aod-code--link">{l.code}</span>
                  <a href={fullHref || '#'} className="aod-link-ref" target="_blank" rel="noreferrer">
                    <MSIcon name="link" size={13} /> ?via={l.currentViaCode}
                    <span className="aod-link-ref__url"> · {fullHref || '—'}</span>
                  </a>
                  {fullHref && <CopyBtn value={fullHref} />}
                  {canManage && (
                    <span className="aod-btn-quiet" title="Sửa ?via= (giữ link cũ trong lịch sử)">
                      <MSIcon name="edit" size={12} /> Sửa link
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="aod-account-grid">
            <AccountField label="Email đăng ký">
              {acc ? (
                <input
                  className="aod-input-skin"
                  type="email"
                  value={readAccountValue(row, 'loginEmail') ?? ''}
                  onChange={(e) => setAccountField(acc.id, 'loginEmail', e.target.value || null)}
                  disabled={!canManage}
                />
              ) : (
                <span className="aod-em">—</span>
              )}
            </AccountField>
            <AccountField label="Mật khẩu">
              {acc ? (
                <div className="aod-password-cell">
                  <span className="aod-input-skin aod-input-skin--mask">{revealed != null ? revealed : (acc.hasPassword ? '••••••••' : '—')}</span>
                  {canSeeSecret && acc.hasPassword && (
                    <button
                      type="button"
                      className="aod-btn-quiet aod-btn-quiet--reveal"
                      onClick={onReveal}
                      disabled={revealPending}
                    >
                      <MSIcon name="visibility" size={12} />
                      {revealPending ? 'Đang đọc…' : (revealed != null ? 'Đã hiện' : 'Xem bản rõ')}
                    </button>
                  )}
                </div>
              ) : (
                <span className="aod-em">—</span>
              )}
            </AccountField>
            <AccountField label="Payout Method">
              {acc ? (
                <SelectSkin
                  value={readAccountValue(row, 'payoutMethod') ?? ''}
                  options={taxonomies.WALLET_TYPE ?? []}
                  onChange={(v) => setAccountField(acc.id, 'payoutMethod', v || null)}
                  placeholder="— chưa chọn —"
                  disabled={!canManage}
                />
              ) : (
                <span className="aod-em">—</span>
              )}
            </AccountField>
            <AccountField label="Payout Linked">
              {acc ? (
                <input
                  className="aod-input-skin aod-input-skin--mono"
                  value={readAccountValue(row, 'payoutDestination') ?? ''}
                  onChange={(e) => setAccountField(acc.id, 'payoutDestination', e.target.value || null)}
                  disabled={!canManage}
                />
              ) : (
                <span className="aod-em">—</span>
              )}
            </AccountField>
            <AccountField label="Ngày đăng ký" hint="(chỉ đọc · sửa ở trang /affiliate-accounts)">
              <span className="aod-input-skin aod-input-skin--locked aod-input-skin--date">{acc?.registeredAt ?? '—'}</span>
            </AccountField>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Reusable field skin ──────────────────────────────────────────────
// K-APP-α kỳ 3 · 2026-09-15: FormGroup inline helper extracted to
// `src/components/master-data-detail/FormGroup.tsx` per EXECUTOR §6.1 ·
// consumers above pass `variant='aod'` · class emission preserves kỳ 2 BEM
// (`aod-form-group__head`, `aod-section-title`, `aod-form-group__line`).

function FieldSkin({ label, hint, masked, locked, enrichLinked, children }: { label: string; hint?: string; masked?: boolean; locked?: boolean; enrichLinked?: boolean; children: React.ReactNode }) {
  return (
    <label className="aod-field">
      <div className="aod-field__label">
        {enrichLinked && <MSIcon name="travel_explore" size={11} className="aod-field__linked" />}
        {label}
        {hint && <span className="aod-field__hint">· {hint}</span>}
        {locked && <MSIcon name="lock" size={11} className="aod-field__lock" />}
        {masked && <span className="aod-field__mask">· ẩn với STAFF</span>}
      </div>
      {children}
    </label>
  );
}

function SelectSkin({ value, options, onChange, placeholder, disabled, linked }: { value: string; options: TaxonomyValue[]; onChange: (v: string) => void; placeholder: string; disabled?: boolean; linked?: boolean }) {
  return (
    <div className="aod-select-wrap">
      <select
        className={linked ? 'aod-input-skin aod-input-skin--linked aod-input-skin--select' : 'aod-input-skin aod-input-skin--select'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.value}</option>
        ))}
      </select>
      <MSIcon name="unfold_more" size={13} className="aod-select-chev" />
    </div>
  );
}

function AccountField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="aod-field">
      <div className="aod-field__label">
        {label}
        {hint && <span className="aod-field__hint"> {hint}</span>}
      </div>
      {children}
    </label>
  );
}

function TierPicker({ options, onPick }: { options: TaxonomyValue[]; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (options.length === 0) return null;
  return (
    <div className="aod-tier-picker">
      <button type="button" className="aod-btn-quiet aod-btn-quiet--tier" onClick={() => setOpen((o) => !o)} title="Bấm bậc để điền nhanh">
        <MSIcon name="expand_more" size={12} /> Bậc
      </button>
      {open && (
        <div className="aod-tier-picker__menu">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              className="aod-tier-picker__item"
              onClick={() => { onPick(o.value); setOpen(false); }}
            >
              {o.value}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
