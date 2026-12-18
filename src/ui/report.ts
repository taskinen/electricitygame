/** The end-of-level report: verdict, goals, figures, charts and where the power came from. */

import { clock, money, num, t, tr } from '../i18n';
import type { Game } from '../sim/engine';
import { F_NOMINAL, GREEN_BAND, SHED_BELOW, TRIP_ABOVE } from '../sim/grid';
import type { HistorySample, LevelResult } from '../sim/types';
import { SOURCE_ORDER } from './balance';
import { createChart, type Series } from './charts';
import { type Child, h } from './dom';
import { goalText, goalValue } from './goals';
import { icon } from './icons';
import { type Overlay, openOverlay } from './overlay';
import { button, stars } from './widgets';

export interface ReportOptions {
  game: Game;
  result: LevelResult;
  title: string;
  endless: boolean;
  newBest: boolean;
  endlessOpened: boolean;
  onNext?: (() => void) | undefined;
  onRetry: () => void;
  onLevels: () => void;
}

/** Most points drawn in a chart; longer histories are thinned. */
const MAX_POINTS = 400;

function sourceLabel(src: string): string {
  return src === 'import' || src === 'battery' ? tr(`source.${src}`) : tr(`plant.${src}`);
}

function thin(history: readonly HistorySample[]): HistorySample[] {
  const stride = Math.ceil(history.length / MAX_POINTS);
  return stride <= 1 ? [...history] : history.filter((_, i) => i % stride === 0);
}

function figure(label: string, value: string, note?: Child): HTMLElement {
  return h(
    'div',
    { class: 'figure' },
    h('dt', {}, label),
    h('dd', {}, value, note ? ' ' : null, note),
  );
}

export function openReport(host: HTMLElement, behind: HTMLElement, o: ReportOptions): Overlay {
  const { game, result } = o;
  const level = game.level;
  const state = game.state;
  const passed = result.stars > 0;
  const heading =
    result.outcome === 'blackout'
      ? t('report.blackout')
      : result.outcome === 'allowance'
        ? t('report.allowance')
        : t('report.done');

  const best = o.newBest ? h('span', { class: 'badge' }, t('report.newBest')) : null;
  const content: Child[] = [h('p', { class: 'report-level' }, o.title)];

  if (result.outcome === 'blackout') content.push(h('p', {}, t('report.blackout.text')));
  if (result.outcome === 'allowance') content.push(h('p', {}, t('report.allowance.text')));

  if (!o.endless) {
    content.push(
      h(
        'div',
        { class: `verdict ${passed ? 'passed' : 'failed'}` },
        stars(result.stars, 36),
        h('p', {}, passed ? t('report.passed') : t('report.failed')),
      ),
      h(
        'ul',
        { class: 'goal-results' },
        ...result.goals.map((g, i) => {
          // Without the first goal the others earn nothing, so show them as not counted.
          const counted = g.met && (i === 0 || passed);
          return h(
            'li',
            { class: counted ? 'met' : 'missed' },
            icon(counted ? 'check' : 'close', { size: 18 }),
            h(
              'span',
              {},
              goalText(g.goal),
              h('span', { class: 'goal-value' }, ` ${t('goal.result', { value: goalValue(g) })}`),
            ),
          );
        }),
      ),
    );
  }

  const figures = h('dl', { class: 'figures' });
  figures.append(figure(t('report.score'), num(o.endless ? state.score : result.score), best));
  if (o.endless) figures.append(figure(t('report.days'), num(result.days, 1)));
  figures.append(
    figure(t('report.delivered'), `${num(result.deliveredPct, 1)} %`),
    figure(t('report.green'), `${num(result.greenPct)} %`),
  );
  if (level.features.money) figures.append(figure(t('report.profit'), money(result.profit)));
  if (level.features.co2) {
    figures.append(figure(t('report.co2'), t('units.tonnes', { v: num(result.co2) })));
  }
  figures.append(figure(t('report.trips'), num(result.trips)));
  content.push(figures);
  if (o.endlessOpened) content.push(h('p', { class: 'notice' }, t('report.endlessOpened')));

  // Charts.
  const history = thin(game.history);
  const x = history.map((s) => s.t);
  const startMinute = level.start.hour * 60;
  const minuteOf = (v: number) => (((startMinute + v) % 1440) + 1440) % 1440;
  const spanHours = ((x[x.length - 1] ?? 0) - (x[0] ?? 0)) / 60;
  const tickHours = spanHours <= 24 ? 3 : spanHours <= 48 ? 6 : spanHours <= 120 ? 12 : 24;
  const xTicks: number[] = [];
  const firstTick = Math.ceil((startMinute + (x[0] ?? 0)) / (tickHours * 60)) * tickHours * 60;
  for (let m = firstTick; m <= startMinute + (x[x.length - 1] ?? 0); m += tickHours * 60) {
    xTicks.push(m - startMinute);
  }
  const mw = (v: number) => t('units.mw', { v: num(v) });
  const xLabel = (v: number) => clock(minuteOf(v)).slice(0, 2);
  const titleOf = (v: number) => {
    const day = Math.floor((startMinute + v) / 1440) + 1;
    return `${t('hud.day', { n: day })} ${clock(minuteOf(v))}`;
  };

  const sources = SOURCE_ORDER.filter((src) => history.some((s) => (s.mix[src] ?? 0) > 0.05));
  const stacked: Series[] = sources.map((src) => ({
    label: sourceLabel(src),
    color: `--src-${src}`,
    values: history.map((s) => s.mix[src] ?? 0),
    hatched: src === 'import',
    format: mw,
  }));
  const powerChart = createChart('report-chart');
  const freqChart = createChart('report-chart freq-chart');
  const freqs = history.map((s) => s.freq);
  const hz = (v: number) => num(v, 2);

  content.push(
    h('h3', {}, t('report.chart.power')),
    powerChart.el,
    h('h3', {}, t('report.chart.freq')),
    freqChart.el,
  );

  // The same information as a table.
  const total = Object.values(state.stats.mixMWh).reduce((a, b) => a + b, 0);
  const rows = SOURCE_ORDER.filter((src) => (state.stats.mixMWh[src] ?? 0) > 0.5).map((src) => {
    const mwh = state.stats.mixMWh[src] ?? 0;
    return h(
      'tr',
      {},
      h(
        'th',
        { scope: 'row' },
        h('span', {
          class: `swatch${src === 'import' ? ' hatched' : ''}`,
          style: `--c: var(--src-${src})`,
        }),
        sourceLabel(src),
      ),
      h('td', {}, `${num(mwh)} MWh`),
      h('td', {}, `${num(total > 0 ? (100 * mwh) / total : 0)} %`),
    );
  });
  content.push(
    h('h3', {}, t('report.mix')),
    h('table', { class: 'mix-table' }, h('tbody', {}, ...rows)),
  );

  const shareText = o.endless
    ? t('report.shareEndless', { days: num(result.days, 1), score: num(state.score) })
    : t('report.shareText', { level: o.title, stars: result.stars, score: num(result.score) });
  const shareLabel = h('span', {}, t('report.share'));
  const share = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-plain',
      onclick: () => {
        const text = `${shareText} ${location.origin}${location.pathname}`;
        navigator.clipboard?.writeText(text).then(
          () => {
            shareLabel.textContent = t('report.copied');
          },
          () => {},
        );
      },
    },
    icon('copy'),
    shareLabel,
  );

  content.push(
    h(
      'div',
      { class: 'button-row' },
      o.onNext ? button(t('common.next'), o.onNext, { icon: 'play', kind: 'primary' }) : null,
      button(t('common.retry'), o.onRetry, o.onNext ? {} : { kind: 'primary' }),
      button(t('title.levels'), o.onLevels, { icon: 'list' }),
      share,
    ),
  );

  const overlay = openOverlay(host, behind, heading, content, { className: 'report' });

  // Draw once the dialog is in the page and has a size.
  powerChart.draw({
    x,
    stacked,
    lines: [
      {
        label: t('report.chart.consumption'),
        color: '--demand-line',
        values: history.map((s) => s.demand),
        format: mw,
      },
    ],
    xTicks,
    xLabel,
    yLabel: (v) => num(v),
    title: titleOf,
    summary: t('report.chart.power'),
  });
  const lo = Math.min(SHED_BELOW - 0.1, ...freqs);
  const hi = Math.max(TRIP_ABOVE + 0.1, ...freqs);
  freqChart.draw({
    x,
    lines: [
      {
        label: t('hud.frequency'),
        color: '--demand-line',
        values: freqs,
        format: (v) => `${hz(v)} Hz`,
      },
    ],
    bands: [{ from: F_NOMINAL - GREEN_BAND, to: F_NOMINAL + GREEN_BAND, color: '--ok' }],
    refLines: [
      { y: SHED_BELOW, label: `${num(SHED_BELOW, 1)} Hz` },
      { y: TRIP_ABOVE, label: `${num(TRIP_ABOVE, 1)} Hz` },
    ],
    yMin: Math.max(47, lo),
    yMax: Math.min(53, hi),
    xTicks,
    xLabel,
    yLabel: (v) => num(v, 1),
    title: titleOf,
    summary: `${t('report.chart.freq')}: ${t('report.green')} ${num(result.greenPct)} %`,
  });

  return {
    el: overlay.el,
    close() {
      powerChart.destroy();
      freqChart.destroy();
      overlay.close();
    },
  };
}
