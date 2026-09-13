'use client';

// Timeframe v2 · Phase B · TimeframeControl (thay TimeframePillW1).
// PLAN §5.5 · plans/20260807-timeframe-v2/PLAN.md
//   Hàng nhanh 7 nút (D1) · nút "Tuỳ chọn ..." mở panel (D2)
//   Panel: cột preset dọc · dual-month calendar · 2 ô from/to · Quý+năm (D3)
//          · [checkbox] So với kỳ trước (D4) · Đóng / Áp dụng
// a11y: hàng nhanh role="tablist"; panel role="dialog" aria-modal + focus
//       trap + Escape + return focus (bê pattern từ components/ExplainButton).
// Mobile <768px: hàng nhanh scroll ngang; panel fixed inset-0.
// Không thêm thư viện · calendar Intl + grid thuần.
//
// URL contract:
//   preset click → ?tf=<preset>            (xoá from/to/tfy)
//   custom apply → ?from=YYYY-MM-DD&to=... (xoá tf/tfy)
//   Q select     → ?tf=Q1..Q4 & ?tfy=YYYY (xoá from/to)
//   compare      → ?cmp=1                  (D4 · Phase D · so-với-kỳ-trước)
//
// D4 "So với kỳ trước" (?cmp=1) · Phase D (2026-08-07) — ĐÃ NỐI ĐỦ 4 MẮT:
//   • deep-link-schema.ts:coerceCompare + ParsedTimeframe.compare
//   • api/dashboard/v1/route.ts đọc ?cmp truyền vào fetchDashboardData
//   • fetch-data.ts Ctx.compare + buildCacheKey cmp<0/1> + bump c5→c6
//   • types.ts DashboardV1Payload.compare?: { range, money }
//   • dashboard/DashboardV1Client hiện delta trong hero khi payload.compare có.

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { resolveTimeframe, type TimeframeInput, type TimeframePreset } from '@/lib/dashboard/timeframe';
import { Icon } from '@/components/shell/icons';

const QUICK: { key: TimeframePreset; label: string }[] = [
  { key: 'Today',     label: 'Hôm nay' },
  { key: 'Y',         label: 'Hôm qua' },
  { key: '7D',        label: '7N' },
  { key: '30D',       label: '30N' },
  { key: 'MTD',       label: 'Tháng này' },
  { key: 'PrevMonth', label: 'Tháng trước' },
  { key: 'YTD',       label: 'YTD' },
];

const PANEL_PRESETS: { key: TimeframePreset; label: string }[] = [
  ...QUICK,
];

const QUARTERS: TimeframePreset[] = ['Q1', 'Q2', 'Q3', 'Q4'];

function todayVN(): { y: number; m: number; day: number } {
  const t = Date.now() + 7 * 3600 * 1000;
  const u = new Date(t);
  return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() };
}

function ymd(y: number, m: number, day: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// §DATEPICKER-SEED · quy đổi instant UTC → chuỗi YYYY-MM-DD theo VN wall-clock.
// resolveTimeframe trả Date mang instant UTC; toISOString().slice(0,10) SAI vì
// đầu tháng VN nằm ở 17:00 UTC ngày trước ⇒ lệch một ngày. Cùng phép cộng offset
// mà todayVN() dùng, giữ MỘT quy ước giờ cho cả khối.
function ymdOfVN(d: Date): string {
  const t = d.getTime() + 7 * 3600 * 1000;
  const u = new Date(t);
  return ymd(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
}

// Preset đang active suy từ URL params.
function detectActive(sp: URLSearchParams): {
  kind: 'preset' | 'custom' | 'none';
  preset?: TimeframePreset;
  from?: string;
  to?: string;
} {
  const tf = sp.get('tf');
  const from = sp.get('from');
  const to = sp.get('to');
  if (tf && (QUICK.some((q) => q.key === tf) || QUARTERS.includes(tf as TimeframePreset))) {
    return { kind: 'preset', preset: tf as TimeframePreset };
  }
  if (from && to) return { kind: 'custom', from, to };
  return { kind: 'none' };
}

export default function TimeframeControl(
  // `active` prop giữ để tương thích chữ ký cũ (TimeframePillW1). Nội bộ đọc
  // từ URL params — active prop chỉ là gợi ý khi URL chưa gắn ?tf/?from/?to.
  //
  // FIX-D (2026-08-07) · `showCompare`: mặc định true (dashboard v1 tiêu thụ ?cmp
  // qua fetchDashboardData(..., compare)). Analytics-hub tabs chưa nối call site,
  // tick sẽ đổi URL nhưng không đổi số → truyền `showCompare={false}` để KHÔNG
  // render khối checkbox tránh hứa hẹn dối. Phase E gỡ `showCompare={false}` ở
  // TimeframePillShared sau khi wire call site + render delta ở hero của tab.
  //
  // K-AOD-α (2026-09-13 · D398 spec:53-62) · `variant`: opt-in skin. Default
  // 'legacy' preserves the current Tailwind semantic-token classes (bg-nav-active
  // pill track etc.) — every existing call site (/dashboard, analytics-hub, …)
  // sees zero change. 'pill' switches QuickRow + Tuỳ chọn button to the .aod-tf-*
  // classes defined in affiliate-offer-detail-v2.css so /affiliate-offers/[id]
  // renders the header timeframe pill row per spec parity. All URL/panel/
  // calendar/compare behavior is identical across variants (single source of
  // truth · selectPreset/applyCustom/etc. unchanged).
  props: { active?: TimeframeInput; showCompare?: boolean; variant?: 'legacy' | 'pill' } = {},
) {
  const showCompare = props.showCompare !== false;
  const variant = props.variant ?? 'legacy';
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const active = useMemo(
    () => detectActive(new URLSearchParams(search.toString())),
    [search],
  );
  const cmpOn = search.get('cmp') === '1';

  function pushParams(mutate: (p: URLSearchParams) => void) {
    const p = new URLSearchParams(search.toString());
    mutate(p);
    startTransition(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  }

  function selectPreset(preset: TimeframePreset) {
    if (active.kind === 'preset' && active.preset === preset && !search.get('tfy')) {
      setOpen(false);
      return;
    }
    pushParams((p) => {
      p.set('tf', preset);
      p.delete('from');
      p.delete('to');
      p.delete('tfy');
    });
    setOpen(false);
  }

  function selectQuarter(q: TimeframePreset, year: number) {
    pushParams((p) => {
      p.set('tf', q);
      p.set('tfy', String(year));
      p.delete('from');
      p.delete('to');
    });
    setOpen(false);
  }

  function applyCustom(from: string, to: string) {
    pushParams((p) => {
      p.delete('tf');
      p.delete('tfy');
      p.set('from', from);
      p.set('to', to);
    });
    setOpen(false);
  }

  function toggleCompare(next: boolean) {
    // Phase D (2026-08-07) — khôi phục ghi URL sau khi 4 mắt hạ nguồn đã nối.
    pushParams((p) => {
      if (next) p.set('cmp', '1');
      else p.delete('cmp');
    });
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <QuickRow
        active={active}
        pending={pending}
        onPick={selectPreset}
        variant={variant}
      />
      <PanelButton
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        active={active}
        cmpOn={cmpOn}
        pending={pending}
        showCompare={showCompare}
        onPickPreset={selectPreset}
        onPickQuarter={selectQuarter}
        onApplyCustom={applyCustom}
        onToggleCompare={toggleCompare}
        variant={variant}
      />
    </div>
  );
}

// ─── Hàng nhanh 7 nút · role="tablist" ─────────────────────────────────

function QuickRow({
  active,
  pending,
  onPick,
  variant,
}: {
  active: ReturnType<typeof detectActive>;
  pending: boolean;
  onPick: (p: TimeframePreset) => void;
  variant: 'legacy' | 'pill';
}) {
  // K-AOD-α (2026-09-13 · D398 spec:53-61): pill variant renders 7 preset
  // buttons inside the .aod-tf pill track. Active button paints via aria-selected
  // (CSS attribute selector on .aod-tf__btn already covers it). Legacy variant
  // keeps the existing Tailwind semantic classes — /dashboard + analytics-hub
  // consumers see zero visual change.
  const containerClass =
    variant === 'pill'
      ? 'aod-tf'
      : 'flex gap-0.5 bg-nav-active p-0.5 rounded-lg overflow-x-auto max-w-full md:max-w-none';
  return (
    <div role="tablist" aria-label="Timeframe nhanh" className={containerClass}>
      {QUICK.map((q) => {
        const on = active.kind === 'preset' && active.preset === q.key;
        const btnClass =
          variant === 'pill'
            ? 'aod-tf__btn tf-focus'
            : ((on
                ? 'min-h-[32px] px-3 text-xs rounded-md bg-white text-link font-semibold whitespace-nowrap'
                : 'min-h-[32px] px-3 text-xs rounded-md text-secondary hover:bg-white/40 whitespace-nowrap')
              + ' tf-focus');
        return (
          <button
            key={q.key}
            type="button"
            role="tab"
            aria-selected={on}
            data-selected={on ? '' : undefined}
            disabled={pending}
            onClick={() => onPick(q.key)}
            className={btnClass}
          >
            {q.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Nút Tuỳ chọn v + Panel ───────────────────────────────────────────

function PanelButton({
  open,
  onOpen,
  onClose,
  active,
  cmpOn,
  pending,
  showCompare,
  onPickPreset,
  onPickQuarter,
  onApplyCustom,
  onToggleCompare,
  variant,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  active: ReturnType<typeof detectActive>;
  cmpOn: boolean;
  pending: boolean;
  showCompare: boolean;
  onPickPreset: (p: TimeframePreset) => void;
  onPickQuarter: (q: TimeframePreset, year: number) => void;
  onApplyCustom: (from: string, to: string) => void;
  onToggleCompare: (next: boolean) => void;
  variant: 'legacy' | 'pill';
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // Focus trap + Escape + return focus — bê từ components/ExplainButton.
  useEffect(() => {
    if (!open) return;
    const dlg = dialogRef.current;
    if (!dlg) return;
    const focusables = dlg.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    );
    const first = focusables[0] ?? dlg;
    first.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      else if (e.key === 'Tab' && focusables.length > 0) {
        const activeEl = document.activeElement as HTMLElement | null;
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && activeEl === focusables[0]) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && activeEl === last) { e.preventDefault(); focusables[0].focus(); }
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) triggerRef.current?.focus();
  }, [open]);

  const isCustomActive = active.kind === 'custom';
  const btnLabel = isCustomActive
    ? `${active.from} → ${active.to}`
    : 'Tuỳ chọn';

  // K-AOD-α (2026-09-13 · D398 spec:62): pill variant Tuỳ chọn button uses
  // .aod-tfpanel-btn class + Material Symbols `unfold_more` glyph (spec:62
  // has an unfold_more icon in the trigger, not expand_more). Custom-active
  // state (from → to shown as label) still ports over — the button turns
  // solid violet primary via .aod-tfpanel-btn--custom to signal "custom kỳ
  // active" while keeping the pill anatomy.
  const legacyBtnClass =
    (isCustomActive
      ? 'min-h-[32px] px-3 text-xs rounded-md bg-action-primary text-white font-semibold whitespace-nowrap'
      : 'min-h-[32px] px-3 text-xs rounded-md border border-decorative bg-surface-panel text-primary hover:bg-surface-raised whitespace-nowrap')
    + ' tf-focus';
  const pillBtnClass =
    'aod-tfpanel-btn' + (isCustomActive ? ' aod-tfpanel-btn--custom' : '') + ' tf-focus';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={onOpen}
        disabled={pending}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-expanded={open ? '' : undefined}
        className={variant === 'pill' ? pillBtnClass : legacyBtnClass}
      >
        {variant === 'pill' ? (
          <span className="inline-flex items-center gap-1">
            {btnLabel}
            <span className="aod-tfpanel-btn__icon" aria-hidden="true">unfold_more</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">{btnLabel} <Icon name="expand_more" size={12} /></span>
        )}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tf-panel-title"
          className="fixed inset-0 z-modal flex items-center justify-center bg-black/50 p-0 md:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="tf-panel-open w-full h-full md:h-auto md:max-w-[720px] md:w-full md:max-h-[90vh] overflow-y-auto rounded-none md:rounded-box border border-decorative bg-surface-panel focus:outline-none"
            style={{ boxShadow: 'var(--shadow-panel)' }}
          >
            <PanelHeader onClose={onClose} />
            <PanelBody
              active={active}
              cmpOn={cmpOn}
              showCompare={showCompare}
              onPickPreset={onPickPreset}
              onPickQuarter={onPickQuarter}
              onApplyCustom={onApplyCustom}
              onToggleCompare={onToggleCompare}
              onClose={onClose}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function PanelHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-decorative bg-surface-panel px-5 py-3">
      <h2 id="tf-panel-title" className="text-base font-semibold text-primary">Chọn kỳ</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng"
        className="tf-focus min-w-[36px] min-h-[36px] rounded-md text-secondary hover:text-primary inline-flex items-center justify-center"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

function PanelBody({
  active,
  cmpOn,
  showCompare,
  onPickPreset,
  onPickQuarter,
  onApplyCustom,
  onToggleCompare,
  onClose,
}: {
  active: ReturnType<typeof detectActive>;
  cmpOn: boolean;
  showCompare: boolean;
  onPickPreset: (p: TimeframePreset) => void;
  onPickQuarter: (q: TimeframePreset, y: number) => void;
  onApplyCustom: (from: string, to: string) => void;
  onToggleCompare: (next: boolean) => void;
  onClose: () => void;
}) {
  const today = todayVN();
  // V3 · §UI-DATEPICKER · today string tiêm xuống DualMonthCalendar → MonthGrid.
  // Nguồn duy nhất là todayVN() ở đây; MonthGrid KHÔNG tự đọc đồng hồ ⇒ test
  // bơm today={'YYYY-MM-DD'} cố định để guard "hôm nay có viền" tất định.
  const todayStr = ymd(today.y, today.m, today.day);
  // §DATEPICKER-SEED · D241/D269/D259 · MỘT nguồn thời gian cho cả khối.
  // Dựng Date ổn định từ todayVN() rồi truyền tường minh vào resolveTimeframe —
  // V3 đã cố ý tiêm today để MonthGrid không đọc đồng hồ; nếu ở đây lại gọi
  // resolveTimeframe với `now` mặc định thì V3 vỡ (test bơm today cố định nhưng
  // preset lại lệch theo đồng hồ thật). Noon UTC = 19:00 VN cùng ngày ⇒ vnFields
  // trả về đúng today.{y,m,day}, không lệch mép ngày.
  const nowDate = new Date(Date.UTC(today.y, today.m, today.day, 12, 0));
  let initFrom: string;
  let initTo: string;
  if (active.kind === 'custom') {
    initFrom = active.from!;
    initTo = active.to!;
  } else if (active.kind === 'preset') {
    // Preset → khoảng thật của kỳ đang chọn (Tháng trước · Quý · YTD · 7N · Hôm qua …).
    // detectActive trả về preset khi kind==='preset' ⇒ `!` an toàn (§HF-2 V5 fallback
    // đã lo custom hỏng bên trong resolveTimeframe).
    const r = resolveTimeframe(active.preset!, nowDate);
    initFrom = ymdOfVN(r.fromDate);
    initTo = ymdOfVN(r.toDate);
  } else {
    // 'none' — mặc định D241: mùng 1 tháng này → hôm nay. D203: fix vế preset
    // KHÔNG được phá vế mặc định — hai vế bất biến hiển thị theo kỳ, mỗi vế
    // giữ mệnh đề riêng.
    initFrom = ymd(today.y, today.m, 1);
    initTo = ymd(today.y, today.m, today.day);
  }
  const [fromInput, setFromInput] = useState(initFrom);
  const [toInput, setToInput] = useState(initTo);
  // Neo hai khung: khung PHẢI = tháng của `to` · khung TRÁI (anchor) = tháng
  // liền trước. Kỳ dài hơn hai tháng (YTD · Quý) không hiện hết được — neo vào
  // đầu `to` vì đó là mép sống, chỗ người dùng sẽ chỉnh. Tháng 1 wrap sang Dec
  // năm trước — cả năm phải lùi (chỗ cũ giữ year cố định là bug lộ ra sau).
  const anchorInit = (() => {
    const parts = initTo.split('-');
    const toY = Number(parts[0]);
    const toM = Number(parts[1]) - 1;
    return toM === 0 ? { y: toY - 1, m: 11 } : { y: toY, m: toM - 1 };
  })();
  const [calAnchor, setCalAnchor] = useState<{ y: number; m: number }>(anchorInit);
  const [year, setYear] = useState(today.y);

  function handleDayClick(y: number, m: number, day: number) {
    const clicked = ymd(y, m, day);
    // First click sets from and clears to (for second click). Two-click range.
    if (!fromInput || fromInput > toInput) {
      setFromInput(clicked);
      setToInput(clicked);
    } else if (clicked < fromInput) {
      setFromInput(clicked);
    } else {
      setToInput(clicked);
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 p-5">
      {/* Cột preset trái (5 preset không trong hàng nhanh + tự-do) */}
      <PresetColumn active={active} onPick={onPickPreset} />

      <div className="flex flex-col gap-4 min-w-0">
        {/* Dual-month calendar */}
        <DualMonthCalendar
          anchor={calAnchor}
          setAnchor={setCalAnchor}
          from={fromInput}
          to={toInput}
          today={todayStr}
          onDayClick={handleDayClick}
        />

        {/* Ô from/to */}
        <FromToInputs
          from={fromInput}
          to={toInput}
          setFrom={setFromInput}
          setTo={setToInput}
        />

        {/* Chọn quý + năm */}
        <QuarterPicker
          year={year}
          setYear={setYear}
          onPick={(q) => { onPickQuarter(q, year); onClose(); }}
          activeQuarter={active.kind === 'preset' && QUARTERS.includes(active.preset!) ? active.preset : undefined}
        />

        {/* Compare toggle — Phase D (2026-08-07) · đã nối 4 mắt hạ nguồn cho
             /dashboard + /api/dashboard/v1. FIX-D (2026-08-07): CHỈ hiển thị ở
             nơi tiêu thụ ?cmp (showCompare=true). Analytics-hub truyền
             showCompare={false} qua TimeframePillShared → khối này không render,
             không chừa chỗ trống. Phase E gỡ khi call site nối xong. */}
        {showCompare ? (
          <label className="flex items-center gap-2 text-sm text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={cmpOn}
              onChange={(e) => onToggleCompare(e.target.checked)}
              className="lp-checkbox w-4 h-4 accent-action-primary"
            />
            <span>So với kỳ trước (cùng độ dài, kết thúc trước kỳ hiện tại)</span>
          </label>
        ) : null}

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-decorative">
          <button
            type="button"
            onClick={onClose}
            className="tf-focus min-h-[36px] px-4 text-sm rounded-md border border-decorative bg-surface-panel text-primary hover:bg-surface-raised motion-safe:transition-transform motion-safe:hover:-translate-y-0.5"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => onApplyCustom(fromInput, toInput)}
            className="tf-focus min-h-[36px] px-4 text-sm rounded-md bg-action-primary text-white font-semibold hover:bg-action-primary-hover motion-safe:transition-transform motion-safe:hover:-translate-y-0.5"
          >
            Áp dụng
          </button>
        </div>
      </div>
    </div>
  );
}

// V4 (2026-08-25 · §UI-DATEPICKER) — PresetColumn theo APG radiogroup pattern:
//   role="radiogroup" + role="radio" + aria-checked TRÊN MỌI mục (không omit
//   ⇒ mục không chọn = "false", không phải undefined; radio thiếu aria-checked
//   là radio không hợp lệ với screen reader).
//   Roving tabindex: 1 tab stop cho toàn nhóm (mặc định = preset đang chọn,
//   else mục đầu).
//   Bàn phím MANUAL SELECTION (biến thể APG cho ca "chọn = tác động nặng"):
//     ArrowDown/Right, ArrowUp/Left, Home, End đổi FOCUS, KHÔNG tự chọn.
//     Enter/Space mới gọi onPick — chọn preset đổi URL + đóng panel; nếu để
//     "focus follows selection" thì user không duyệt được danh sách bằng bàn phím.
//   Đồng bộ với QuickRow: cả hai vùng đọc chung `active` (nguồn duy nhất URL),
//   nên bấm ở bất kỳ vùng nào cũng đổi cờ ở vùng kia. Không có state riêng.
function PresetColumn({
  active,
  onPick,
}: {
  active: ReturnType<typeof detectActive>;
  onPick: (p: TimeframePreset) => void;
}) {
  const initIdx = (() => {
    if (active.kind === 'preset') {
      const idx = PANEL_PRESETS.findIndex((p) => p.key === active.preset);
      if (idx >= 0) return idx;
    }
    return 0;
  })();
  const [focusedIdx, setFocusedIdx] = useState<number>(initIdx);
  const wantFocusRef = useRef(false);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => {
    if (wantFocusRef.current) {
      buttonRefs.current[focusedIdx]?.focus();
      wantFocusRef.current = false;
    }
  });

  function move(nextIdx: number) {
    const clamped = Math.max(0, Math.min(PANEL_PRESETS.length - 1, nextIdx));
    wantFocusRef.current = true;
    setFocusedIdx(clamped);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number) {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        e.preventDefault(); move(idx + 1); break;
      case 'ArrowUp':
      case 'ArrowLeft':
        e.preventDefault(); move(idx - 1); break;
      case 'Home':
        e.preventDefault(); move(0); break;
      case 'End':
        e.preventDefault(); move(PANEL_PRESETS.length - 1); break;
      case 'Enter':
      case ' ':
        e.preventDefault(); onPick(PANEL_PRESETS[idx].key); break;
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label="Preset kỳ"
      className="flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-visible border-b md:border-b-0 md:border-r border-decorative pb-2 md:pb-0 md:pr-3"
    >
      {PANEL_PRESETS.map((p, idx) => {
        const on = active.kind === 'preset' && active.preset === p.key;
        const isFocused = idx === focusedIdx;
        return (
          <button
            key={p.key}
            ref={(el) => { buttonRefs.current[idx] = el; }}
            type="button"
            role="radio"
            aria-checked={on}
            data-checked={on ? '' : undefined}
            tabIndex={isFocused ? 0 : -1}
            onClick={() => onPick(p.key)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            className={
              (on
                ? 'text-left px-3 py-1.5 text-sm rounded-md bg-action-quiet-bg text-link font-semibold whitespace-nowrap'
                : 'text-left px-3 py-1.5 text-sm rounded-md text-primary hover:bg-surface-raised whitespace-nowrap')
              + ' tf-focus'
            }
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Dual-month calendar (Intl + grid thuần) ──────────────────────────

function DualMonthCalendar({
  anchor,
  setAnchor,
  from,
  to,
  today,
  onDayClick,
}: {
  anchor: { y: number; m: number };
  setAnchor: (a: { y: number; m: number }) => void;
  from: string;
  to: string;
  today: string;
  onDayClick: (y: number, m: number, day: number) => void;
}) {
  function shift(delta: number) {
    const t = new Date(Date.UTC(anchor.y, anchor.m + delta, 1));
    setAnchor({ y: t.getUTCFullYear(), m: t.getUTCMonth() });
  }
  const secondM = anchor.m + 1;
  const secondY = anchor.y + (secondM > 11 ? 1 : 0);
  const secondMonth = secondM > 11 ? 0 : secondM;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => shift(-1)}
          aria-label="Tháng trước"
          className="tf-focus min-w-[28px] min-h-[28px] rounded-md border border-decorative bg-surface-panel hover:bg-surface-raised motion-safe:transition-transform motion-safe:hover:scale-[1.08]"
        >
          ‹
        </button>
        <div className="flex-1 text-center text-secondary">
          {monthTitle(anchor.y, anchor.m)} · {monthTitle(secondY, secondMonth)}
        </div>
        <button
          type="button"
          onClick={() => shift(1)}
          aria-label="Tháng sau"
          className="tf-focus min-w-[28px] min-h-[28px] rounded-md border border-decorative bg-surface-panel hover:bg-surface-raised motion-safe:transition-transform motion-safe:hover:scale-[1.08]"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <MonthGrid y={anchor.y} m={anchor.m} from={from} to={to} today={today} onDayClick={onDayClick} onShiftMonth={shift} />
        <MonthGrid y={secondY} m={secondMonth} from={from} to={to} today={today} onDayClick={onDayClick} onShiftMonth={shift} />
      </div>
    </div>
  );
}

function monthTitle(y: number, m: number): string {
  return new Intl.DateTimeFormat('vi-VN', { year: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, m, 1)));
}

// V2 (2026-08-25 · §UI-DATEPICKER) — MonthGrid theo APG grid pattern:
//   role="grid" · row · columnheader · gridcell(button role) · aria-selected
//   ô đệm: role="gridcell" aria-hidden — KHÔNG bấm được, KHÔNG focus được
//   roving tabindex: đúng MỘT ô có tabIndex=0 (mặc định = ngày `from` nếu
//   rơi vào tháng này, else ngày 1); các ô khác tabIndex=-1
//   bàn phím: ← → đổi ngày · ↑ ↓ đổi tuần · Home/End đầu/cuối tuần ·
//             PageUp/PageDown gọi onShiftMonth (dịch anchor DualMonthCalendar) ·
//             Enter/Space chọn (đi qua onDayClick)
//   KHÔNG focus() khi mount — chỉ focus khi bàn phím kích hoạt (wantFocusRef).
//   Panel mở vẫn để `first.focus()` (nút Đóng ở PanelHeader) nhận focus đầu.
function MonthGrid({
  y, m, from, to, today, onDayClick, onShiftMonth,
}: {
  y: number; m: number; from: string; to: string;
  // V3 · today là chuỗi YYYY-MM-DD tiêm từ trên xuống (PanelBody tính todayStr
  // từ todayVN()). MonthGrid tuyệt đối KHÔNG đọc đồng hồ ⇒ test bơm today cố
  // định để guard "hôm nay có ring" xanh mọi ngày trong năm.
  today: string;
  onDayClick: (y: number, m: number, day: number) => void;
  onShiftMonth?: (delta: number) => void;
}) {
  const first = new Date(Date.UTC(y, m, 1));
  const firstDow = (first.getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const initFocus = (() => {
    if (from) {
      const parts = from.split('-');
      const fy = Number(parts[0]);
      const fmo = Number(parts[1]) - 1;
      const fd = Number(parts[2]);
      if (fy === y && fmo === m && fd >= 1 && fd <= daysInMonth) return fd;
    }
    return 1;
  })();
  const [focusedDay, setFocusedDay] = useState<number>(initFocus);
  useEffect(() => {
    if (focusedDay > daysInMonth) setFocusedDay(daysInMonth);
  }, [y, m, daysInMonth, focusedDay]);
  const wantFocusRef = useRef(false);
  const buttonRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  useEffect(() => {
    if (wantFocusRef.current) {
      buttonRefs.current[focusedDay]?.focus();
      wantFocusRef.current = false;
    }
  });

  function move(next: number) {
    if (next < 1 || next > daysInMonth) return;
    wantFocusRef.current = true;
    setFocusedDay(next);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, day: number) {
    switch (e.key) {
      case 'ArrowLeft':  e.preventDefault(); move(day - 1); break;
      case 'ArrowRight': e.preventDefault(); move(day + 1); break;
      case 'ArrowUp':    e.preventDefault(); move(day - 7); break;
      case 'ArrowDown':  e.preventDefault(); move(day + 7); break;
      case 'Home': {
        e.preventDefault();
        const posInGrid = firstDow + day - 1;
        const weekStart = Math.floor(posInGrid / 7) * 7;
        const startDay = weekStart - firstDow + 1;
        move(Math.max(1, startDay));
        break;
      }
      case 'End': {
        e.preventDefault();
        const posInGrid = firstDow + day - 1;
        const weekStart = Math.floor(posInGrid / 7) * 7;
        const endDay = weekStart + 6 - firstDow + 1;
        move(Math.min(daysInMonth, endDay));
        break;
      }
      case 'PageUp':
        e.preventDefault();
        if (onShiftMonth) { wantFocusRef.current = true; onShiftMonth(-1); }
        break;
      case 'PageDown':
        e.preventDefault();
        if (onShiftMonth) { wantFocusRef.current = true; onShiftMonth(1); }
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        onDayClick(y, m, day);
        break;
    }
  }

  return (
    <div className="text-[11px]" role="grid" aria-label={monthTitle(y, m)}>
      <div role="row" className="grid grid-cols-7 gap-0.5 text-center text-secondary mb-1">
        {['T2','T3','T4','T5','T6','T7','CN'].map((d) => (
          <div key={d} role="columnheader" className="py-1">{d}</div>
        ))}
      </div>
      {weeks.map((week, wi) => (
        <div key={wi} role="row" className="grid grid-cols-7 gap-0.5">
          {week.map((d, ci) => {
            if (d === null) {
              return <div key={ci} role="gridcell" aria-hidden="true" className="min-h-[28px]" />;
            }
            const cellStr = ymd(y, m, d);
            const inRange = cellStr >= from && cellStr <= to;
            const isEdge = cellStr === from || cellStr === to;
            const isToday = cellStr === today;
            const isFocused = d === focusedDay;
            // V3: bốn trạng thái không chồng nghĩa:
            //   mép khoảng   → nền action-primary + chữ trắng
            //   trong khoảng → nền action-quiet-bg
            //   hôm nay      → THÊM ring-1 inset primary (dùng viền, KHÔNG dùng
            //                   nền — để chồng lên mép khoảng mà không nuốt dấu)
            //   thường       → hover bg-surface-raised
            const base = isEdge
              ? 'min-h-[28px] rounded-md bg-action-primary text-white font-semibold'
              : inRange
                ? 'min-h-[28px] rounded-md bg-action-quiet-bg text-primary'
                : 'min-h-[28px] rounded-md text-primary hover:bg-surface-raised';
            const todayRing = isToday ? ' ring-1 ring-inset ring-primary' : '';
            // V5: tf-cell = hover overlay (::after opacity 0→.08 · scale .4→1)
            //     tf-focus = outline 4px focus-ring (native, không tranh với
            //     ring-1 hôm nay vì ring dùng box-shadow inset).
            return (
              <button
                key={ci}
                ref={(el) => { buttonRefs.current[d] = el; }}
                type="button"
                role="gridcell"
                aria-selected={inRange}
                data-selected={inRange ? '' : undefined}
                aria-current={isToday ? 'date' : undefined}
                aria-label={cellStr}
                tabIndex={isFocused ? 0 : -1}
                onClick={() => onDayClick(y, m, d)}
                onKeyDown={(e) => onKeyDown(e, d)}
                className={base + todayRing + ' tf-cell tf-focus'}
              >
                {d}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function FromToInputs({
  from, to, setFrom, setTo,
}: {
  from: string; to: string;
  setFrom: (s: string) => void; setTo: (s: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <label className="flex items-center gap-1 text-xs text-secondary">
        Từ
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="tf-focus min-h-[32px] px-2 text-xs rounded-md border border-decorative bg-surface-panel text-primary"
        />
      </label>
      <label className="flex items-center gap-1 text-xs text-secondary">
        Đến
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="tf-focus min-h-[32px] px-2 text-xs rounded-md border border-decorative bg-surface-panel text-primary"
        />
      </label>
    </div>
  );
}

function QuarterPicker({
  year, setYear, onPick, activeQuarter,
}: {
  year: number; setYear: (y: number) => void;
  onPick: (q: TimeframePreset) => void;
  activeQuarter?: TimeframePreset;
}) {
  const now = todayVN();
  const years: number[] = [];
  for (let y = now.y - 2; y <= now.y + 1; y++) years.push(y);
  return (
    <div className="flex items-center gap-2 flex-wrap border-t border-decorative pt-3">
      <span className="text-xs text-secondary">Quý</span>
      {QUARTERS.map((q) => {
        const on = activeQuarter === q && year === now.y;
        return (
          <button
            key={q}
            type="button"
            onClick={() => onPick(q)}
            className={
              (on
                ? 'min-h-[32px] px-3 text-xs rounded-md bg-action-primary text-white font-semibold'
                : 'min-h-[32px] px-3 text-xs rounded-md border border-decorative bg-surface-panel text-primary hover:bg-surface-raised')
              + ' tf-focus'
            }
          >
            {q}
          </button>
        );
      })}
      <label className="flex items-center gap-1 text-xs text-secondary ml-2">
        Năm
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="tf-focus min-h-[32px] px-2 text-xs rounded-md border border-decorative bg-surface-panel text-primary"
        >
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>
    </div>
  );
}
