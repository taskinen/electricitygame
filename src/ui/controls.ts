/** The control cards: one per plant, plus battery, cable, boiler, car charging and demand response. */

import { duration, lowerFirst, num, t } from '../i18n';
import type { Game } from '../sim/engine';
import { KIND } from '../sim/plants';
import type { EvMode, GameState, PlantState } from '../sim/types';
import { type Child, h, setText, toggleClass } from './dom';
import { type IconName, icon } from './icons';
import { KIND_ICON, plantName } from './names';
import { segmented } from './widgets';

export interface Controls {
  el: HTMLElement;
  update(state: GameState): void;
}

interface Card {
  el: HTMLElement;
  update(state: GameState): void;
}

/**
 * A range input whose track also shows a measured value: the thumb is what
 * the player asks for, the fill is what is happening.
 */
interface Slider {
  input: HTMLInputElement;
  /** Show the measured value and an optional mark, in the slider's own units. */
  show(fillFrom: number, fillTo: number, mark?: number): void;
  /** Move the thumb to follow the state, unless the player is holding it. */
  follow(value: number): void;
}

function slider(opts: {
  min: number;
  max: number;
  value: number;
  label: string;
  oninput: (value: number) => number | undefined;
}): Slider {
  let held = false;
  const input = h('input', {
    type: 'range',
    class: 'slider',
    min: opts.min,
    max: opts.max,
    step: 1,
    value: opts.value,
    'aria-label': opts.label,
    oninput: () => {
      // The handler may return a corrected value, for example a minimum load.
      const fixed = opts.oninput(Number(input.value));
      if (fixed !== undefined && fixed !== Number(input.value)) input.value = String(fixed);
    },
    onpointerdown: () => {
      held = true;
    },
  });
  const release = () => {
    held = false;
  };
  input.addEventListener('pointerup', release);
  input.addEventListener('pointercancel', release);
  input.addEventListener('blur', release);

  const span = opts.max - opts.min;
  // Fractions of the thumb's travel; the stylesheet turns them into positions.
  const pos = (v: number) => Math.min(1, Math.max(0, (v - opts.min) / span)).toFixed(3);
  const set = (name: string, value: string) => {
    if (input.style.getPropertyValue(name) !== value) input.style.setProperty(name, value);
  };
  return {
    input,
    show(fillFrom, fillTo, mark) {
      set('--from', pos(Math.min(fillFrom, fillTo)));
      set('--to', pos(Math.max(fillFrom, fillTo)));
      set('--mark', mark === undefined ? '-1' : pos(mark));
    },
    follow(value) {
      const text = String(Math.round(value));
      if (!held && input.value !== text) input.value = text;
    },
  };
}

function switchButton(labelOn: string, labelOff: string, onchange: (on: boolean) => void) {
  const el = h(
    'button',
    {
      type: 'button',
      class: 'switch',
      role: 'switch',
      'aria-checked': 'false',
      onclick: () => onchange(el.getAttribute('aria-checked') !== 'true'),
    },
    h('span', { class: 'switch-knob' }),
  );
  return {
    el,
    set(on: boolean) {
      const text = String(on);
      if (el.getAttribute('aria-checked') !== text) {
        el.setAttribute('aria-checked', text);
        el.setAttribute('aria-label', on ? labelOff : labelOn);
        el.title = on ? labelOff : labelOn;
      }
    },
  };
}

function shell(
  kind: string,
  iconName: IconName,
  title: string,
): {
  el: HTMLElement;
  status: HTMLElement;
  value: HTMLElement;
  head: HTMLElement;
  body: HTMLElement;
  foot: HTMLElement;
} {
  const status = h('p', { class: 'card-status' });
  const value = h('div', { class: 'card-value' });
  const head = h(
    'div',
    { class: 'card-head' },
    h('span', { class: 'card-icon' }, icon(iconName, { size: 22 })),
    h('div', { class: 'card-title' }, h('h3', {}, title), status),
    value,
  );
  const body = h('div', { class: 'card-body' });
  const foot = h('p', { class: 'card-foot' });
  const el = h('article', { class: `card kind-${kind}` }, head, body, foot);
  return { el, status, value, head, body, foot };
}

function facts(...parts: Child[]): (Node | string)[] {
  const out: (Node | string)[] = [];
  for (const p of parts) {
    if (p === null || p === undefined || p === false) continue;
    if (out.length) out.push(' · ');
    out.push(p instanceof Node ? p : String(p));
  }
  return out;
}

function plantCard(game: Game, plant: PlantState, onAction: () => void): Card {
  const level = game.level;
  const spec = plant.spec;
  const k = KIND[spec.kind];
  const name = plantName(level, spec.id);
  const inline = lowerFirst(name);
  const cap = spec.capacity;
  const weather = k.dispatch === 'weather';
  const c = shell(spec.kind, KIND_ICON[spec.kind], name);

  const minPct = Math.round(k.minLoad * 100);
  const sl = slider({
    min: 0,
    max: 100,
    value: Math.round(plant.target * 100),
    label: t(weather ? 'card.limit' : 'card.target', { name: inline }),
    oninput: (v) => {
      const fixed = Math.max(v, minPct);
      game.command({ type: 'plantTarget', id: spec.id, value: fixed / 100 });
      return fixed;
    },
  });
  c.body.append(sl.input);

  const power = k.switchable
    ? switchButton(
        t('card.switchOn', { name: inline }),
        t('card.switchOff', { name: inline }),
        (on) => {
          game.command({ type: 'plantPower', id: spec.id, on });
          onAction();
        },
      )
    : null;
  if (power) c.head.append(power.el);

  const extra = h('span', {});
  c.foot.append(
    ...facts(
      extra,
      level.features.money ? t('card.cost', { cost: num(k.cost) }) : null,
      level.features.co2 && k.co2 > 0 ? t('card.co2', { co2: num(k.co2, 2) }) : null,
    ),
  );

  return {
    el: c.el,
    update() {
      const p = plant;
      const outPct = (100 * p.output) / cap;
      setText(c.value, t('card.of', { now: num(p.output), max: num(cap) }));
      power?.set(p.wantOn);
      sl.follow(p.target * 100);
      sl.input.disabled = p.status === 'tripped' || p.status === 'failed';

      let statusText: string;
      let mark: number | undefined;
      if (p.status === 'tripped') {
        statusText = t('status.tripped', { time: duration(p.lockLeft) });
      } else if (p.status === 'failed') {
        statusText = t('status.failed', { time: duration(p.lockLeft) });
      } else if (weather) {
        mark = (100 * p.available) / cap;
        if (p.stormStop) statusText = t('status.storm');
        else if (p.available < cap * 0.01) {
          statusText = t(spec.kind === 'wind' ? 'status.noWind' : 'status.noSun');
        } else if (p.output < p.available - 0.5) statusText = t('status.limited');
        else statusText = t('status.on');
        setText(extra, t('card.available', { mw: num(p.available) }));
      } else if (k.dispatch === 'hydro') {
        const fill = spec.reservoir ? (100 * p.reservoir) / spec.reservoir : 0;
        statusText = fill < 0.5 ? t('status.empty') : t('status.on');
        setText(extra, t('card.reservoir', { pct: num(fill) }));
        toggleClass(c.el, 'low', fill < 15);
      } else {
        mark = minPct;
        if (p.status === 'off') statusText = t('status.off');
        else if (p.status === 'starting') {
          statusText = t('status.starting', { time: duration(p.startLeft) });
        } else if (p.status === 'stopping') statusText = t('status.stopping');
        else {
          const goal = Math.max(p.target, k.minLoad) * cap;
          if (p.output < goal - cap * 0.01) statusText = t('status.rampUp');
          else if (p.output > goal + cap * 0.01) statusText = t('status.rampDown');
          else statusText = t('status.on');
        }
        setText(extra, t('units.mw', { v: num(Math.max(p.target, k.minLoad) * cap) }));
      }
      setText(c.status, statusText);
      sl.show(0, outPct, mark);
      c.el.dataset.status = p.stormStop ? 'tripped' : p.status;
    },
  };
}

function batteryCard(game: Game, onAction: () => void): Card | null {
  const b = game.state.battery;
  if (!b) return null;
  const c = shell('battery', 'battery', t('battery.name'));
  const sl = slider({
    min: -100,
    max: 100,
    value: 0,
    label: t('battery.slider'),
    oninput: (v) => {
      // A small dead zone makes it easy to stop at zero.
      const fixed = Math.abs(v) < 4 ? 0 : v;
      game.command({ type: 'battery', value: fixed / 100 });
      return fixed;
    },
  });
  const level = h('div', { class: 'level-bar' }, h('div', { class: 'level-fill' }));
  const fill = level.firstElementChild as HTMLElement;
  const ends = h(
    'div',
    { class: 'slider-ends' },
    h('span', {}, t('battery.charge')),
    h('span', {}, t('battery.discharge')),
  );
  c.body.append(sl.input, ends, level);

  const auto = b.spec.auto
    ? switchButton(t('battery.auto'), t('battery.auto'), (on) => {
        game.command({ type: 'batteryAuto', on });
        onAction();
      })
    : null;
  if (auto) {
    // The switch has its own row: the head is too narrow for it on a phone.
    c.body.append(h('label', { class: 'switch-row' }, h('span', {}, t('battery.auto')), auto.el));
  }

  return {
    el: c.el,
    update(state) {
      const bat = state.battery;
      if (!bat) return;
      const pct = (100 * bat.energy) / bat.spec.energy;
      const flowPct = (100 * bat.flow) / bat.spec.power;
      const mw = num(Math.abs(bat.flow));
      let text: string;
      if (bat.flow > 0.5) text = t('battery.discharging', { mw });
      else if (bat.flow < -0.5) text = t('battery.charging', { mw });
      else if (pct < 1) text = t('battery.empty');
      else if (pct > 99) text = t('battery.full');
      else text = t('battery.idle');
      setText(c.status, text);
      setText(c.value, t('battery.level', { pct: num(pct) }));
      setText(
        c.foot,
        `${num(bat.energy)} / ${num(bat.spec.energy)} MWh · ${num(bat.spec.power)} MW`,
      );
      fill.style.width = `${pct.toFixed(1)}%`;
      sl.show(0, flowPct);
      sl.follow(bat.auto ? flowPct : bat.target * 100);
      sl.input.disabled = bat.auto;
      auto?.set(bat.auto);
      toggleClass(c.el, 'low', pct < 10);
    },
  };
}

function cableCard(game: Game): Card | null {
  const cable = game.state.cable;
  if (!cable) return null;
  const c = shell('import', 'cable', t('cable.name'));
  const sl = slider({
    min: -100,
    max: 100,
    value: 0,
    label: t('cable.slider'),
    oninput: (v) => {
      const fixed = Math.abs(v) < 4 ? 0 : v;
      game.command({ type: 'cable', value: fixed / 100 });
      return fixed;
    },
  });
  c.body.append(
    sl.input,
    h(
      'div',
      { class: 'slider-ends' },
      h('span', {}, t('cable.export')),
      h('span', {}, t('cable.import')),
    ),
  );
  return {
    el: c.el,
    update(state) {
      const cb = state.cable;
      if (!cb) return;
      const mw = num(Math.abs(cb.flow));
      let text: string;
      if (cb.faultLeft > 0) text = t('cable.fault', { time: duration(cb.faultLeft) });
      else if (cb.flow > 0.5) text = t('cable.importing', { mw });
      else if (cb.flow < -0.5) text = t('cable.exporting', { mw });
      else text = t('cable.idle');
      setText(c.status, text);
      setText(c.value, t('cable.price', { price: num(state.price) }));
      setText(c.foot, `±${num(cb.spec.capacity)} MW`);
      sl.show(0, (100 * cb.flow) / cb.spec.capacity);
      sl.follow(cb.target * 100);
      sl.input.disabled = cb.faultLeft > 0;
      c.el.dataset.status = cb.faultLeft > 0 ? 'failed' : 'on';
    },
  };
}

function boilerCard(game: Game): Card | null {
  const boiler = game.state.boiler;
  if (!boiler) return null;
  const c = shell('boiler', 'boiler', t('boiler.name'));
  const sl = slider({
    min: 0,
    max: 100,
    value: 0,
    label: t('boiler.slider'),
    oninput: (v) => {
      game.command({ type: 'boiler', value: v / 100 });
      return undefined;
    },
  });
  c.body.append(sl.input);
  return {
    el: c.el,
    update(state) {
      const bo = state.boiler;
      if (!bo) return;
      setText(c.status, bo.load > 0.5 ? t('boiler.load', { mw: num(bo.load) }) : t('boiler.idle'));
      setText(c.value, t('card.of', { now: num(bo.load), max: num(bo.spec.capacity) }));
      sl.show(0, (100 * bo.load) / bo.spec.capacity);
      sl.follow(bo.target * 100);
    },
  };
}

function evCard(game: Game, onAction: () => void): Card | null {
  const ev = game.state.ev;
  if (!ev) return null;
  const c = shell('ev', 'car', t('ev.name'));
  let shown: EvMode | null = null;
  const holder = h('div', {});
  c.body.append(holder);
  const draw = (mode: EvMode) => {
    shown = mode;
    holder.replaceChildren(
      segmented<EvMode>(
        t('ev.name'),
        [
          { value: 'pause', label: t('ev.pause') },
          { value: 'slow', label: t('ev.slow') },
          { value: 'full', label: t('ev.full') },
        ],
        mode,
        (value) => {
          shown = value;
          game.command({ type: 'ev', mode: value });
          onAction();
        },
      ),
    );
  };
  draw(ev.mode);
  return {
    el: c.el,
    update(state) {
      const e = state.ev;
      if (!e) return;
      if (e.mode !== shown) draw(e.mode);
      let text: string;
      if (!e.plugged) text = t('ev.away');
      else if (e.need <= 0.05) text = t('ev.done');
      else text = t('ev.need', { mwh: num(e.need) });
      setText(c.status, text);
      setText(c.value, t('units.mw', { v: num(e.load) }));
      toggleClass(c.el, 'idle', !e.plugged || e.need <= 0.05);
    },
  };
}

function demandResponseCard(game: Game, onAction: () => void): Card | null {
  const dr = game.state.demandResponse;
  if (!dr) return null;
  const c = shell('dr', 'factory', t('dr.name'));
  const label = h('span', {});
  const btn = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-plain btn-wide',
      onclick: () => {
        game.command({ type: 'demandResponse', on: !game.state.demandResponse?.active });
        onAction();
      },
    },
    label,
  );
  c.body.append(btn);
  return {
    el: c.el,
    update(state) {
      const d = state.demandResponse;
      if (!d) return;
      const cut = d.spec.cut * state.growth;
      if (d.active) {
        setText(c.status, t('dr.active', { mw: num(d.cut), time: duration(d.activeLeft) }));
        setText(label, t('dr.stop'));
      } else if (d.cooldownLeft > 0) {
        setText(c.status, t('dr.cooldown', { time: duration(d.cooldownLeft) }));
        setText(label, t('dr.ask', { mw: num(cut) }));
      } else {
        setText(c.status, t('dr.ready', { time: duration(d.spec.maxMinutes) }));
        setText(label, t('dr.ask', { mw: num(cut) }));
      }
      btn.disabled = !d.active && d.cooldownLeft > 0;
      setText(c.value, d.active ? `-${t('units.mw', { v: num(d.cut) })}` : '');
      c.el.dataset.status = d.active ? 'active' : 'on';
    },
  };
}

/** Plants are listed slowest first: the ones to think about earliest come first. */
const KIND_ORDER = ['nuclear', 'coal', 'biomass', 'hydro', 'gas', 'wind', 'solar'];

export function createControls(game: Game, onAction: () => void): Controls {
  const cards: Card[] = [];
  const plants = [...game.state.plants].sort(
    (a, b) => KIND_ORDER.indexOf(a.spec.kind) - KIND_ORDER.indexOf(b.spec.kind),
  );
  for (const p of plants) cards.push(plantCard(game, p, onAction));
  for (const card of [
    batteryCard(game, onAction),
    cableCard(game),
    boilerCard(game),
    evCard(game, onAction),
    demandResponseCard(game, onAction),
  ]) {
    if (card) cards.push(card);
  }
  const el = h('section', { class: 'cards', 'aria-label': t('hud.controls') });
  for (const card of cards) el.append(card.el);
  return {
    el,
    update(state) {
      for (const card of cards) card.update(state);
    },
  };
}
