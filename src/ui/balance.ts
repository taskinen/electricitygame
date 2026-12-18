/** Production against consumption as two bars on a shared scale. */

import { num, t } from '../i18n';
import type { Game } from '../sim/engine';
import type { GameState } from '../sim/types';
import { h, setText, toggleClass } from './dom';
import { icon } from './icons';

/**
 * Sources in the order they are stacked in the production bar and the charts.
 * The order keeps neighbouring colours distinguishable; see tokens.css.
 */
export const SOURCE_ORDER = [
  'nuclear',
  'biomass',
  'coal',
  'hydro',
  'gas',
  'wind',
  'solar',
  'battery',
  'import',
] as const;

export interface Balance {
  el: HTMLElement;
  update(state: GameState): void;
}

function segment(className: string): HTMLElement {
  return h('div', { class: `seg ${className}` });
}

function setWidth(el: HTMLElement, pct: number): void {
  const w = `${Math.max(0, pct).toFixed(1)}%`;
  if (el.style.width !== w) el.style.width = w;
}

export function createBalance(game: Game): Balance {
  const prodSegs = new Map<string, HTMLElement>();
  const prodTrack = h('div', { class: 'bal-track' });
  for (const src of SOURCE_ORDER) {
    const seg = segment(`src-${src}`);
    prodSegs.set(src, seg);
    prodTrack.append(seg);
  }
  const prodMarker = h('div', { class: 'bal-marker' });
  prodTrack.append(prodMarker);

  const town = segment('use-town');
  const flex = segment('use-flex');
  const charge = segment('use-charge');
  const exported = segment('use-export');
  const unserved = segment('use-unserved');
  const useTrack = h('div', { class: 'bal-track' }, town, flex, charge, exported, unserved);

  const prodNum = h('span', { class: 'bal-num' });
  const useNum = h('span', { class: 'bal-num' });
  const note = h('p', { class: 'bal-note' });
  const shedText = h('span', {});
  const shed = h('p', { class: 'bal-shed', hidden: true }, icon('warning', { size: 16 }), shedText);

  const el = h(
    'div',
    { class: 'balance' },
    h(
      'div',
      { class: 'bal-row' },
      h('span', { class: 'bal-label' }, t('hud.production')),
      prodTrack,
      prodNum,
    ),
    h(
      'div',
      { class: 'bal-row' },
      h('span', { class: 'bal-label' }, t('hud.consumption')),
      useTrack,
      useNum,
    ),
    note,
    shed,
  );

  // A scale that fits the whole level, so the bars do not rescale while playing.
  let scale = 1;
  const horizon = Number.isFinite(game.level.hours) ? game.level.hours : 24;
  for (const p of game.forecast(horizon, 60)) scale = Math.max(scale, p.demand);
  scale *= 1.25;

  return {
    el,
    update(state) {
      scale = Math.max(scale, state.supply * 1.05, state.load * 1.05, state.demand * 1.05);
      const pct = (mw: number) => (100 * mw) / scale;

      const mix: Record<string, number> = {};
      for (const p of state.plants) mix[p.spec.kind] = (mix[p.spec.kind] ?? 0) + p.output;
      const battery = state.battery?.flow ?? 0;
      const cable = state.cable?.flow ?? 0;
      mix.battery = Math.max(0, battery);
      mix.import = Math.max(0, cable);
      for (const [src, seg] of prodSegs) setWidth(seg, pct(mix[src] ?? 0));
      prodMarker.style.left = `${Math.min(100, pct(state.load)).toFixed(1)}%`;

      const controllable = (state.ev?.load ?? 0) + (state.boiler?.load ?? 0);
      setWidth(town, pct(state.served - controllable - state.shortfall));
      setWidth(flex, pct(controllable));
      setWidth(charge, pct(Math.max(0, -battery)));
      setWidth(exported, pct(Math.max(0, -cable)));
      // Disconnected customers, and what the connected ones go without.
      const lost = state.demand - state.served + state.shortfall;
      setWidth(unserved, pct(lost));

      setText(prodNum, t('units.mw', { v: num(state.supply) }));
      setText(useNum, t('units.mw', { v: num(state.load) }));

      const diff = state.imbalance;
      const tolerance = Math.max(0.5, state.served * 0.03);
      const key =
        Math.abs(diff) <= tolerance
          ? 'hud.balance.ok'
          : diff < 0
            ? 'hud.balance.short'
            : 'hud.balance.surplus';
      setText(note, t(key, { mw: num(Math.abs(diff)) }));
      note.dataset.state = key === 'hud.balance.ok' ? 'ok' : diff < 0 ? 'short' : 'surplus';

      const isShed = lost > 0.5;
      toggleClass(el, 'has-shed', isShed);
      shed.hidden = !isShed;
      if (isShed) setText(shedText, t('hud.disconnected', { mw: num(lost) }));
    },
  };
}
