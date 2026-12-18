/**
 * Offline support. The service worker caches the built files, so the game
 * works without a connection after the first visit. A new version is only
 * offered on the title screen, never in the middle of a level.
 */

import { registerSW } from 'virtual:pwa-register';

let updateReady = false;
let offlineReady = false;
let reload: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function changed(): void {
  for (const fn of listeners) fn();
}

export function startOffline(): void {
  reload = registerSW({
    onNeedRefresh() {
      updateReady = true;
      changed();
    },
    onOfflineReady() {
      offlineReady = true;
      changed();
    },
  });
}

export function offlineState(): { updateReady: boolean; offlineReady: boolean } {
  return { updateReady, offlineReady };
}

/** Listen for changes; returns a function that stops listening. */
export function onOfflineChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Switch to the new version and reload the page. */
export function applyUpdate(): void {
  void reload?.(true);
}
