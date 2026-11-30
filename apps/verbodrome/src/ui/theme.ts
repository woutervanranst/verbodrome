import type { Theme } from '../storage/store';

/** Light, dark, or what the device is set to: the stylesheet reads `data-theme` on the root, and its absence as "system". */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme; else root.dataset.theme = theme;
}
