'use client';

// Timeframe v2 · Phase B · TimeframeControl (thay TimeframePillW1).
// PLAN §5.5 · plans/20260807-timeframe-v2/PLAN.md
//   Hàng nhanh 7 nút (D1) · nút "Tuỳ chọn ▾" mở panel (D2)
//   Panel: cột preset dọc · dual-month calendar · 2 ô from/to · Quý+năm (D3)
//          · ☑ So với kỳ trước (D4) · Đóng / Áp dụng
// a11y: hàng nhanh role="tablist"; panel role="dialog" aria-modal + focus
//       trap + Escape + return focus (bê pattern từ components/ExplainButton).
// Mobile <768px: hàng nhanh scroll ngang; panel fixed inset-0.
// Không thêm thư viện · calendar Intl + grid thuần.
//
// URL contract:
//   preset click → ?tf=<preset>            (xoá from/to/tfy)
//   custom apply → ?from=YYYY-MM-DD&to=... (xoá tf/tfy)
//   Q select     → ?tf=Q1..Q4 & ?tfy=YYYY (xoá from/to)
//
// ❗ D4 "So với kỳ trước" (?cmp=1): UI có mặt nhưng VÔ HIỆU HOÁ đến hết
//    Phase B. Mắt còn thiếu ở Phase C:
//      • src/app/api/dashboard/v1/route.ts       — chưa đọc ?cmp
//      • src/lib/dashboard/fetch-data.ts (Ctx)   — chưa mang compare vào query
//      • src/lib/dashboard/types.ts (payload)    — chưa có delta compare field
//      • src/lib/analytics/deep-link-schema.ts   — chưa parse ?cmp cho 7 tab
//    Nếu bật sớm: tick ô → URL đổi → số không đổi → user nghĩ hỏng + URL
//    bookmark bị lưu `?cmp=1` mồ côi. Phase C: gỡ `disabled` + khôi phục 2
//    dòng ghi `p.set('cmp')` bên dưới (đã comment sẵn) sau khi nối 4 mắt.

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { TimeframeInput, TimeframePreset } from '@/lib/dashboard/timeframe';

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
  _props: { active?: TimeframeInput } = {},
) {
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

  function toggleCompare(_next: boolean) {
    // Phase B-b (2026-08-07 · FIX-B) — ĐÃ VÔ HIỆU HOÁ đến khi Phase C nối
    // 4 mắt (route/fetch-data/payload/deep-link). Giữ chữ ký + no-op để
    // input onChange không throw. KHÔNG ghi URL — tránh bookmark mồ côi
    // `?cmp=1` không có consumer. Phase C: khôi phục 2 dòng dưới:
    //   pushParams((p) => {
    //     if (_next) p.set('cmp', '1'); else p.delete('cmp');
    //   });
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <QuickRow
        active={active}
        pending={pending}
        onPick={selectPreset}
      />
      <PanelButton
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        active={active}
        cmpOn={cmpOn}
        pending={pending}
        onPickPreset={selectPreset}
        onPickQuarter={selectQuarter}
        onApplyCustom={applyCustom}
        onToggleCompare={toggleCompare}
      />
    </div>
  );
}

// ─── Hàng nhanh 7 nút · role="tablist" ─────────────────────────────────

function QuickRow({
  active,
  pending,
  onPick,
}: {
  active: ReturnType<typeof detectActive>;
  pending: boolean;
  onPick: (p: TimeframePreset) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Timeframe nhanh"
      className="flex gap-0.5 bg-dash-pill-bg p-0.5 rounded-lg overflow-x-auto max-w-full md:max-w-none"
    >
      {QUICK.map((q) => {
        const on = active.kind === 'preset' && active.preset === q.key;
        return (
          <button
            key={q.key}
            type="button"
            role="tab"
            aria-selected={on}
            disabled={pending}
            onClick={() => onPick(q.key)}
            className={
              on
                ? 'min-h-[32px] px-3 text-xs rounded-md bg-white text-dash-accent font-semibold whitespace-nowrap'
                : 'min-h-[32px] px-3 text-xs rounded-md text-dash-muted hover:bg-white/40 whitespace-nowrap'
            }
          >
            {q.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Nút Tuỳ chọn ▾ + Panel ───────────────────────────────────────────

function PanelButton({
  open,
  onOpen,
  onClose,
  active,
  cmpOn,
  pending,
  onPickPreset,
  onPickQuarter,
  onApplyCustom,
  onToggleCompare,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  active: ReturnType<typeof detectActive>;
  cmpOn: boolean;
  pending: boolean;
  onPickPreset: (p: TimeframePreset) => void;
  onPickQuarter: (q: TimeframePreset, year: number) => void;
  onApplyCustom: (from: string, to: string) => void;
  onToggleCompare: (next: boolean) => void;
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

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={onOpen}
        disabled={pending}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={
          isCustomActive
            ? 'min-h-[32px] px-3 text-xs rounded-md bg-dash-accent text-white font-semibold whitespace-nowrap'
            : 'min-h-[32px] px-3 text-xs rounded-md border border-dash-border bg-dash-panel text-dash-ink hover:bg-dash-panel-alt whitespace-nowrap'
        }
      >
        {btnLabel} ▾
      </button>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tf-panel-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-0 md:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="w-full h-full md:h-auto md:max-w-[720px] md:w-full md:max-h-[90vh] overflow-y-auto rounded-none md:rounded-xl border border-dash-border bg-dash-panel shadow-xl focus:outline-none"
          >
            <PanelHeader onClose={onClose} />
            <PanelBody
              active={active}
              cmpOn={cmpOn}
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
    <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-dash-border bg-dash-panel px-5 py-3">
      <h2 id="tf-panel-title" className="text-base font-semibold text-dash-ink-strong">Chọn kỳ</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng"
        className="min-w-[36px] min-h-[36px] rounded-md text-dash-muted hover:text-dash-ink-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent"
      >
        ✕
      </button>
    </div>
  );
}

function PanelBody({
  active,
  cmpOn,
  onPickPreset,
  onPickQuarter,
  onApplyCustom,
  onToggleCompare,
  onClose,
}: {
  active: ReturnType<typeof detectActive>;
  cmpOn: boolean;
  onPickPreset: (p: TimeframePreset) => void;
  onPickQuarter: (q: TimeframePreset, y: number) => void;
  onApplyCustom: (from: string, to: string) => void;
  onToggleCompare: (next: boolean) => void;
  onClose: () => void;
}) {
  const today = todayVN();
  const initFrom = active.kind === 'custom' ? active.from! : ymd(today.y, today.m, 1);
  const initTo = active.kind === 'custom' ? active.to! : ymd(today.y, today.m, today.day);
  const [fromInput, setFromInput] = useState(initFrom);
  const [toInput, setToInput] = useState(initTo);
  const [calAnchor, setCalAnchor] = useState<{ y: number; m: number }>({ y: today.y, m: today.m - 1 < 0 ? 11 : today.m - 1 });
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

        {/* Compare toggle — FIX-B (2026-08-07) · disabled cho tới Phase C.
             GIỮ `cmpOn` đọc từ URL để URL cũ vẫn hiển thị đúng trạng thái tick
             (không xoá state). Phase C: gỡ `disabled` + `title` + nhãn "(sắp có)"
             + khôi phục 2 dòng ghi URL trong toggleCompare. */}
        <label className="flex items-center gap-2 text-sm text-dash-muted cursor-not-allowed" title="Sắp có — sẽ bật ở Phase C">
          <input
            type="checkbox"
            checked={cmpOn}
            onChange={(e) => onToggleCompare(e.target.checked)}
            disabled
            aria-disabled="true"
            className="w-4 h-4 accent-dash-accent"
          />
          <span>So với kỳ trước (cùng độ dài, kết thúc trước kỳ hiện tại)</span>
          <span className="text-[11px] text-dash-muted-2 italic">(sắp có)</span>
        </label>

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-dash-border">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 text-sm rounded-md border border-dash-border bg-dash-panel text-dash-ink hover:bg-dash-panel-alt"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => onApplyCustom(fromInput, toInput)}
            className="min-h-[36px] px-4 text-sm rounded-md bg-dash-accent text-white font-semibold hover:bg-dash-accent-2"
          >
            Áp dụng
          </button>
        </div>
      </div>
    </div>
  );
}

function PresetColumn({
  active,
  onPick,
}: {
  active: ReturnType<typeof detectActive>;
  onPick: (p: TimeframePreset) => void;
}) {
  return (
    <nav aria-label="Preset kỳ" className="flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-visible border-b md:border-b-0 md:border-r border-dash-border pb-2 md:pb-0 md:pr-3">
      {PANEL_PRESETS.map((p) => {
        const on = active.kind === 'preset' && active.preset === p.key;
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => onPick(p.key)}
            className={
              on
                ? 'text-left px-3 py-1.5 text-sm rounded-md bg-dash-accent/10 text-dash-accent font-semibold whitespace-nowrap'
                : 'text-left px-3 py-1.5 text-sm rounded-md text-dash-ink hover:bg-dash-panel-alt whitespace-nowrap'
            }
          >
            {p.label}
          </button>
        );
      })}
    </nav>
  );
}

// ─── Dual-month calendar (Intl + grid thuần) ──────────────────────────

function DualMonthCalendar({
  anchor,
  setAnchor,
  from,
  to,
  onDayClick,
}: {
  anchor: { y: number; m: number };
  setAnchor: (a: { y: number; m: number }) => void;
  from: string;
  to: string;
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
          className="min-w-[28px] min-h-[28px] rounded-md border border-dash-border bg-dash-panel hover:bg-dash-panel-alt"
        >
          ‹
        </button>
        <div className="flex-1 text-center text-dash-muted">
          {monthTitle(anchor.y, anchor.m)} · {monthTitle(secondY, secondMonth)}
        </div>
        <button
          type="button"
          onClick={() => shift(1)}
          aria-label="Tháng sau"
          className="min-w-[28px] min-h-[28px] rounded-md border border-dash-border bg-dash-panel hover:bg-dash-panel-alt"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <MonthGrid y={anchor.y} m={anchor.m} from={from} to={to} onDayClick={onDayClick} />
        <MonthGrid y={secondY} m={secondMonth} from={from} to={to} onDayClick={onDayClick} />
      </div>
    </div>
  );
}

function monthTitle(y: number, m: number): string {
  return new Intl.DateTimeFormat('vi-VN', { year: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, m, 1)));
}

function MonthGrid({
  y, m, from, to, onDayClick,
}: {
  y: number; m: number; from: string; to: string;
  onDayClick: (y: number, m: number, day: number) => void;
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

  return (
    <div className="text-[11px]">
      <div className="grid grid-cols-7 gap-0.5 text-center text-dash-muted mb-1">
        {['T2','T3','T4','T5','T6','T7','CN'].map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {weeks.flat().map((d, i) => {
          if (d === null) return <div key={i} />;
          const cellStr = ymd(y, m, d);
          const inRange = cellStr >= from && cellStr <= to;
          const isEdge = cellStr === from || cellStr === to;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onDayClick(y, m, d)}
              aria-label={cellStr}
              className={
                isEdge
                  ? 'min-h-[28px] rounded-md bg-dash-accent text-white font-semibold'
                  : inRange
                    ? 'min-h-[28px] rounded-md bg-dash-accent/15 text-dash-ink'
                    : 'min-h-[28px] rounded-md text-dash-ink hover:bg-dash-panel-alt'
              }
            >
              {d}
            </button>
          );
        })}
      </div>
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
      <label className="flex items-center gap-1 text-xs text-dash-muted">
        Từ
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="min-h-[32px] px-2 text-xs rounded-md border border-dash-border bg-dash-panel text-dash-ink"
        />
      </label>
      <label className="flex items-center gap-1 text-xs text-dash-muted">
        Đến
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="min-h-[32px] px-2 text-xs rounded-md border border-dash-border bg-dash-panel text-dash-ink"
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
    <div className="flex items-center gap-2 flex-wrap border-t border-dash-border pt-3">
      <span className="text-xs text-dash-muted">Quý</span>
      {QUARTERS.map((q) => {
        const on = activeQuarter === q && year === now.y;
        return (
          <button
            key={q}
            type="button"
            onClick={() => onPick(q)}
            className={
              on
                ? 'min-h-[32px] px-3 text-xs rounded-md bg-dash-accent text-white font-semibold'
                : 'min-h-[32px] px-3 text-xs rounded-md border border-dash-border bg-dash-panel text-dash-ink hover:bg-dash-panel-alt'
            }
          >
            {q}
          </button>
        );
      })}
      <label className="flex items-center gap-1 text-xs text-dash-muted ml-2">
        Năm
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="min-h-[32px] px-2 text-xs rounded-md border border-dash-border bg-dash-panel text-dash-ink"
        >
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>
    </div>
  );
}
