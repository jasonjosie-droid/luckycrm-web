// §K-AXIS-DIAGRAM · kỳ 20260829-lkcrm-v2 · D318 · D319 · D320 · D327 (FIX-2 · axis multi-hue).
// K-AOD-α restyle · 2026-09-13 · D398 §SPINE · spec:68-130 Affiliate Offer Detail v2.baked.html
//   PARTIAL:D327 (focal = border thickness) — SCOPED-OUT for this route only:
//     spec draws focal via double-ring composition (outer 2px ring on --aod-spine-<slug>-ring +
//     inner 3px chip-ring on --aod-spine-<slug>-chip-ring). Border stays 1px in both states.
//   PARTIAL:D331 (chip icon-only) — SCOPED-OUT for this route only:
//     spec renders numeric child `{i+1}` in the 18px gradient chip.
//   PARTIAL:S-16 (focus = weight, not hue) — SCOPED-OUT for this route only:
//     the double-ring composition is the focal cue for this spec-parity block.
//   All three carve-outs are per-route (D398 governs) and DO NOT reopen the
//   global laws elsewhere in the app.
//
// V3 guard preserved: KHÔNG import từ 6 tab source · zero query added
// (deriveStepStatus reads already-fetched `data`).
//
// COLOUR CONTRACT: this file no longer uses Tailwind cat-<slot> classes —
// paint is delegated to affiliate-offer-detail-v2.css `.aod-spine__node--<slug>`
// rules that consume --aod-spine-<slug>-* tokens minted in globals.css. Chip
// gradients / label gradients / connector arrow hues / focal ring shadows all
// live in CSS; TSX only decides which slug and focal flag to render.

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
    <nav aria-label="Trục làm việc dự án" className="aod-spine">
      <ol className="aod-spine__row">
        {SPINE_STEPS.map((step, i) => {
          const status = deriveStepStatus(step.slug, data);
          const active = step.slug === activeTab;
          const href = `/affiliate-offers/${offerId}?tab=${step.slug}`;
          const sub = subText(step.slug, data);
          const prevSlug = i > 0 ? SPINE_STEPS[i - 1].slug : null;
          return (
            <li key={step.slug} className="aod-spine__item">
              {/* Connector · z-order §3 (rendered BEFORE node in DOM).
                  Wrapper hue = PREVIOUS node's post-arrow token via
                  .aod-spine__arrow--<prev-slug> (spec:79/89/99/109/119).
                  SVG inherits currentColor from the wrapping <span>. */}
              {i > 0 && prevSlug && (
                <span
                  aria-hidden="true"
                  className={`aod-spine__arrow aod-spine__arrow--${prevSlug}`}
                >
                  <svg width="22" height="10" viewBox="0 0 24 10" xmlns="http://www.w3.org/2000/svg">
                    <line x1="0" y1="5" x2="18" y2="5" stroke="currentColor" strokeWidth="1.5" />
                    <polygon points="18,2 24,5 18,8" fill="currentColor" />
                  </svg>
                </span>
              )}
              {/* Node · .aod-spine__node--<slug> paints hue · --focal adds
                  double-ring composition. Chip renders {i+1} inside gradient
                  circle. Label rendered as gradient text (transparent color +
                  webkit-background-clip). Sub-line = dot + short status text. */}
              <Link
                href={href}
                aria-current={active ? 'step' : undefined}
                aria-label={`${step.label} · ${spineDotAriaLabel(status)}`}
                className={`aod-spine__node aod-spine__node--${step.slug}${active ? ' aod-spine__node--focal' : ''}`}
              >
                <span className="aod-spine__head">
                  <span className="aod-spine__chip">{i + 1}</span>
                  <span className="aod-spine__label">{step.label}</span>
                </span>
                <span className="aod-spine__sub">
                  <span aria-hidden="true" className={dotClass(status)} />
                  {sub}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function dotClass(status: StepStatus): string {
  switch (status) {
    case 'complete':  return 'aod-spine__dot aod-spine__dot--good';
    case 'attention': return 'aod-spine__dot aod-spine__dot--warn';
    case 'empty':     return 'aod-spine__dot aod-spine__dot--empty';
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
