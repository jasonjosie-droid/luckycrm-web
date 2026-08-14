// IA/N1b-3 (2026-08-12) · Redirect route — cockpit đã bê sang tab 1 của
// /affiliate-offers/[id] (D19). File này giữ ROUTE để deep-link đã chia sẻ
// không rơi vào 404 câm; body cockpit view sống ở
// src/components/cockpit/OfferCockpitView.tsx (tách ở N1b-2).
// KT/K2b (2026-08-14) — route đích đổi tên sang /affiliate-offers (D64).
//
// Bảng map (PLAN-IA §3 chốt 12/08 — 3 nhánh · KT/K2b cập nhật đích):
//   /campaigns/overview                    → /affiliate-offers
//   /campaigns/overview?p=<offerId>        → /affiliate-offers/<offerId>
//   /campaigns/overview?p=<offerId>&r=<r>  → /affiliate-offers/<offerId>?r=<r>
//
// `p` tan vào path segment (offer id lên trục nav mới). `r` giữ nguyên tên vì
// ref switcher vẫn ở tab Cockpit (§4.5b mục 1) — cùng một view, cùng một
// tham số, không đổi ngữ nghĩa.

import { redirect } from 'next/navigation';

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(sp: Record<string, string | string[] | undefined>, key: string): string | null {
  const v = sp[key];
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

export default async function LegacyCockpitRedirect({ searchParams }: PageProps) {
  const sp = await searchParams;

  const pRaw = firstParam(sp, 'p');
  const pNum = pRaw != null ? Number(pRaw) : NaN;
  const offerId = Number.isFinite(pNum) && pNum > 0 ? pNum : null;

  // Nhánh 1: không có offer id hợp lệ → về list dự án.
  if (offerId == null) {
    redirect('/affiliate-offers');
  }

  const rRaw = firstParam(sp, 'r');

  // Nhánh 3: có ref → giữ nguyên tên tham số `r`.
  if (rRaw && rRaw.length > 0) {
    redirect(`/affiliate-offers/${offerId}?r=${encodeURIComponent(rRaw)}`);
  }

  // Nhánh 2: chỉ có offer → tab Cockpit là mặc định của /affiliate-offers/[id].
  redirect(`/affiliate-offers/${offerId}`);
}
