// K-AFFPROFILE-PAGES-V2 kỳ 3 α D441 core γ-primary · K-MONEY-ε HF-2 v3 21/09
//
// v3 wrap-chip layout (Master 9 authoritative gap-list §ε.1-ε.6):
//   • Desktop/tablet ≥480: flex-wrap ghost chips · 12-network hue palette ·
//     "Tất cả" chip prepended by caller as `key='all'` (no icon square).
//   • Mobile <480: disclosure trigger button + panel of role="tab" rows ·
//     keyboard ↑/↓/Enter/Esc/←/→ · animation slide-in.
//
// Data attribute contract: `data-net={hueSlug}` on BOTH `.aac-tab` chip and
// `.aac-tab-icon` square so CSS drives per-hue active tint on chip AND chip
// icon stays hue-colored at all states. "Tất cả" chip carries `data-net="all"`
// and NO icon span.
//
// Roving tabindex: active tab is tabIndex=0, others tabIndex=-1 (desktop
// wrap-chip strip AND mobile disclosure panel).
//
// Client-only atom — onSelect fires from active-tab-body render pipeline.

'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { NetworkTab } from './types';

export function NetworkTablist({
  networks,
  activeKey,
  onSelect,
  children,
}: {
  networks: NetworkTab[];
  activeKey: string;
  onSelect: (key: string) => void;
  children: React.ReactNode;
}) {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const active = networks.find((n) => n.key === activeKey) ?? networks[0];

  // Roving tabindex handler (shared strip + panel · caller passes DOM order)
  function moveFocus(
    e: KeyboardEvent<HTMLElement>,
    idx: number,
    refs: React.RefObject<Array<HTMLButtonElement | null>>,
  ) {
    const last = networks.length - 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = idx === last ? 0 : idx + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = idx === 0 ? last : idx - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next != null) {
      e.preventDefault();
      const nextKey = networks[next]?.key;
      if (nextKey) {
        onSelect(nextKey);
        refs.current[next]?.focus();
      }
    }
  }

  function handleTriggerKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  function handlePanelKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    const idx = networks.findIndex((n) => n.key === activeKey);
    if (idx >= 0) moveFocus(e, idx, panelRefs);
  }

  useEffect(() => {
    if (open) {
      const idx = networks.findIndex((n) => n.key === activeKey);
      if (idx >= 0) panelRefs.current[idx]?.focus();
    }
  }, [open, activeKey, networks]);

  return (
    <>
      {/* Desktop/tablet wrap-chip tablist (≥480) */}
      <div
        className="aac-tablist"
        role="tablist"
        aria-label="Affiliate networks"
        onKeyDown={(e) => {
          const idx = networks.findIndex((n) => n.key === activeKey);
          if (idx >= 0) moveFocus(e, idx, btnRefs);
        }}
      >
        {networks.map((net, i) => (
          <button
            key={net.key}
            ref={(el) => {
              btnRefs.current[i] = el;
            }}
            type="button"
            className="aac-tab"
            data-active={net.key === activeKey ? 'true' : undefined}
            data-net={net.hueSlug}
            onClick={() => onSelect(net.key)}
            role="tab"
            aria-selected={net.key === activeKey}
            tabIndex={net.key === activeKey ? 0 : -1}
          >
            {net.key !== 'all' && (
              <span className="aac-tab-icon" data-net={net.hueSlug}>
                {net.iconInitials}
              </span>
            )}
            {net.displayName}
            <span className="aac-tab-badge">{net.count}</span>
          </button>
        ))}
      </div>

      {/* Mobile <480 disclosure trigger */}
      <button
        type="button"
        className="aac-tablist-mobile-trigger"
        role="tab"
        aria-selected="true"
        data-net={active?.hueSlug}
        aria-expanded={open}
        aria-controls="aac-tablist-mobile-panel"
        aria-label="Chọn network"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleTriggerKey}
      >
        {active && active.key !== 'all' && (
          <span className="aac-tab-icon" data-net={active.hueSlug}>
            {active.iconInitials}
          </span>
        )}
        <span
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            alignItems: 'flex-start',
            flex: 1,
            minWidth: 0,
          }}
        >
          <span className="aac-tablist-mobile-microlabel">Xem network</span>
          <span className="aac-tablist-mobile-name">
            {active?.displayName ?? 'Chọn'}
            {active && (
              <span className="aac-tablist-mobile-count">{active.count}</span>
            )}
          </span>
        </span>
        <span
          className="aac-tablist-mobile-chevron material-symbols-outlined"
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      {/* Mobile <480 disclosure panel */}
      <div
        id="aac-tablist-mobile-panel"
        className="aac-tablist-mobile-panel"
        role="tablist"
        aria-label="Affiliate networks"
        aria-orientation="vertical"
        onKeyDown={handlePanelKey}
      >
        <div className="aac-tablist-mobile-panel-header">
          <span>Chọn network · {networks.length}</span>
          <span className="aac-tablist-mobile-panel-header-kbd">↑↓ · Enter</span>
        </div>
        <div className="aac-tablist-mobile-panel-scroll">
          {networks.map((net, i) => (
            <button
              key={net.key}
              ref={(el) => {
                panelRefs.current[i] = el;
              }}
              type="button"
              className="aac-tablist-mobile-item"
              data-net={net.hueSlug}
              role="tab"
              aria-selected={net.key === activeKey}
              tabIndex={net.key === activeKey ? 0 : -1}
              onClick={() => {
                onSelect(net.key);
                setOpen(false);
              }}
            >
              <span className="aac-tab-icon" data-net={net.hueSlug}>
                {net.iconInitials}
              </span>
              <span className="aac-tablist-mobile-item-name">{net.displayName}</span>
              <span className="aac-tablist-mobile-item-badge">{net.count}</span>
              {net.key === activeKey && (
                <span
                  className="aac-tablist-mobile-item-check material-symbols-outlined"
                  aria-hidden="true"
                >
                  check
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="aac-tab-body" role="tabpanel">
        {children}
      </div>
    </>
  );
}
