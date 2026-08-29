// §K1b-SPINE · kỳ 20260829-lkcrm-v2 · route-scoped stepper (ARCH §5 nhà chung).
//
// Đặt TRÊN các tab sẵn có (page.tsx:196 <nav TAB BAR>). Bấm step = navigate
// `?tab=<slug>` — MÔ HÌNH TAB HIỆN CÓ (page.tsx:200 `href = ...?tab=${slug}`).
// KHÔNG import từ 5 tab source component (V3 guard).
//
// Ẩn khi activeTab='cockpit' (MASTER c6 phán lối α · Cockpit D19 là tab tổng,
// spine "nằm trên tab" chỉ có nghĩa khi bấm mở tab con của vòng đời).
//
// 5 D294 (§9 mục 1): trung tính (token có sẵn) · thoáng (gap-2, không thêm
// section) · focus (active step highlight border + font) · mobile (flex-wrap)
// · reduced-motion (0 animation).

import Link from 'next/link';
import { SPINE_STEPS, deriveStepStatus } from '../deriveStepStatus.mjs';
import type { StepStatus, SpineData } from '../deriveStepStatus.mjs';

type Props = {
  offerId: number;
  activeTab: string;
  data: SpineData;
};

export function OfferSpine({ offerId, activeTab, data }: Props) {
  if (activeTab === 'cockpit') return null;

  return (
    <nav aria-label="Offer lifecycle spine" className="flex items-center gap-2 flex-wrap text-xs">
      {/* V2 · Chọn-dự-án nhanh — reuse search UI ở list page (page.tsx:114-122
          có `<input placeholder="Tìm projectCode / domain / offer name…">`
          form GET); OfferSearch component riêng KHÔNG có sẵn (BƯỚC 0 grep 0
          hit). Link ngắn tới list = 0 query mới trong OfferSpine, không tạo
          bản thứ hai (RULE-3). */}
      <Link
        href="/affiliate-offers"
        aria-label="Đổi dự án khác — về danh sách"
        className="text-secondary hover:text-primary underline-offset-2 hover:underline"
      >
        ← Đổi dự án
      </Link>
      <span aria-hidden="true" className="text-decorative">|</span>
      <span className="text-secondary uppercase tracking-wide mr-1">Vòng đời</span>
      <ol className="flex items-center gap-1 flex-wrap">
        {SPINE_STEPS.map((step, i) => {
          const status = deriveStepStatus(step.slug, data);
          const active = step.slug === activeTab;
          const href = `/affiliate-offers/${offerId}?tab=${step.slug}`;
          return (
            <li key={step.slug} className="flex items-center gap-1">
              <Link
                href={href}
                aria-current={active ? 'step' : undefined}
                aria-label={`${step.label} · ${spineDotAriaLabel(status)}`}
                className={
                  active
                    ? 'flex items-center gap-1.5 px-2 py-1 rounded font-semibold text-primary bg-surface-sunken border border-decorative'
                    : 'flex items-center gap-1.5 px-2 py-1 rounded text-secondary hover:text-primary hover:bg-surface-sunken border border-transparent'
                }
              >
                <span
                  className={dotClass(status)}
                  aria-hidden="true"
                />
                <span>{step.label}</span>
              </Link>
              {i < SPINE_STEPS.length - 1 && (
                <span aria-hidden="true" className="text-decorative">›</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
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
