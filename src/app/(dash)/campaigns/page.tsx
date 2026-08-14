// IA v2 · N2b (2026-08-12) — redirect list phẳng /campaigns → danh sách offer.
// KT/K2b (2026-08-14) — đích đổi tên sang /affiliate-offers (D64).
// Trang cũ 56 dòng đã bê hết sang trang chi tiết offer:
//   · 12 cột bảng → affiliate-offers/[id]/_components/AdsTab.tsx :223
//   · Nút Export CSV → affiliate-offers/[id]/_components/AdsTab.tsx :234-240
// (Luật 22 — bê hết body trước khi redirect; N1b-2 đã xong ở commit e557368.)
// Bảng campaign per-offer ở tab Ads; danh sách trục dự án ở /affiliate-offers.
import { redirect } from 'next/navigation';

export default function CampaignsListRedirect(): never {
  redirect('/affiliate-offers');
}
