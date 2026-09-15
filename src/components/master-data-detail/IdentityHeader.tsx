// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · canvas1 spec:190-226 β · canvas2 spec:43-77 γ
//
// Composite header atom:
//   β variant='app' shape (Profile Detail):
//     .app-hero → [.app-avatar[data-hue] · .app-hero-main → (.app-hero-row-1
//     [code · name · statusPill] · .app-hero-row-2 [contact items] ·
//     .app-handover-pill?) · .app-header-actions]
//
//   γ variant='aac' shape (Account Detail):
//     .aac-hero → [.aac-hero-icon[data-hue] · .aac-hero-main → (.aac-hero-row-1
//     [.aac-code-badge · .aac-hero-title (persona · sep · network) · statusPill ·
//     kind-tag] · .aac-hero-kpi-strip?) · .aac-header-actions]
//
// Both shapes accept the same prop set; component discriminates on `variant`.
// RSC-safe (children are pass-through nodes).

import type { AvatarHue, Variant } from './types';

export function IdentityHeader({
  variant,
  avatar,
  code,
  title,
  statusPill,
  subtitleRow,
  handoverPill,
  kpiStrip,
  actions,
  kindTag,
}: {
  variant: Variant;
  avatar: React.ReactNode;
  code: string;
  title: React.ReactNode;
  statusPill?: React.ReactNode;
  subtitleRow?: React.ReactNode;
  handoverPill?: React.ReactNode;
  kpiStrip?: React.ReactNode;
  actions: React.ReactNode;
  kindTag?: React.ReactNode;
}) {
  return (
    <div className={`${variant}-hero`}>
      {avatar}
      <div className={`${variant}-hero-main`}>
        <div className={`${variant}-hero-row-1`}>
          <span className={`${variant}-code-badge`}>{code}</span>
          {typeof title === 'string' ? (
            <h1 className={`${variant}-hero-name`}>{title}</h1>
          ) : (
            title
          )}
          {statusPill}
          {kindTag}
        </div>
        {subtitleRow != null ? (
          <div className={`${variant}-hero-row-2`}>{subtitleRow}</div>
        ) : null}
        {handoverPill}
        {kpiStrip}
      </div>
      <div className={`${variant}-header-actions`}>{actions}</div>
    </div>
  );
}

// Avatar-hash monogram · β Detail hero + list Chủ sở hữu column · γ profile-cell mono.
// Uses D376 color-hash palette · consumer picks hue via avatar-hash helper.
export function Avatar({
  variant,
  hue,
  children,
}: {
  variant: Variant;
  hue: AvatarHue;
  children: React.ReactNode;
}) {
  return (
    <div className={`${variant}-avatar`} data-hue={hue}>
      {children}
    </div>
  );
}
