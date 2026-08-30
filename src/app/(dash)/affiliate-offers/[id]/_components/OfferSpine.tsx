// §K-AXIS-DIAGRAM · kỳ 20260829-lkcrm-v2 · D318 · D319 · D320.
//
// MỘT phần tử điều hướng vòng đời dự án, vẽ theo NGỮ PHÁP SƠ ĐỒ (D319 ·
// UI_LAW X-01 · X-02). SUPERSEDES §K1b vế "ĐẶT TRÊN tab bar sẵn có": trục và
// tab bar cũ đã gộp thành MỘT — spine 5 step + tab bar 6 tab → diagram nav 6
// chặng · slug URL giữ nguyên (D318 GUARD · X-05).
//
// Ngữ pháp học từ resource/diagram-design-main type-process.md §1/§2/§3:
//   §2.2 · numbered pill (chip_rx 8, w=16 · type-process default single-digit)
//   §1   · exactly ONE focal — chặng đang mở, accent-tint + accent border
//   §3   · connector `normal` stroke 1 muted vs `focal-in`/`focal-out` stroke
//          1.2 accent — cạnh chạm chặng focal đổi màu (accent) + đậm hơn
//   §3   · z-order: connector rendered BEFORE node in DOM order
//   §3.1 · single-bend right-angle — hiển nhiên đúng ở layout hàng ngang đơn
//
// Ngữ pháp KHƯỚC TỪ (chi tiết §PORT-DIET ship report):
//   • blue-slate muted color của type-process §2/§3 — chính là gam D316 gạch
//   • bảng chip payload 5-hue (§8 LS/DB/TB/FL/WB) — phá UI_LAW S-01
//   • concern color palette (§4 rust/slate) — cùng lý do
//   • swimlane multi-lane (§1) — trục offer chỉ có MỘT chủ thể
//   • archify dark-first + JetBrains Mono + shadows — L-14/S-06/S-12
//
// L-03 · 0 query mới: trạng thái từng chặng suy từ `data` (đã fetch ở
// page.tsx:108) qua hàm thuần deriveStepStatus. Sub-line hiển thị đếm/tiến độ
// đọc CÙNG data — 0 query mới thêm.
//
// V3 guard preserved: KHÔNG import từ 6 tab source (ProfileTab · AdsTab ·
// CommissionTab · CashflowTab · HistoryTab · CockpitTab). Bám kt-k1b-spine
// test source assertion set (Anchor A/B/pure-fn) sau UNION lineage D317(a).
//
// COLOUR TOKENS · Tier 2 semantic only (theme-guard §1c CẤM component chạm
// Tier 1 var). Focal treatment maps to registered utilities:
//   focal border  → `border-focus`    (--focus-ring · accent-600)
//   focal connector fill → `text-focus`      (idem, SVG uses currentColor)
//   focal node bg → `bg-nav-active`   (--nav-active-bg · accent-100 tint)
//   focal chip bg → `bg-action-primary text-on-solid` (accent-700 solid)
//   normal edge   → `text-decorative`
//   node paper    → `bg-surface-panel` (--surface-panel · n-0)

import Link from 'next/link';
import { SPINE_STEPS, deriveStepStatus } from '../deriveStepStatus.mjs';
import type { StepStatus, SpineData, StepSlug } from '../deriveStepStatus.mjs';

type Props = {
  offerId: number;
  activeTab: string;
  data: SpineData;
};

export function OfferSpine({ offerId, activeTab, data }: Props) {
  return (
    <nav
      aria-label="Trục làm việc dự án"
      className="rounded-lg border border-decorative bg-surface-panel p-3 overflow-x-auto"
    >
      <ol className="flex items-stretch gap-0 flex-nowrap min-w-fit">
        {SPINE_STEPS.map((step, i) => {
          const status = deriveStepStatus(step.slug, data);
          const active = step.slug === activeTab;
          const prevActive = i > 0 && SPINE_STEPS[i - 1].slug === activeTab;
          // type-process §3 · edge touching focal (focal-in from prev · focal-out
          // to next) draws with accent stroke 1.2 · other edges muted stroke 1.
          const edgeFocal = active || prevActive;
          const href = `/affiliate-offers/${offerId}?tab=${step.slug}`;
          const sub = subText(step.slug, data);
          return (
            <li key={step.slug} className="flex items-center">
              {/* Connector (z-order §3: rendered BEFORE node in DOM). SVG inherits
                  color from the wrapping span via `currentColor`. */}
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className={
                    edgeFocal
                      ? 'inline-flex items-center px-1 text-focus'
                      : 'inline-flex items-center px-1 text-decorative'
                  }
                >
                  <svg width="24" height="10" viewBox="0 0 24 10" xmlns="http://www.w3.org/2000/svg">
                    <line
                      x1="0"
                      y1="5"
                      x2="18"
                      y2="5"
                      stroke="currentColor"
                      strokeWidth={edgeFocal ? '1.2' : '1'}
                    />
                    <polygon points="18,2 24,5 18,8" fill="currentColor" />
                  </svg>
                </span>
              )}
              {/* Node — 2-line: numbered chip + title (row 1) · dot + sub (row 2). */}
              <Link
                href={href}
                aria-current={active ? 'step' : undefined}
                aria-label={`${step.label} · ${spineDotAriaLabel(status)}`}
                className={nodeClass(active, status)}
              >
                <div className="flex items-center gap-2">
                  <span className={stepChipClass(active, status)}>{i + 1}</span>
                  <span
                    className={
                      active
                        ? 'text-sm font-semibold text-primary'
                        : status === 'complete'
                        ? 'text-sm text-primary'
                        : 'text-sm text-secondary'
                    }
                  >
                    {step.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-1 pl-6 text-[11px]">
                  <span aria-hidden="true" className={dotClass(status)} />
                  <span className={active ? 'text-primary' : 'text-secondary'}>{sub}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// exactly-one focal (type-process §1) — accent-tint fill + accent border only
// on the active node; complete → sunken tint + hairline border; empty → panel
// + hairline border. No box-shadow (S-12). No gradient (S-13). Radius scale
// only (S-11 · {4,6,8}).
function nodeClass(active: boolean, status: StepStatus): string {
  const base = 'block rounded-lg px-3 py-2 min-w-[128px] transition-colors border';
  if (active) {
    return `${base} border-focus bg-nav-active`;
  }
  if (status === 'complete') {
    return `${base} border-decorative bg-surface-sunken hover:border-ink`;
  }
  return `${base} border-decorative bg-surface-panel hover:border-ink`;
}

// Numbered chip · type-process §2.2 (16×16 w/ chip_rx 8 for single-digit).
// Focal chip = solid accent action-primary + text-on-solid; complete = sunken
// tint + hairline border; empty = panel + hairline border.
function stepChipClass(active: boolean, status: StepStatus): string {
  const base = 'inline-flex items-center justify-center rounded-lg font-semibold w-4 h-4 text-[10px]';
  if (active) {
    return `${base} bg-action-primary text-on-solid`;
  }
  if (status === 'complete') {
    return `${base} bg-surface-sunken text-primary border border-decorative`;
  }
  return `${base} bg-surface-panel text-secondary border border-decorative`;
}

function dotClass(status: StepStatus): string {
  const base = 'inline-block w-1.5 h-1.5 rounded-full';
  switch (status) {
    case 'complete':
      return `${base} bg-status-good-fg`;
    case 'attention':
      return `${base} bg-status-warn-fg`;
    case 'empty':
      return `${base} bg-decorative`;
  }
}

function spineDotAriaLabel(status: StepStatus): string {
  switch (status) {
    case 'complete': return 'đã có';
    case 'attention': return 'cần chú ý';
    case 'empty': return 'chưa có';
  }
}

// Sub-line under the step title — 2nd fact per node that turns the row from
// tabs-with-numbers into a status diagram (MASTER acceptance-bar §4). All
// counts read from already-fetched `data` (L-03 · 0 query mới).
function subText(slug: StepSlug, data: SpineData): string {
  switch (slug) {
    case 'cockpit': {
      const cid = data._count.assignedAccounts + data._count.childOffers;
      return cid > 0 ? `${cid} CID` : 'Chưa có CID';
    }
    case 'profile': {
      const parts = [data.offerName, data.landingDomain, data.payoutModel].filter(Boolean).length;
      if (parts === 3) return 'Đầy đủ 3/3';
      if (parts === 0) return 'Chưa có';
      return `${parts}/3 trường`;
    }
    case 'ads': {
      const cid = data._count.assignedAccounts + data._count.childOffers;
      return cid > 0 ? `${cid} CID gán` : 'Chưa gán';
    }
    case 'commission': {
      const c = data._count.commissions;
      return c > 0 ? `${c} bản ghi` : 'Chưa ghi';
    }
    case 'cashflow': {
      const c = data._count.commissions;
      return c > 0 ? 'Có dòng tiền' : 'Chưa có';
    }
    case 'history': {
      const created = data.createdAt instanceof Date ? data.createdAt.getTime() : new Date(data.createdAt).getTime();
      const updated = data.updatedAt instanceof Date ? data.updatedAt.getTime() : new Date(data.updatedAt).getTime();
      return updated > created ? 'Đã có hoạt động' : 'Mới tạo';
    }
    default: return '';
  }
}
