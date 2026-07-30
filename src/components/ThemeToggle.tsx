'use client';

import { useEffect, useState } from 'react';
import {
  THEME_DEFAULT,
  THEME_ICONS,
  THEME_LABELS,
  THEME_STORAGE_KEY,
  ThemeName,
  isValidTheme,
  nextTheme,
} from '@/lib/ui/theme';

function applyTheme(name: ThemeName) {
  document.documentElement.setAttribute('data-theme', name);
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeName>(THEME_DEFAULT);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    const initial = isValidTheme(stored) ? stored : THEME_DEFAULT;
    applyTheme(initial);
    setTheme(initial);
    setReady(true);
  }, []);

  const cycle = () => {
    const next = nextTheme(theme);
    applyTheme(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    setTheme(next);
  };

  if (!ready) {
    return <button aria-label="Theme" style={{ width: 32, height: 32 }} />;
  }

  return (
    <button
      onClick={cycle}
      title={`Theme: ${THEME_LABELS[theme]} — click để đổi sang ${THEME_LABELS[nextTheme(theme)]}`}
      aria-label={`Đổi giao diện · hiện tại ${THEME_LABELS[theme]}`}
      style={{
        width: 32,
        height: 32,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid var(--border)',
        background: 'var(--bg)',
        borderRadius: 6,
        cursor: 'pointer',
        fontSize: 16,
        lineHeight: 1,
      }}
    >
      <span aria-hidden>{THEME_ICONS[theme]}</span>
    </button>
  );
}
