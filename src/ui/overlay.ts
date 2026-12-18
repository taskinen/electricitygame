/** Modal dialogs shown over the game. */

import { type Child, h } from './dom';

export interface Overlay {
  el: HTMLElement;
  close(): void;
}

let counter = 0;

/**
 * Show a dialog over `behind`, which is made inert while the dialog is open.
 * `onEscape` is called when the player presses Escape.
 */
export function openOverlay(
  host: HTMLElement,
  behind: HTMLElement,
  title: string,
  content: Child[],
  opts: { onEscape?: () => void; className?: string } = {},
): Overlay {
  const id = `dialog-title-${++counter}`;
  const dialog = h(
    'div',
    {
      class: `dialog ${opts.className ?? ''}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': id,
      tabindex: -1,
    },
    h('h2', { id, class: 'dialog-title' }, title),
    ...content,
  );
  const el = h('div', { class: 'overlay' }, dialog);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && opts.onEscape) {
      e.preventDefault();
      e.stopPropagation();
      opts.onEscape();
    }
  };
  el.addEventListener('keydown', onKey);
  behind.inert = true;
  host.append(el);
  // Focus the main action if there is one, otherwise the dialog itself. The
  // dialog still opens at its top when that action is at the bottom.
  const target = dialog.querySelector<HTMLElement>('.btn-primary') ?? dialog;
  const focus = () => {
    if (!el.isConnected) return;
    target.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  };
  // A dialog opened while its screen is still being built is not in the page yet.
  if (el.isConnected) focus();
  else requestAnimationFrame(focus);
  return {
    el,
    close() {
      behind.inert = false;
      el.remove();
    },
  };
}
