'use client';

// K7b · V2+V4 · form Profile đầy đủ với Save flow (2026-08-17 · D51·D52·D54·D55·D56·D104·D108).
// Client component vì có state + fetch PATCH onSubmit. ProfileTab (server) fetch dữ liệu
// dropdown từ Taxonomy rồi pass xuống làm props.
//
// Dropdown ĐỌC `Taxonomy` (V2 · CẤM mảng cứng — guard K7a-v2 (d)/(i) sẽ ĐỎ):
//   STAGE · NICHE_MAJOR · NICHE_MINOR (lọc theo nicheMajor) · CRITERIA (lọc theo nicheMajor)
//   · COMMISSION_TYPE · PAY_TERM · PPC_STATUS · NETWORK · WALLET_TYPE
//
// Thang bấm nhanh (V5 · D108b): TRAFFIC_TIER (8) · MIN_PAY_TIER (9) — chọn bậc ⇒ điền số vào ô;
// người dùng sửa lại được. Mục 'Other' ⇒ không điền gì.
//
// Mật khẩu (V4 · D51·D104): ô nhập bên client CHỈ để GHI; bản rõ chỉ FOUNDER+ nhìn được, che
// ở SERVER (M3b — cấm gửi bản mã xuống client rồi ẩn bằng CSS). Prop `canSeeSecret` bật thì
// mới có nút "Xem" gọi endpoint riêng.

import { useState, useTransition } from 'react';
import { Icon } from '@/components/shell/icons';

// Kiểu chuỗi giá trị taxonomy — server truyền xuống dưới dạng
// { kind: [{ value, parentValue? }, ...] }.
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
  ppcStatus: string | null;
  trafficMonthly: number | null;
  startedAt: string | null;
  stoppedAt: string | null;
  supportEmail: string | null;
  rating: number | null;
  regEmail: string | null;
  kycName: string | null;
  walletType: string | null;
  walletAddress: string | null;
  registeredAt: string | null;
  hasRegPassword: boolean;
};

export type ProfileFormProps = {
  offerId: number;
  initial: OfferProfileInitial;
  taxonomies: TaxonomyMap;
  showMoney: boolean;
  canSeeSecret: boolean; // FOUNDER+ · D51
};

type FormState = OfferProfileInitial & { regPassword: string };

const SINGLE_LEVEL_KINDS = ['STAGE', 'NICHE_MAJOR', 'COMMISSION_TYPE', 'PAY_TERM', 'PPC_STATUS', 'NETWORK', 'WALLET_TYPE'] as const;

export function ProfileForm({ offerId, initial, taxonomies, showMoney, canSeeSecret }: ProfileFormProps) {
  const [form, setForm] = useState<FormState>({ ...initial, regPassword: '' });
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [revealPending, setRevealPending] = useState(false);

  // NICHE_MINOR / CRITERIA lọc theo nhánh nicheMajor. Query đã trả về tất cả dòng
  // của kind kèm parentValue — client lọc chỉ hiển thị đúng nhánh.
  const nicheOptions = (taxonomies.NICHE_MINOR ?? []).filter((t) => t.parentValue === form.nicheMajor);
  const criteriaOptions = (taxonomies.CRITERIA ?? []).filter((t) => t.parentValue === form.nicheMajor);
  // Đổi nhánh mà niche cũ không còn hợp lệ ⇒ tự trống ô (giữ nhất quán bậc cha–con).
  const nicheStillValid = form.niche == null || nicheOptions.some((o) => o.value === form.niche);

  function setField<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function pickTier(field: 'minPay' | 'trafficMonthly', tierValue: string) {
    // MIN_PAY_TIER: '$25' → 25 · '$1000' → 1000 · 'Other' → không điền gì (D108b)
    // TRAFFIC_TIER: '10K-50K' → 10000 · '1M-5M' → 1000000 · '10M+' → 10000000 (lấy chặn dưới)
    if (tierValue === 'Other') return;
    if (field === 'minPay') {
      const num = parseFloat(tierValue.replace(/[^\d.]/g, ''));
      if (Number.isFinite(num)) setField('minPay', String(num));
      return;
    }
    // TRAFFIC_TIER
    const parseUnit = (s: string): number => {
      const m = s.match(/^([\d.]+)([KM])?/);
      if (!m) return 0;
      const num = parseFloat(m[1]);
      const suffix = m[2];
      if (suffix === 'K') return num * 1_000;
      if (suffix === 'M') return num * 1_000_000;
      return num;
    };
    // '<10K' → parseUnit('10K') = 10_000, giữ đúng ngữ cảnh bậc chặn dưới không đổi vì '<10K'
    // đại diện traffic <10K ⇒ điền 10_000 - 1 hơi vẽ vời; đơn giản: điền chặn dưới của range.
    const rangeMatch = tierValue.match(/^([\d.]+[KM]?)/);
    if (rangeMatch) {
      const num = parseUnit(rangeMatch[1]);
      setField('trafficMonthly', Math.round(num));
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      // Body PATCH chỉ chứa field có thay đổi so với initial (KHÔNG gửi field không đổi).
      const body: Record<string, unknown> = {};
      const CMP: Array<keyof OfferProfileInitial> = [
        'offerName', 'stage', 'regStatus', 'nicheMajor', 'niche', 'affiliateNetwork', 'commissionPct',
        'payoutModel', 'minPay', 'payoutTerms', 'ppcStatus', 'trafficMonthly',
        'startedAt', 'stoppedAt', 'supportEmail', 'rating',
        'regEmail', 'kycName', 'walletType', 'walletAddress', 'registeredAt',
      ];
      for (const k of CMP) {
        const curr = form[k];
        const prev = initial[k];
        // Chuẩn hoá null: '' → null
        const currNorm = curr === '' ? null : curr;
        if (currNorm !== prev) body[k] = currNorm;
      }
      // Password chỉ gửi khi user gõ mới (empty = không đổi)
      if (form.regPassword.length > 0) body.regPassword = form.regPassword;

      if (Object.keys(body).length === 0) {
        setMsg({ tone: 'good', text: 'Không có thay đổi để lưu.' });
        return;
      }

      try {
        const res = await fetch(`/api/offers/${offerId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setMsg({ tone: 'bad', text: data.message || data.error || 'Lưu thất bại' });
          return;
        }
        setMsg({ tone: 'good', text: `Đã lưu ${Object.keys(body).length} thay đổi.` });
        // Reset password field sau khi save thành công (nếu có gửi)
        if (body.regPassword != null) setField('regPassword', '');
      } catch (err) {
        setMsg({ tone: 'bad', text: String((err as Error).message) });
      }
    });
  }

  async function revealPassword() {
    if (!canSeeSecret) return;
    setRevealPending(true);
    try {
      const res = await fetch(`/api/offers/${offerId}/reveal-password`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.ok) setRevealed(data.plain ?? '');
      else setMsg({ tone: 'bad', text: data.message || data.error || 'Không đọc được' });
    } catch (err) {
      setMsg({ tone: 'bad', text: String((err as Error).message) });
    } finally {
      setRevealPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {/* HỒ SƠ DỰ ÁN (V1 · V2) */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">Hồ sơ dự án</h2>
          <div className="text-xs text-secondary mt-0.5">
            Dropdown đọc từ Danh mục (Taxonomy) · thêm/sửa lựa chọn tại <a href="/settings/catalog" className="text-link hover:underline">/settings/catalog</a>
          </div>
        </header>
        <div className="p-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Landing domain *" hint="cố định lúc tạo">
            <input className="lp-input w-full" value={form.landingDomain} readOnly />
          </Field>
          <Field label="Offer name *">
            <input className="lp-input w-full" value={form.offerName} onChange={(e) => setField('offerName', e.target.value)} />
          </Field>
          <Field label="Project code" hint="set-once — cố định sau tạo">
            <input className="lp-input w-full font-mono" value={form.projectCode ?? ''} readOnly placeholder="—" />
          </Field>

          <SelectField label="Stage" value={form.stage ?? ''} options={taxonomies.STAGE ?? []} onChange={(v) => setField('stage', v || null)} />
          <SelectField label="Reg status" value={form.regStatus ?? ''} options={[{ value: 'Approved', parentValue: null }, { value: 'Pending', parentValue: null }, { value: 'Rejected', parentValue: null }]} onChange={(v) => setField('regStatus', v || null)} />
          <SelectField label="Ngách lớn" value={form.nicheMajor ?? ''} options={taxonomies.NICHE_MAJOR ?? []} onChange={(v) => {
            setField('nicheMajor', v || null);
            // Đổi nhánh ⇒ trống niche nếu không còn hợp lệ (giữ nhất quán 2 bậc)
            if (form.niche != null && !(taxonomies.NICHE_MINOR ?? []).some((o) => o.parentValue === v && o.value === form.niche)) {
              setField('niche', null);
            }
          }} />
          <SelectField label="Ngách nhỏ" value={form.niche ?? ''} options={nicheOptions} onChange={(v) => setField('niche', v || null)} disabled={!form.nicheMajor} hint={form.nicheMajor ? undefined : 'Chọn Ngách lớn trước'} />
          <SelectField label="Affiliate network" value={form.affiliateNetwork ?? ''} options={taxonomies.NETWORK ?? []} onChange={(v) => setField('affiliateNetwork', v || null)} />
          <SelectField label="Payout model" value={form.payoutModel ?? ''} options={taxonomies.COMMISSION_TYPE ?? []} onChange={(v) => setField('payoutModel', v || null)} />
          <SelectField label="Payout terms" value={form.payoutTerms ?? ''} options={taxonomies.PAY_TERM ?? []} onChange={(v) => setField('payoutTerms', v || null)} />
          <SelectField label="PPC status" value={form.ppcStatus ?? ''} options={taxonomies.PPC_STATUS ?? []} onChange={(v) => setField('ppcStatus', v || null)} />

          <Field label="Commission %" masked={!showMoney}>
            {showMoney ? (
              <input className="lp-input w-full" value={form.commissionPct ?? ''} onChange={(e) => setField('commissionPct', e.target.value || null)} placeholder="0.05 = 5%" />
            ) : (
              <input className="lp-input w-full" readOnly placeholder="ẩn với STAFF" />
            )}
          </Field>
          <Field label="Min pay" masked={!showMoney} hint="Số thật · thang MIN_PAY_TIER để bấm nhanh">
            {showMoney ? (
              <div className="flex gap-1">
                <input className="lp-input flex-1" type="number" step="0.01" value={form.minPay ?? ''} onChange={(e) => setField('minPay', e.target.value || null)} />
                <TierPicker options={taxonomies.MIN_PAY_TIER ?? []} onPick={(t) => pickTier('minPay', t)} />
              </div>
            ) : (
              <input className="lp-input w-full" readOnly placeholder="ẩn với STAFF" />
            )}
          </Field>
          <Field label="Traffic/mo" hint="Số thật · thang TRAFFIC_TIER để bấm nhanh · Enrich từ TrafficSnapshot">
            <div className="flex gap-1">
              <input className="lp-input flex-1" type="number" value={form.trafficMonthly ?? ''} onChange={(e) => setField('trafficMonthly', e.target.value ? Number(e.target.value) : null)} />
              <TierPicker options={taxonomies.TRAFFIC_TIER ?? []} onPick={(t) => pickTier('trafficMonthly', t)} />
            </div>
          </Field>

          <Field label="Ngày chạy">
            <input className="lp-input w-full" type="date" value={form.startedAt ?? ''} onChange={(e) => setField('startedAt', e.target.value || null)} />
          </Field>
          <Field label="Ngày dừng">
            <input className="lp-input w-full" type="date" value={form.stoppedAt ?? ''} onChange={(e) => setField('stoppedAt', e.target.value || null)} />
          </Field>
          <Field label="Support email">
            <input className="lp-input w-full" type="email" value={form.supportEmail ?? ''} onChange={(e) => setField('supportEmail', e.target.value || null)} />
          </Field>
          <Field label="Đánh giá" hint="Số nguyên (1-5 hoặc 1-100)">
            <input className="lp-input w-full" type="number" value={form.rating ?? ''} onChange={(e) => setField('rating', e.target.value ? Number(e.target.value) : null)} />
          </Field>
        </div>
      </section>

      {/* TÀI KHOẢN AFFILIATE (V4 · D51·D104) */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">Tài khoản affiliate</h2>
          <div className="text-xs text-secondary mt-0.5">
            Mật khẩu mã hoá AES-256-GCM · xem bản rõ: <b>FOUNDER trở lên</b> (gác ở máy chủ · D51)
          </div>
        </header>
        <div className="p-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Email đăng ký">
            <input className="lp-input w-full" type="email" value={form.regEmail ?? ''} onChange={(e) => setField('regEmail', e.target.value || null)} />
          </Field>
          <Field label="Mật khẩu">
            <div className="space-y-1">
              <input
                className="lp-input w-full font-mono"
                type="password"
                autoComplete="new-password"
                value={form.regPassword}
                onChange={(e) => setField('regPassword', e.target.value)}
                placeholder={form.hasRegPassword ? '••••••••  (gõ để đổi)' : 'Chưa có — gõ để lưu'}
              />
              {canSeeSecret && form.hasRegPassword && (
                <button
                  type="button"
                  onClick={revealPassword}
                  disabled={revealPending}
                  className="text-xs text-link hover:underline disabled:opacity-50"
                >
                  {revealed != null ? `Bản rõ: ${revealed}` : (revealPending ? 'Đang đọc…' : 'Xem bản rõ')}
                </button>
              )}
              {!canSeeSecret && form.hasRegPassword && (
                <div className="text-xs text-secondary italic">Cần vai FOUNDER trở lên để xem bản rõ</div>
              )}
            </div>
          </Field>
          <Field label="Người KYC">
            <input className="lp-input w-full" value={form.kycName ?? ''} onChange={(e) => setField('kycName', e.target.value || null)} />
          </Field>
          <SelectField label="Loại ví" value={form.walletType ?? ''} options={taxonomies.WALLET_TYPE ?? []} onChange={(v) => setField('walletType', v || null)} hint="Nhãn trên hồ sơ offer (khác nơi giữ tiền)" />
          <Field label="Địa chỉ ví">
            <input className="lp-input w-full font-mono" value={form.walletAddress ?? ''} onChange={(e) => setField('walletAddress', e.target.value || null)} />
          </Field>
          <Field label="Ngày đăng ký">
            <input className="lp-input w-full" type="date" value={form.registeredAt ?? ''} onChange={(e) => setField('registeredAt', e.target.value || null)} />
          </Field>
        </div>
      </section>

      {/* TIÊU CHÍ ĐÃ TICK (V3) — chỉ hiển thị link mở, phần tick full ở khối V3 sau */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">Tiêu chí đánh giá</h2>
          <div className="text-xs text-secondary mt-0.5">
            {form.nicheMajor
              ? `Nhánh: ${form.nicheMajor} · ${criteriaOptions.length} tiêu chí khả dụng`
              : 'Chọn Ngách lớn để mở danh sách tiêu chí'}
          </div>
        </header>
        <div className="p-4">
          {form.nicheMajor && criteriaOptions.length > 0 ? (
            <CriteriaSection offerId={offerId} nicheMajor={form.nicheMajor} options={criteriaOptions} />
          ) : (
            <div className="text-xs text-secondary italic">Chưa có tiêu chí nào để tick.</div>
          )}
        </div>
      </section>

      {/* Save bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" className="lp-btn lp-btn-primary" disabled={pending} style={{ padding: 'var(--sp-3) var(--sp-5)', fontSize: 13 }}>
          {pending ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
        {msg && (
          <span className={msg.tone === 'good' ? 'text-status-good-fg text-sm' : 'text-status-bad-fg text-sm'}>
            {msg.text}
          </span>
        )}
        {!nicheStillValid && (
          <span className="text-status-warn-fg text-xs italic">
            Ngách nhỏ hiện tại không thuộc nhánh mới — đã tự trống, chọn lại.
          </span>
        )}
      </div>
    </form>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────

function Field({ label, hint, masked, children }: { label: string; hint?: string; masked?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs text-secondary mb-1">
        {label}
        {hint && <span className="ml-1 italic">· {hint}</span>}
        {masked && <span className="ml-1 italic text-status-warn-fg">· ẩn với STAFF</span>}
      </div>
      {children}
    </label>
  );
}

function SelectField({
  label, value, options, onChange, disabled, hint,
}: {
  label: string; value: string; options: TaxonomyValue[]; onChange: (v: string) => void; disabled?: boolean; hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <select className="lp-input w-full" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">— chưa chọn —</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.value}</option>
        ))}
      </select>
    </Field>
  );
}

function TierPicker({ options, onPick }: { options: TaxonomyValue[]; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (options.length === 0) return null;
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="lp-btn inline-flex items-center gap-1" style={{ height: 32, padding: 'var(--sp-0) var(--sp-3)', fontSize: 11 }} title="Bấm bậc để điền nhanh">
        <Icon name="expand_more" size={12} /> Bậc
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-dropdown rounded-md border border-decorative bg-surface-raised py-1 min-w-[120px]" style={{ boxShadow: 'var(--shadow-panel)' }}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onPick(o.value); setOpen(false); }}
              className="block w-full text-left px-3 py-1 text-xs hover:bg-surface-panel"
            >
              {o.value}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// V3 · TIÊU CHÍ ĐỘNG — tick nhiều tiêu chí, ghi bảng nối AffiliateOfferCriterion.
// Component đơn giản: fetch danh sách đã tick + POST toggle. Không cần local persist.
function CriteriaSection({ offerId, nicheMajor, options }: { offerId: number; nicheMajor: string; options: TaxonomyValue[] }) {
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  // Load initial ticked set
  if (!loaded) {
    fetch(`/api/offers/${offerId}/criteria`)
      .then((r) => r.json())
      .then((d) => { if (d.ok) setTicked(new Set(d.values as string[])); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }

  async function toggle(value: string) {
    if (pending) return;
    setPending(value);
    const willAdd = !ticked.has(value);
    try {
      const res = await fetch(`/api/offers/${offerId}/criteria`, {
        method: willAdd ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTicked((s) => {
          const next = new Set(s);
          if (willAdd) next.add(value); else next.delete(value);
          return next;
        });
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const isTicked = ticked.has(o.value);
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => toggle(o.value)}
            disabled={pending === o.value}
            className={
              (isTicked
                ? 'px-3 py-1 rounded-full border border-status-good-line bg-status-good-bg text-status-good-fg text-xs font-medium disabled:opacity-50'
                : 'px-3 py-1 rounded-full border border-decorative bg-surface-raised text-secondary text-xs hover:bg-surface-panel disabled:opacity-50')
              + ' inline-flex items-center gap-1'
            }
          >
            {isTicked && <Icon name="check" size={12} />}
            {o.value}
          </button>
        );
      })}
      {!loaded && <span className="text-xs text-secondary italic">Đang tải…</span>}
    </div>
  );
}
