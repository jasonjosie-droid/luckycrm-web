'use client';

// K-MONEY-HF-δ-2 · Analytics Hub v8 · sticky right anchor rail
// Canonical line 36-49: dots on right with hover pill showing label (Geist Mono).
// Keyboard shortcuts 1–8 jump to section · j/k next/prev.

import { useEffect } from 'react';
import type { AhubVariant } from './AnalyticsHubShell';

export type AnchorRailItem = {
  id: 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8';
  label: string;
};

export type AnchorRailProps = {
  variant: AhubVariant;
  items?: readonly AnchorRailItem[];
};

const DEFAULT_ITEMS: readonly AnchorRailItem[] = [
  { id: 's1', label: 'Header · S1' },
  { id: 's2', label: 'Kết luận · S2' },
  { id: 's3', label: 'Phân rã Δ · S3' },
  { id: 's4', label: 'Quy trách nhiệm · S4' },
  { id: 's5', label: 'Vị thế dòng tiền · S5' },
  { id: 's6', label: 'Xếp hạng · S6' },
  { id: 's7', label: 'Cảnh báo · S7' },
  { id: 's8', label: 'Hỏi AI · S8' },
];

export function AnchorRail(props: AnchorRailProps) {
  const items = props.items && props.items.length ? props.items : DEFAULT_ITEMS;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const idx = ['1', '2', '3', '4', '5', '6', '7', '8'].indexOf(e.key);
      if (idx >= 0 && idx < items.length) {
        const el = document.getElementById(items[idx].id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          e.preventDefault();
        }
      } else if (e.key === 'j' || e.key === 'k') {
        const dir = e.key === 'j' ? 1 : -1;
        const active = items.findIndex((it) => {
          const el = document.getElementById(it.id);
          if (!el) return false;
          const r = el.getBoundingClientRect();
          return r.top >= -50 && r.top <= window.innerHeight / 2;
        });
        const nextIdx = Math.min(items.length - 1, Math.max(0, active + dir));
        const el = document.getElementById(items[nextIdx].id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items]);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className="ahub-anchor-rail" aria-label="Điều hướng phần" data-noprint="1">
      <ul className="ahub-anchor-rail-list">
        {items.map((it, i) => (
          <li key={it.id} className="ahub-anchor-rail-item">
            <span className="ahub-anchor-rail-label">{it.label}</span>
            <button
              type="button"
              className="ahub-anchor-rail-dot"
              onClick={() => scrollTo(it.id)}
              title={`${it.label} (phím ${i + 1})`}
              aria-label={`${it.label} (phím ${i + 1})`}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
