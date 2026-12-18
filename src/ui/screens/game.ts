/** The game screen: owns one Game, runs the clock and wires the panels together. */

import { sound } from '../../audio/sound';
import { clock, dateLabel, moneyShort, num, t, tr } from '../../i18n';
import { ENDLESS, LEVELS } from '../../levels';
import { Game } from '../../sim/engine';
import { profit } from '../../sim/scoring';
import type { GameState, LevelDef } from '../../sim/types';
import { recordEndless, recordLevel } from '../../state/save';
import { persist, save } from '../../state/settings';
import type { App, Screen } from '../app';
import { createBalance } from '../balance';
import { createControls } from '../controls';
import { h, setText, toggleClass } from '../dom';
import { createForecast } from '../forecast';
import { createGauge } from '../gauge';
import { goalText } from '../goals';
import { type IconName, icon } from '../icons';
import { type Overlay, openOverlay } from '../overlay';
import { openReport } from '../report';
import { createScene } from '../scene';
import { createTicker } from '../ticker';
import { button, iconButton } from '../widgets';
import { tipItem } from './help';

/** Real milliseconds per game minute at normal speed: one game day in 150 seconds. */
const MS_PER_GAME_MINUTE = 150_000 / 1440;
const SPEEDS = [1, 2, 4] as const;
/** Game minutes between forecast redraws. */
const FORECAST_EVERY = 15;
/** Most simulation steps in one frame; beyond this the game slows down instead of freezing. */
const MAX_STEPS_PER_FRAME = 60;

function weatherIcon(state: GameState): IconName {
  const w = state.weather;
  if (w.precip > 0.15) return w.snow ? 'snow' : 'rain';
  if (w.cloud > 0.6) return 'cloud';
  return w.daylight > 0.5 ? 'sun' : 'moon';
}

function stat(label: string): { el: HTMLElement; value: HTMLElement } {
  const value = h('span', { class: 'stat-value' });
  return {
    el: h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, label), value),
    value,
  };
}

export function gameScreen(app: App, level: LevelDef): Screen {
  const game = new Game(level);
  // In development the running game can be reached from the console.
  if (import.meta.env.DEV) Object.assign(window, { hz50: game });
  const endless = level.id === ENDLESS.id;
  const levelIndex = LEVELS.findIndex((l) => l.id === level.id);
  const title = endless
    ? t('level.endless.name')
    : `${levelIndex + 1}. ${tr(`level.${level.id}.name`)}`;

  let speed = 0;
  let lastSpeed = 1;
  let overlay: Overlay | null = null;
  let finished = false;

  // --- Top bar -------------------------------------------------------------
  const dateEl = h('span', { class: 'clock-date' });
  const timeEl = h('span', { class: 'clock-time' });
  const weatherIconHolder = h('span', { class: 'weather-icon' });
  const tempEl = h('span', {});
  const windEl = h('span', {});
  const weatherEl = h(
    'div',
    { class: 'weather', role: 'img' },
    weatherIconHolder,
    tempEl,
    icon('wind', { size: 16 }),
    windEl,
  );

  const speedButtons = new Map<number, HTMLButtonElement>();
  const speedGroup = h('div', { class: 'speed', role: 'group', 'aria-label': t('hud.speed') });
  const addSpeed = (value: number, label: string, content: Node | string) => {
    const b = h(
      'button',
      {
        type: 'button',
        class: 'speed-btn',
        'aria-label': label,
        title: label,
        'aria-pressed': 'false',
        onclick: () => setSpeed(value),
      },
      content,
    );
    speedButtons.set(value, b);
    speedGroup.append(b);
  };
  addSpeed(0, t('hud.pause'), icon('pause', { size: 18 }));
  addSpeed(1, t('hud.play'), '1x');
  addSpeed(2, t('hud.fast', { n: 2 }), '2x');
  addSpeed(4, t('hud.fast', { n: 4 }), '4x');

  const score = stat(t('hud.score'));
  const moneyStat = stat(t('hud.money'));
  const co2Stat = stat(t('hud.co2'));
  const allowanceStat = stat(t('hud.allowance'));
  const stats = h('div', { class: 'stats' }, score.el);
  if (level.features.money) stats.append(moneyStat.el);
  if (level.features.co2) stats.append(co2Stat.el);
  if (endless) stats.append(allowanceStat.el);

  const topbar = h(
    'header',
    { class: 'topbar' },
    iconButton('menu', t('common.menu'), () => openMenu()),
    h(
      'div',
      { class: 'clock' },
      h('span', { class: 'level-title' }, title),
      h('span', {}, dateEl, ' ', timeEl),
    ),
    weatherEl,
    speedGroup,
    stats,
  );

  // --- Panels --------------------------------------------------------------
  const scene = createScene(level);
  const ticker = createTicker(level, (item) => sound.news(item.tone));
  const gauge = createGauge();
  const balance = createBalance(game);
  const forecast = level.features.forecast ? createForecast(game) : null;
  const controls = createControls(game, () => sound.click());
  const pausedBadge = h('div', { class: 'paused-badge', hidden: true }, t('hud.paused'));

  const sceneWrap = h(
    'section',
    { class: 'scene-wrap', 'aria-label': t('hud.scene') },
    scene.el,
    pausedBadge,
    ticker.el,
  );
  const status = h('section', { class: 'status' }, gauge.el, balance.el);
  // Top bar and instruments are grouped so that a phone can keep them in view.
  const instruments = h('div', { class: 'instruments' }, topbar, status);
  const content = h(
    'div',
    { class: 'game-content' },
    instruments,
    sceneWrap,
    forecast?.el,
    controls.el,
  );
  const el = h('main', { class: `screen game-screen${endless ? ' endless' : ''}` }, content);

  // --- Speed and overlays --------------------------------------------------
  function setSpeed(value: number): void {
    if (finished) return;
    sound.wake();
    speed = value;
    if (value > 0) lastSpeed = value;
    for (const [v, b] of speedButtons) b.setAttribute('aria-pressed', String(v === value));
    pausedBadge.hidden = value !== 0 || overlay !== null;
  }

  function closeOverlay(): void {
    overlay?.close();
    overlay = null;
    pausedBadge.hidden = speed !== 0;
  }

  function openBriefing(): void {
    const goals = endless
      ? [h('p', {}, t('brief.endlessGoal', { mwh: num(level.outageAllowance ?? 0) }))]
      : [
          h(
            'ol',
            { class: 'goal-list' },
            ...level.goals.map((g) =>
              h('li', {}, icon('star', { size: 18 }), h('span', {}, goalText(g))),
            ),
          ),
          h('p', { class: 'hint' }, t('brief.length', { hours: num(level.hours) })),
        ];
    overlay = openOverlay(
      el,
      content,
      title,
      [
        h('p', { class: 'brief-text' }, tr(`level.${level.id}.brief`)),
        h('h3', {}, t('brief.goals')),
        ...goals,
        level.tips.length ? h('h3', {}, t('brief.new')) : null,
        ...level.tips.map(tipItem),
        h(
          'div',
          { class: 'button-row' },
          button(
            t('common.start'),
            () => {
              if (!save.briefed.includes(level.id)) {
                save.briefed.push(level.id);
                persist();
              }
              closeOverlay();
              setSpeed(1);
            },
            { icon: 'play', kind: 'primary' },
          ),
          button(t('common.back'), () => app.go('levels')),
        ),
      ],
      { className: 'briefing' },
    );
    pausedBadge.hidden = true;
  }

  function openMenu(): void {
    if (overlay || finished) return;
    // Resuming goes back to what the game was doing: a paused game stays paused.
    const resumeSpeed = speed;
    setSpeed(0);
    const resume = () => {
      closeOverlay();
      setSpeed(resumeSpeed);
    };
    const soundLabel = () =>
      `${t('settings.sound')}: ${save.settings.sound ? t('common.on') : t('common.off')}`;
    const soundButton = button(
      soundLabel(),
      () => {
        save.settings.sound = !save.settings.sound;
        persist();
        sound.setEnabled(save.settings.sound);
        const label = soundButton.querySelector('span');
        if (label) label.textContent = soundLabel();
        soundButton.replaceChild(
          icon(save.settings.sound ? 'soundOn' : 'soundOff'),
          soundButton.firstChild as Node,
        );
      },
      { icon: save.settings.sound ? 'soundOn' : 'soundOff' },
    );
    overlay = openOverlay(
      el,
      content,
      t('hud.paused'),
      [
        h(
          'div',
          { class: 'menu-list' },
          button(t('common.resume'), resume, { icon: 'play', kind: 'primary' }),
          button(t('common.restart'), () => app.refresh()),
          soundButton,
          button(t('common.quit'), () => app.go('levels'), { icon: 'back' }),
        ),
      ],
      { onEscape: resume, className: 'menu' },
    );
    pausedBadge.hidden = true;
  }

  function finish(): void {
    finished = true;
    speed = 0;
    sound.stopGrid();
    const result = game.result();
    let newBest: boolean;
    let endlessOpened = false;
    if (endless) {
      newBest = recordEndless(save, Math.round(game.state.score), result.days);
    } else {
      const before = LEVELS.every((l) => (save.levels[l.id]?.stars ?? 0) >= 1);
      newBest = recordLevel(save, level.id, result.stars, result.score);
      endlessOpened = !before && LEVELS.every((l) => (save.levels[l.id]?.stars ?? 0) >= 1);
    }
    persist();
    sound.result(result.stars, result.outcome !== 'done' || result.stars === 0);
    const next = !endless && result.stars > 0 ? LEVELS[levelIndex + 1] : undefined;
    overlay = openReport(el, content, {
      game,
      result,
      title,
      endless,
      newBest,
      endlessOpened,
      onNext: next ? () => app.go(`play/${next.id}`) : undefined,
      onRetry: () => app.refresh(),
      onLevels: () => app.go('levels'),
    });
  }

  // --- Per-frame update ----------------------------------------------------
  let forecastAt = -Infinity;
  let lastWeatherIcon: IconName | null = null;

  function render(dtMs: number): void {
    const s = game.state;
    setText(
      dateEl,
      endless
        ? `${t('hud.day', { n: s.time.dayIndex + 1 })}, ${dateLabel(s.time)}`
        : dateLabel(s.time),
    );
    setText(timeEl, clock(s.time.minuteOfDay));
    const wi = weatherIcon(s);
    if (wi !== lastWeatherIcon) {
      lastWeatherIcon = wi;
      weatherIconHolder.replaceChildren(icon(wi, { size: 18 }));
    }
    setText(tempEl, `${num(s.weather.temp)} °C`);
    setText(windEl, `${num(s.weather.wind)} m/s`);
    weatherEl.setAttribute(
      'aria-label',
      t('hud.weather', { temp: num(s.weather.temp), wind: num(s.weather.wind) }),
    );

    setText(score.value, num(Math.max(0, s.score)));
    if (level.features.money) {
      const p = profit(s);
      setText(moneyStat.value, moneyShort(p));
      toggleClass(moneyStat.el, 'negative', p < 0);
    }
    if (level.features.co2) setText(co2Stat.value, t('units.tonnes', { v: num(s.stats.co2) }));
    if (endless) {
      setText(allowanceStat.value, `${num(s.allowance)} MWh`);
      toggleClass(allowanceStat.el, 'negative', s.allowance < (level.outageAllowance ?? 0) * 0.25);
    }

    gauge.update(s.freq, s.band);
    balance.update(s);
    controls.update(s);
    ticker.update(s);
    scene.update(s, speed > 0 ? dtMs * speed : 0);
    if (forecast && Math.abs(s.t - forecastAt) >= FORECAST_EVERY) {
      forecastAt = s.t;
      forecast.update();
    }
    el.dataset.band = s.band;
    sound.grid(s.freq, s.band, speed > 0 && !finished);
  }

  let raf = 0;
  let last = performance.now();
  let carry = 0;
  function frame(now: number): void {
    const dt = Math.min(250, now - last);
    last = now;
    if (speed > 0 && !finished) {
      carry += (dt * speed) / MS_PER_GAME_MINUTE;
      let steps = 0;
      while (carry >= 1 && steps < MAX_STEPS_PER_FRAME && !game.finished) {
        game.step();
        carry -= 1;
        steps += 1;
      }
      if (steps === MAX_STEPS_PER_FRAME) carry = 0;
    }
    render(dt);
    if (game.finished && !finished) finish();
    raf = requestAnimationFrame(frame);
  }

  // --- Keyboard and tab visibility ----------------------------------------
  const onKey = (e: KeyboardEvent) => {
    if (overlay || finished || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const typing = target?.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range';
    if (typing) return;
    if (e.key === ' ' || e.code === 'Space') {
      // Space on a button should press the button, not pause.
      if (target?.tagName === 'BUTTON') return;
      e.preventDefault();
      setSpeed(speed > 0 ? 0 : lastSpeed);
    } else if (e.key === 'Escape') {
      openMenu();
    } else {
      const index = ['1', '2', '3'].indexOf(e.key);
      const picked = SPEEDS[index];
      if (picked !== undefined) setSpeed(picked);
    }
  };
  const onVisibility = () => {
    if (document.hidden && speed > 0) openMenu();
  };
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);

  render(0);
  openBriefing();
  raf = requestAnimationFrame(frame);

  return {
    el,
    destroy() {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      forecast?.destroy();
      sound.stopGrid();
      overlay?.close();
    },
  };
}
