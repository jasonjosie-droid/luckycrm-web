// IA/N1b-2 (2026-08-12) · Cockpit view primitives — TÁCH khỏi
// campaigns/overview/page.tsx để tab Cockpit của /affiliate-offers/[id] tái dùng ĐÚNG
// components (luật mẹ [[second-copy-always-drifts]] · KT/K2b đổi tên route). Nguồn cũ: `Tag`
// (:354-365) · `Card` (:367-381) · `CardHead` (:383-393) · `KpiTile`
// (:397-440) · fmt helpers (:55-77).
//
// Server components — không dùng hooks. React import chỉ cần cho type
// annotations ở Node ES module TSX.

import type { ReactNode } from 'react';

// ─── Format helpers ─────────────────────────────────────────────────────────

export function fmtUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `${sign}$${abs.toFixed(2)}`;
}

export function fmtCount(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US');
}

export function fmtPct(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

export function fmtRoi(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(2)}x`;
}

// ─── Tag ────────────────────────────────────────────────────────────────────

export function Tag({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'good' | 'bad' | 'warn' | 'info' | 'neutral';
}) {
  // Tone → cặp bg+fg (theme-guard §1b hợp đồng cặp)
  const cls =
    tone === 'good' ? 'bg-status-good-bg text-status-good-fg'
    : tone === 'bad' ? 'bg-status-bad-bg text-status-bad-fg'
    : tone === 'warn' ? 'bg-status-warn-bg text-status-warn-fg'
    : tone === 'info' ? 'bg-status-info-bg text-status-info-fg'
    : 'bg-surface-sunken text-secondary';
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium ${cls}`}>{children}</span>
  );
}

// ─── Card ───────────────────────────────────────────────────────────────────
//
// [HARD] IA/N1b-2 · Badge `wt` render chỉ khi prop `wt` được truyền. Tab Cockpit
// của /affiliate-offers/[id] KHÔNG truyền wt ⇒ 0 badge W** (§4.5b mục 3 · §0 luật 20+25
// — badge là meta-text kỹ thuật cho dev, không dành cho UI người dùng cuối, và
// mã widget là namespace riêng per-trang nên mang sang chỗ mới càng loạn nghĩa).

export function Card({
  children,
  wt,
  className = '',
}: {
  children: ReactNode;
  wt?: string;
  className?: string;
}) {
  return (
    <div className={`relative bg-surface-panel border border-decorative rounded-xl ${className}`}>
      {wt && (
        <span
          aria-hidden="true"
          className="absolute -top-2 right-2 bg-badge-good text-on-solid text-[9px] font-mono px-1.5 py-px rounded z-10"
        >
          {wt}
        </span>
      )}
      {children}
    </div>
  );
}

export function CardHead({
  title,
  sub,
  right,
}: {
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="px-3.5 py-2.5 border-b border-decorative flex justify-between items-center gap-2 flex-wrap text-[13px] font-semibold text-primary">
      <span className="flex items-center gap-2 flex-wrap">
        {title}
        {sub && <span className="text-[11px] font-normal text-secondary">{sub}</span>}
      </span>
      {right}
    </div>
  );
}

// ─── KpiTile ────────────────────────────────────────────────────────────────
//
// 5 tone (4 vai trò status/badge có nghĩa · 1 neutral cho tile "độ tươi dữ
// liệu"). Badge `wt` cũng conditional như Card.

export function KpiTile({
  wt,
  label,
  value,
  sub,
  splits,
  tone,
}: {
  wt?: string;
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  splits?: ReactNode[];
  tone: 'action' | 'info' | 'good' | 'bad' | 'neutral';
}) {
  const bgFg =
    tone === 'action' ? 'bg-action-primary text-on-solid'
    : tone === 'info' ? 'bg-badge-info text-on-solid'
    : tone === 'good' ? 'bg-badge-good text-on-solid'
    : tone === 'bad' ? 'bg-badge-bad text-on-solid'
    : 'bg-surface-sunken text-primary';
  const subCls = tone === 'neutral' ? 'text-secondary' : 'text-on-solid/85';
  return (
    <div className={`relative rounded-xl p-4 min-h-[132px] flex flex-col ${bgFg}`}>
      {wt && (
        <span
          aria-hidden="true"
          className="absolute -top-2 right-2 bg-badge-good text-on-solid text-[9px] font-mono px-1.5 py-px rounded z-10"
        >
          {wt}
        </span>
      )}
      <div className={`text-[11px] uppercase tracking-wide mb-1.5 ${subCls}`}>{label}</div>
      <div className="text-[29px] font-semibold leading-tight tabular-nums">{value}</div>
      {sub && <div className={`text-[11.5px] mt-1 ${subCls}`}>{sub}</div>}
      {splits && splits.length > 0 && (
        <div className={`flex gap-2.5 mt-auto pt-2 text-[10.5px] flex-wrap border-t ${tone === 'neutral' ? 'border-decorative' : 'border-white/20'} ${subCls}`}>
          {splits.map((s, i) => (
            <span key={i}>{s}</span>
          ))}
        </div>
      )}
    </div>
  );
}
