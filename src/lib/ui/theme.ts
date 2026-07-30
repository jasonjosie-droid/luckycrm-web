// Theme system — additive layer. Chốt 2026-07-30.
// Only NEW UI (starts with Fund UI) uses these tokens via var(--th-*).
// Existing pages keep --bg/--surface/--ink; theme toggle does NOT affect them.
// Full palette hex defined in globals.css under :root / html[data-theme="X"].

export const THEME_NAMES = ['solar', 'paper'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const THEME_DEFAULT: ThemeName = 'solar';

export const THEME_LABELS: Record<ThemeName, string> = {
  solar: 'Solar Warm',
  paper: 'Focus Paper',
};

export const THEME_ICONS: Record<ThemeName, string> = {
  solar: '🌾',
  paper: '⚪',
};

export const THEME_STORAGE_KEY = 'lkcrm-theme';

export function isValidTheme(v: unknown): v is ThemeName {
  return typeof v === 'string' && (THEME_NAMES as readonly string[]).includes(v);
}

export function nextTheme(current: ThemeName): ThemeName {
  const i = THEME_NAMES.indexOf(current);
  return THEME_NAMES[(i + 1) % THEME_NAMES.length];
}
