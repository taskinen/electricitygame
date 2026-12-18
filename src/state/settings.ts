/** The live save object, and applying its settings to the page. */

import { resolveLanguage, setLanguage } from '../i18n';
import { loadSave, type SaveData, storeSave } from './save';

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export const save: SaveData = loadSave(storage());

export function persist(): void {
  storeSave(storage(), save);
}

/** Replace the progress with a fresh one, keeping the settings. */
export function resetProgress(): void {
  save.levels = {};
  save.endless = null;
  save.briefed = [];
  persist();
}

const THEME_COLORS = { light: '#edf0f3', dark: '#0d1218' } as const;

export function effectiveTheme(): 'light' | 'dark' {
  const t = save.settings.theme;
  if (t !== 'auto') return t;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(): void {
  const root = document.documentElement;
  if (save.settings.theme === 'auto') delete root.dataset.theme;
  else root.dataset.theme = save.settings.theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[effectiveTheme()]);
  // Canvas charts read their colours from CSS and listen for this to redraw.
  window.dispatchEvent(new Event('themechange'));
}

export function applyLanguage(): void {
  setLanguage(resolveLanguage(save.settings.language, navigator.languages, navigator.language));
}

/** Keep the page in step when the device switches between light and dark. */
export function onDeviceThemeChange(): void {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
}
