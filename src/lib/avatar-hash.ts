// K-AFFPROFILE-PAGES-V2 · kỳ 3 · β (w-app-b · 2026-09-15) · D376 color-hash
//
// Deterministic 6-hue color hash for identity monograms across the β/γ
// surfaces. Hue slugs match --app-avatar-{hue}-{bg,fg} / --aac-avatar-{hue}-{bg,fg}
// families minted by α (globals.css :root · L2131-L2137).

import type { AvatarHue } from '@/components/master-data-detail/types';

const HUES: AvatarHue[] = ['violet', 'cyan', 'orange', 'green', 'rose', 'amber'];

/**
 * Map an integer id (User.id, AffiliateProfile.id, ...) to one of 6 hues.
 * Stable across renders + deployments (pure modulo). Consumer: β Identity
 * Header monogram + list Chủ sở hữu column.
 */
export function avatarHueForId(id: number | null | undefined): AvatarHue {
  if (id == null || !Number.isFinite(id)) return 'violet';
  const i = Math.abs(Math.floor(id));
  return HUES[i % HUES.length]!;
}

/**
 * Map a string (fullName, code) to one of 6 hues via sum-of-charcodes modulo.
 * Consumer: fallback when no id is available.
 */
export function avatarHueForName(name: string | null | undefined): AvatarHue {
  if (!name) return 'violet';
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum = (sum + name.charCodeAt(i)) % 999983;
  return HUES[sum % HUES.length]!;
}

/**
 * Two-char initials for a full name. Empty → "?". Vietnamese diacritic-safe
 * (charAt yields the leading base char; renderer uses -webkit-font-smoothing).
 */
export function initialsFor(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  const first = parts[0]!.charAt(0);
  const last = parts[parts.length - 1]!.charAt(0);
  return (first + last).toUpperCase();
}
