/** The news line: the latest event, announced to screen readers as it changes. */

import { capitalize, clock, tr } from '../i18n';
import type { GameState, LevelDef, NewsItem } from '../sim/types';
import { h } from './dom';
import { type IconName, icon } from './icons';
import { plantNameInline } from './names';

const TONE_ICON: Record<NewsItem['tone'], IconName> = {
  info: 'info',
  warn: 'warning',
  bad: 'warning',
  good: 'check',
};

/** Seconds of real time a news item stays highlighted. */
const FRESH_MS = 6000;

export interface Ticker {
  el: HTMLElement;
  update(state: GameState): void;
}

export function newsText(level: LevelDef, item: NewsItem): string {
  const params: Record<string, string | number> = { ...item.params };
  if (typeof params.plant === 'string' && params.plant) {
    const name = plantNameInline(level, params.plant);
    params.plant = name;
    params.Plant = capitalize(name);
  }
  return tr(item.key, params);
}

export function createTicker(level: LevelDef, onNews: (item: NewsItem) => void): Ticker {
  const el = h('div', { class: 'ticker', role: 'status', 'aria-live': 'polite' });
  let shown: NewsItem | null = null;
  let shownAt = 0;

  return {
    el,
    update(state) {
      const latest = state.news[state.news.length - 1] ?? null;
      if (latest && latest !== shown) {
        shown = latest;
        shownAt = performance.now();
        const start = state.time.minuteOfDay - (state.t - latest.t);
        el.replaceChildren(
          icon(TONE_ICON[latest.tone], { size: 16 }),
          h('span', { class: 'ticker-time' }, clock(((start % 1440) + 1440) % 1440)),
          h('span', { class: 'ticker-text' }, newsText(level, latest)),
        );
        el.dataset.tone = latest.tone;
        el.classList.add('fresh');
        onNews(latest);
      } else if (shown && performance.now() - shownAt > FRESH_MS) {
        el.classList.remove('fresh');
      }
    },
  };
}
