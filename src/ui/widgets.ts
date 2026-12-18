/** Small reusable pieces of interface. */

import { type Key, t } from '../i18n';
import type { App } from './app';
import { type Child, h } from './dom';
import { type IconName, icon } from './icons';

export function button(
  label: string,
  onclick: () => void,
  opts: { icon?: IconName; kind?: 'primary' | 'plain' | 'danger'; disabled?: boolean } = {},
): HTMLButtonElement {
  return h(
    'button',
    {
      type: 'button',
      class: `btn btn-${opts.kind ?? 'plain'}`,
      disabled: opts.disabled ?? false,
      onclick,
    },
    opts.icon ? icon(opts.icon) : null,
    h('span', {}, label),
  );
}

/** A button that shows only an icon; the label is for screen readers and the tooltip. */
export function iconButton(name: IconName, label: string, onclick: () => void): HTMLButtonElement {
  return h(
    'button',
    { type: 'button', class: 'btn btn-icon', 'aria-label': label, title: label, onclick },
    icon(name),
  );
}

/** Up to three stars; earned ones are filled. */
export function stars(earned: number, size = 18): HTMLElement {
  const row = h('span', {
    class: 'stars',
    role: 'img',
    'aria-label': t('levels.stars', { n: earned }),
  });
  for (let i = 0; i < 3; i++) {
    const star = icon('star', { size, filled: i < earned });
    star.classList.add(i < earned ? 'star-on' : 'star-off');
    row.append(star);
  }
  return row;
}

/** Page header with a back button. */
export function header(app: App, title: string, backRoute: string): HTMLElement {
  return h(
    'header',
    { class: 'page-header' },
    h(
      'button',
      {
        type: 'button',
        class: 'btn btn-icon',
        'aria-label': t('common.back'),
        title: t('common.back'),
        onclick: () => app.go(backRoute),
      },
      icon('back'),
    ),
    h('h1', {}, title),
  );
}

/** A set of mutually exclusive choices shown as joined buttons. */
export function segmented<T extends string>(
  label: string,
  options: readonly { value: T; label: string }[],
  current: T,
  onchange: (value: T) => void,
): HTMLElement {
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
  const buttons: HTMLButtonElement[] = [];
  const select = (value: T) => {
    for (const b of buttons) {
      const on = b.dataset.value === value;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
  };
  options.forEach((opt, index) => {
    const b = h(
      'button',
      {
        type: 'button',
        role: 'radio',
        class: 'segment',
        'data-value': opt.value,
        onclick: () => {
          select(opt.value);
          onchange(opt.value);
        },
        onkeydown: (e: KeyboardEvent) => {
          const step =
            e.key === 'ArrowRight' || e.key === 'ArrowDown'
              ? 1
              : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                ? -1
                : 0;
          if (!step) return;
          e.preventDefault();
          const next = buttons[(index + step + buttons.length) % buttons.length];
          next?.focus();
          next?.click();
        },
      },
      opt.label,
    );
    buttons.push(b);
    group.append(b);
  });
  select(current);
  return group;
}

export function section(titleKey: Key, ...children: Child[]): HTMLElement {
  return h('section', { class: 'panel' }, h('h2', {}, t(titleKey)), ...children);
}
