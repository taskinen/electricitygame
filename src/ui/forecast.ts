/** The forecast strip: expected consumption, wind and sun for the coming hours. */

import { clock, num, t, tr } from '../i18n';
import type { Game } from '../sim/engine';
import { type Chart, createChart } from './charts';
import { h } from './dom';

const HORIZON_HOURS = 24;

export interface Forecast {
  el: HTMLElement;
  /** Redraw from the game's current forecast. */
  update(): void;
  destroy(): void;
}

export function createForecast(game: Game): Forecast {
  const chart: Chart = createChart('forecast-chart');
  const el = h(
    'section',
    { class: 'forecast' },
    h('h2', { class: 'panel-title' }, t('forecast.title', { h: HORIZON_HOURS })),
    chart.el,
  );
  const hasWind = game.level.plants.some((p) => p.kind === 'wind');
  const hasSolar = game.level.plants.some((p) => p.kind === 'solar');
  const startHour = game.level.start.hour;
  const mw = (v: number) => t('units.mw', { v: num(v) });
  const hourOf = (x: number) => clock((((startHour * 60 + x) % 1440) + 1440) % 1440);

  return {
    el,
    update() {
      const points = game.forecast(HORIZON_HOURS, 30);
      const x = points.map((p) => p.t);
      const first = x[0] ?? 0;
      // Ticks on every third full hour of the clock.
      const xTicks: number[] = [];
      const offset = startHour * 60 + first;
      for (let m = Math.ceil(offset / 180) * 180; m <= offset + HORIZON_HOURS * 60; m += 180) {
        xTicks.push(m - startHour * 60);
      }
      let peak = points[0];
      for (const p of points) if (peak && p.demand > peak.demand) peak = p;

      const stacked = [];
      if (hasWind) {
        stacked.push({
          label: t('forecast.wind'),
          color: '--src-wind',
          values: points.map((p) => p.wind),
          format: mw,
        });
      }
      if (hasSolar) {
        stacked.push({
          label: t('forecast.solar'),
          color: '--src-solar',
          values: points.map((p) => p.solar),
          format: mw,
        });
      }
      chart.draw({
        x,
        stacked,
        lines: [
          {
            label: t('forecast.demand'),
            color: '--demand-line',
            values: points.map((p) => p.demand),
            format: mw,
          },
        ],
        markers: game.forecastEvents(HORIZON_HOURS).map((e) => ({
          x: e.t,
          label: tr(`event.${e.type}`),
        })),
        xTicks,
        xLabel: (v) => hourOf(v).slice(0, 2),
        yLabel: (v) => num(v),
        title: hourOf,
        summary: peak
          ? `${t('forecast.title', { h: HORIZON_HOURS })}: ${t('forecast.demand')} ${mw(peak.demand)}, ${hourOf(peak.t)}`
          : t('forecast.title', { h: HORIZON_HOURS }),
      });
    },
    destroy() {
      chart.destroy();
    },
  };
}
