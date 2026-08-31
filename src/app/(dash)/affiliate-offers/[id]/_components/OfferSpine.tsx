// §K-AXIS-DIAGRAM · kỳ 20260829-lkcrm-v2 · D318 · D319 · D320 · D327 (FIX-2 · axis multi-hue).
//
// MỘT phần tử điều hướng vòng đời dự án, vẽ theo NGỮ PHÁP SƠ ĐỒ (D319 · UI_LAW
// X-01 · X-02). SUPERSEDES §K1b vế "ĐẶT TRÊN tab bar sẵn có": spine + tab bar
// đã gộp thành MỘT — 6 chặng · slug URL giữ nguyên (D318 GUARD · X-05).
//
// D327 FIX-2: mỗi chặng workflow mang MỘT hue riêng (per-stage identity);
// cockpit stays neutral (aggregate summary, not a phase — the absence of hue is
// the design). Focal = ĐỘ DÀY, không phải sắc (S-16 · UI_LAW):
//   non-focal border 1px · focal border 2px · same hue in both states
//   focal chip inverts to solid stroke fill + text-on-solid
//   node body/border NEVER accented via --focus-ring or --nav-active (G-12).
// Label + sub-line both take font-medium on hued nodes per S-19 two-channel rule
// (VI on tinted ground · contrast + weight are additive · label needs both).
//
// Ngữ pháp học từ resource/diagram-design-main type-process.md §1/§2/§3:
//   §2.2 · numbered pill (chip_rx 8, w=16 · single-digit)
//   §1   · exactly ONE focal per axis
//   §3   · connector `normal` stroke 1 muted vs `focal-in`/`focal-out` stroke
//          1.2 accent · cạnh chạm chặng focal đổi màu + đậm hơn (S-16 SVG track)
//   §3   · z-order: connector rendered BEFORE node in DOM
//   §3.1 · single-bend right-angle — trivially honoured in single-row layout
// (Grammar rejected — see §PORT-DIET in ship report.)
//
// V3 guard preserved: KHÔNG import từ 6 tab source · zero query added
// (deriveStepStatus reads already-fetched `data`).
//
// COLOUR CONTRACT (all via registered Tier-2 semantic tokens · zero Tier-1 var
// access · G-12 clean · G-14 requires this file path in the allowlist):
//   hued node    · border-cat-<slot>-stroke · bg-cat-<slot>-fill
//                · label text-cat-<slot>-text · sub-line text-secondary-on-tint
//   focal hued node · same colours, border-2 (S-16 weight bump)
//   focal hued chip · bg-cat-<slot>-stroke text-on-solid (solid inversion)
//   non-focal hued chip · same as node body (border-cat-<slot>-stroke bg-cat-<slot>-fill text-cat-<slot>-text)
//   NEUTRAL node (cockpit · no slot) · border-decorative · bg-surface-panel
//                                    · label + sub-line text-primary/text-secondary
//   NEUTRAL focal chip (cockpit) · bg-action-primary text-on-solid
//   Connector · non-focal text-decorative · focal-edge text-focus (S-16 SVG stroke 1.2)

import Link from 'next/link';
import { SPINE_STEPS, deriveStepStatus } from '../deriveStepStatus.mjs';
import type { StepStatus, SpineData, StepSlug, HueSlot } from '../deriveStepStatus.mjs';

type Props = {
  offerId: number;
  activeTab: string;
  data: SpineData;
};

// D327 · FIX-E literal maps · MASTER-ruled shape (Records over templated class
// names · Tailwind extractor requires complete literal strings). Never
// `bg-cat-${slot}-fill` — see feedback_master_grep_landed_tests HARD family.
const CAT_NODE: Record<HueSlot, string> = {
  cyan:   'bg-cat-cyan-fill border-cat-cyan-stroke text-cat-cyan-text',
  orange: 'bg-cat-orange-fill border-cat-orange-stroke text-cat-orange-text',
  violet: 'bg-cat-violet-fill border-cat-violet-stroke text-cat-violet-text',
  green:  'bg-cat-green-fill border-cat-green-stroke text-cat-green-text',
  rose:   'bg-cat-rose-fill border-cat-rose-stroke text-cat-rose-text',
};

// D331 (31/08) SUPERSEDES the S-15 "chip số → -stroke" role assignment. Focal
// chip inverts to solid --cat-<slot>-TEXT fill (darkest value in hue family)
// rather than -stroke: (a) cyan+orange -stroke would fail WCAG 4.5 for white
// digits (cyan 3.68 · orange 4.05 measured on #ffffff); (b) using -text as
// chip fill makes the focal chip the darkest element on the axis, which is
// what a focal indicator is supposed to be (S-16 focus = weight + solidity,
// carried by the hue family, not a different hue); (c) chip fill and label
// text share the same hex → cohesive within-family signal.
const CAT_CHIP_FOCAL: Record<HueSlot, string> = {
  cyan:   'bg-cat-cyan-text text-on-solid',
  orange: 'bg-cat-orange-text text-on-solid',
  violet: 'bg-cat-violet-text text-on-solid',
  green:  'bg-cat-green-text text-on-solid',
  rose:   'bg-cat-rose-text text-on-solid',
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
          const edgeFocal = active || prevActive;
          const href = `/affiliate-offers/${offerId}?tab=${step.slug}`;
          const sub = subText(step.slug, data);
          return (
            <li key={step.slug} className="flex items-center">
              {/* Connector (z-order §3: rendered BEFORE node in DOM). SVG inherits
                  color from the wrapping span via currentColor.
                  S-16 SVG track: focal edges use strokeWidth 1.2, others 1.0. */}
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
              {/* Node — 2-line: numbered chip + title (row 1) · dot + sub (row 2).
                  S-16 CSS track: focal bumps border 1px → 2px (border-2), no
                  colour shift for focus. Hue lives on node border+fill+label
                  in BOTH states so identity survives focus. */}
              <Link
                href={href}
                aria-current={active ? 'step' : undefined}
                aria-label={`${step.label} · ${spineDotAriaLabel(status)}`}
                className={nodeClass(active, step.hueSlot)}
              >
                <div className="flex items-center gap-2">
                  <span className={stepChipClass(active, step.hueSlot)}>{i + 1}</span>
                  <span className={labelClass(step.hueSlot)}>
                    {step.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-1 pl-6 text-[11px]">
                  <span aria-hidden="true" className={dotClass(status)} />
                  <span className={subClass(step.hueSlot)}>{sub}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Hued node: border+fill from CAT_NODE, border-2 on focal (S-16 weight bump).
// Neutral node: paper background + hairline border, subtle sunken tint if hovered.
// NO shadow (S-12) · NO gradient (S-13). Radius {4,6,8} via rounded-lg (8).
function nodeClass(active: boolean, slot: HueSlot | null): string {
  const base = 'block rounded-lg px-3 py-2 min-w-[128px] transition-colors';
  if (slot) {
    // Hued node: hue is identity, weight is focus (S-16).
    return `${base} ${active ? 'border-2' : 'border'} ${CAT_NODE[slot]}`;
  }
  // Neutral node (cockpit).
  if (active) {
    return `${base} border-2 border-decorative bg-surface-panel`;
  }
  return `${base} border border-decorative bg-surface-panel hover:border-ink`;
}

// Focal chip inverts to solid stroke fill + text-on-solid (per MASTER's Q1 answer
// for how the focal cue reinforces identity through the chip). Non-focal chip
// matches the node body (fill + label text). Neutral cockpit uses the app's
// action-primary token when focal · surface-panel when not.
function stepChipClass(active: boolean, slot: HueSlot | null): string {
  const base = 'inline-flex items-center justify-center rounded-lg font-semibold w-4 h-4 text-[10px]';
  if (active && slot) {
    // Hued focal chip: solid stroke fill.
    return `${base} ${CAT_CHIP_FOCAL[slot]}`;
  }
  if (active && !slot) {
    // Cockpit focal chip: neutral accent.
    return `${base} bg-action-primary text-on-solid`;
  }
  if (!active && slot) {
    // Hued non-focal chip: matches node body.
    return `${base} border ${CAT_NODE[slot]}`;
  }
  // Cockpit non-focal chip.
  return `${base} bg-surface-panel text-secondary border border-decorative`;
}

// Label · S-19 two-channel rule: VI on tinted ground takes weight 500 + hue 5.5
// CR floor. Hued nodes get text-cat-<slot>-text via CAT_NODE + font-medium.
// Neutral cockpit uses text-primary + regular weight (paper ground, not tinted).
function labelClass(slot: HueSlot | null): string {
  if (slot) {
    // Colour already in CAT_NODE (text-cat-<slot>-text). Weight added here.
    return 'text-sm font-medium';
  }
  return 'text-sm text-primary';
}

// Sub-line · S-19 also applies (VI on tinted ground). Hued nodes take
// text-secondary-on-tint (--n-700 · CR 7.25–8.04 on every fill · S-19 floor
// clean with 1.75+ margin) + font-medium. Neutral cockpit stays text-secondary.
function subClass(slot: HueSlot | null): string {
  if (slot) {
    return 'text-secondary-on-tint font-medium';
  }
  return 'text-secondary';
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

// Sub-line text · 2nd fact per node that turns the row from tabs-with-numbers
// into a status diagram (MASTER acceptance-bar §4). Reads already-fetched data
// (L-03 · 0 query mới).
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
