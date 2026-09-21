'use client';

// K-MONEY-HF-δ-2 · Analytics Hub v8 · sticky right anchor rail + narrow-mode hamburger
// Canonical line 37-48 (rail): dots on right (8px idle · 10px active · violet active),
//   hover chip with label (Geist Mono) conditionally rendered on hover only.
// Canonical line 50-66 (hamburger): FAB bottom-right at ≤900px opens popover of the 8 items.
// Canonical line 736-760: goTo(i) = top + scrollY − 84 · scroll listener activeIdx = last
//   section with top <= 140 · keys 1–8 jump · j/k next/prev from activeIdx · skip when
//   target is INPUT/TEXTAREA/SELECT/contentEditable · matchMedia('(max-width: 900px)').

import { useEffect, useRef, useState } from 'react';
import { MSIcon } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type AnchorRailItem = {
  id: 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8';
  label: string;
};

export type AnchorRailProps = {
  variant: AhubVariant;
  items?: readonly AnchorRailItem[];
};

// Canonical line 909 RAIL array · verbatim.
const DEFAULT_ITEMS: readonly AnchorRailItem[] = [
  { id: 's1', label: 'Header · Kỳ & quy ước' },
  { id: 's2', label: 'Kết luận' },
  { id: 's3', label: 'Phân rã biến động' },
  { id: 's4', label: 'Winner & Loser' },
  { id: 's5', label: 'Vị thế tiền mặt' },
  { id: 's6', label: 'Xếp hạng nhiều chiều' },
  { id: 's7', label: 'Cảnh báo' },
  { id: 's8', label: 'Trợ lý AI' },
];

const STICKY_OFFSET_PX = 84;      // canonical line 738 · sticky S1 min-height 72 + 12
const ACTIVE_TOP_PX = 140;        // canonical line 745
const NARROW_QUERY = '(max-width: 900px)'; // canonical line 754

// Canonical line 737-738.
function goTo(items: readonly AnchorRailItem[], i: number) {
  const it = items[i];
  if (!it) return;
  const el = document.getElementById(it.id);
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - STICKY_OFFSET_PX;
  window.scrollTo({ top: y, behavior: 'smooth' });
}

export function AnchorRail(props: AnchorRailProps) {
  const items = props.items && props.items.length ? props.items : DEFAULT_ITEMS;
  const [activeIdx, setActiveIdx] = useState(1); // δ.12.7 · canonical line 561 initial activeIdx:1 (S2) · avoids hydration flash of dot 0
  const [hoverIdx, setHoverIdx] = useState(-1);
  const [narrow, setNarrow] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const activeRef = useRef(1);
  activeRef.current = activeIdx;

  // Canonical line 744-747 · scroll listener · last section whose top <= 140.
  useEffect(() => {
    function onScroll() {
      let idx = 0;
      for (let i = 0; i < items.length; i++) {
        const el = document.getElementById(items[i].id);
        if (el && el.getBoundingClientRect().top <= ACTIVE_TOP_PX) idx = i;
      }
      if (idx !== activeRef.current) setActiveIdx(idx);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [items]);

  // Canonical line 748-753 · keyboard 1–8 · j/k from activeIdx.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const idx = ['1', '2', '3', '4', '5', '6', '7', '8'].indexOf(e.key);
      if (idx >= 0 && idx < items.length) {
        goTo(items, idx);
      } else if (e.key === 'j' || e.key === 'k') {
        const active = activeRef.current;
        const nextIdx = e.key === 'j'
          ? Math.min(items.length - 1, active + 1)
          : Math.max(0, active - 1);
        goTo(items, nextIdx);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items]);

  // Canonical line 754-756 · narrow = matchMedia('(max-width: 900px)').
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const onMq = () => setNarrow(mq.matches);
    onMq();
    mq.addEventListener('change', onMq);
    return () => mq.removeEventListener('change', onMq);
  }, []);

  // Canonical line 736 · jump = goTo + close menu.
  const jump = (i: number) => {
    goTo(items, i);
    setMenuOpen(false);
  };

  if (narrow) {
    // Canonical line 50-66 · hamburger FAB + popover.
    return (
      <div className="ahub-fab-wrap" data-noprint="1">
        {menuOpen ? (
          <div className="ahub-fab-menu">
            {items.map((it, i) => (
              <button
                key={it.id}
                type="button"
                className="ahub-fab-menu-item"
                data-idx={i}
                onClick={() => jump(i)}
              >
                <span className="ahub-fab-menu-prefix">S{i + 1}</span>
                <span>{it.label}</span>
              </button>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="ahub-fab"
          aria-label="Các phần"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((s) => !s)}
        >
          <MSIcon name="menu" size={22} />
        </button>
      </div>
    );
  }

  // Canonical line 38-48 · rail.
  return (
    <nav className="ahub-anchor-rail" aria-label="Điều hướng phần" data-noprint="1">
      {items.map((it, i) => (
        <button
          key={it.id}
          type="button"
          className="ahub-anchor-rail-item"
          data-idx={i}
          title={it.label}
          onClick={() => jump(i)}
          onMouseEnter={() => setHoverIdx(i)}
          onMouseLeave={() => setHoverIdx(-1)}
        >
          {hoverIdx === i ? <span className="ahub-anchor-rail-label">{it.label}</span> : null}
          <span className="ahub-anchor-rail-dot" data-active={i === activeIdx ? 'true' : 'false'} />
        </button>
      ))}
    </nav>
  );
}
