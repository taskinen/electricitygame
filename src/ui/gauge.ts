/** The frequency gauge: a half dial from 49 to 51 Hz with the bands marked. */

import { num, t } from '../i18n';
import {
  BLACKOUT_HIGH,
  BLACKOUT_LOW,
  F_NOMINAL,
  GREEN_BAND,
  SHED_BELOW,
  TRIP_ABOVE,
} from '../sim/grid';
import { clamp } from '../sim/rng';
import type { Band } from '../sim/types';
import { h, s, setAttr, setText, toggleClass } from './dom';

const CX = 100;
const CY = 100;
const R = 82;
const LOW = 49;
const HIGH = 51;

function point(freq: number, radius: number): [number, number] {
  const a = Math.PI * (1 - (freq - LOW) / (HIGH - LOW));
  return [CX + radius * Math.cos(a), CY - radius * Math.sin(a)];
}

function arc(from: number, to: number): string {
  const [x1, y1] = point(from, R);
  const [x2, y2] = point(to, R);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export interface Gauge {
  el: HTMLElement;
  update(freq: number, band: Band): void;
}

export function createGauge(): Gauge {
  const needle = s(
    'g',
    { class: 'gauge-needle' },
    s('path', { d: `M${CX} ${CY}L${CX} ${CY - R + 4}` }),
  );
  const dial = s(
    'svg',
    { class: 'gauge-dial', viewBox: '0 0 200 112', 'aria-hidden': 'true' },
    s('path', { class: 'zone zone-bad', d: arc(LOW, SHED_BELOW) }),
    s('path', { class: 'zone zone-warn', d: arc(SHED_BELOW, F_NOMINAL - GREEN_BAND) }),
    s('path', { class: 'zone zone-ok', d: arc(F_NOMINAL - GREEN_BAND, F_NOMINAL + GREEN_BAND) }),
    s('path', { class: 'zone zone-warn', d: arc(F_NOMINAL + GREEN_BAND, TRIP_ABOVE) }),
    s('path', { class: 'zone zone-bad', d: arc(TRIP_ABOVE, HIGH) }),
  );
  for (const f of [LOW, SHED_BELOW, F_NOMINAL, TRIP_ABOVE, HIGH]) {
    const [x1, y1] = point(f, R + 9);
    const [x2, y2] = point(f, R - 9);
    dial.append(s('path', { class: 'gauge-tick', d: `M${x1} ${y1}L${x2} ${y2}` }));
  }
  // No label at 50: the needle rests there, and the readout below shows the value.
  for (const f of [SHED_BELOW, TRIP_ABOVE]) {
    const [x, y] = point(f, R - 22);
    dial.append(
      s('text', { class: 'gauge-label', x, y: y + 4, 'text-anchor': 'middle' }, num(f, 1)),
    );
  }
  dial.append(needle, s('circle', { class: 'gauge-hub', cx: CX, cy: CY, r: 7 }));

  const value = h('span', { class: 'freq-value' }, '50.00');
  const bandLabel = h('span', { class: 'freq-band' }, t('hud.band.green'));
  const el = h(
    'div',
    { class: 'gauge', role: 'group', 'aria-label': t('hud.frequency') },
    dial,
    h('div', { class: 'freq-readout' }, value, h('span', { class: 'freq-unit' }, ' Hz')),
    bandLabel,
  );

  let lastBandKey = '';
  return {
    el,
    update(freq, band) {
      const shown = clamp(freq, LOW - 0.04, HIGH + 0.04);
      const deg = ((shown - F_NOMINAL) / (HIGH - F_NOMINAL)) * 90;
      setAttr(needle, 'transform', `rotate(${deg.toFixed(1)} ${CX} ${CY})`);
      setText(value, num(freq, 2));
      const critical = freq < BLACKOUT_LOW + 0.5 || freq > BLACKOUT_HIGH - 0.5;
      const key =
        band === 'green'
          ? 'hud.band.green'
          : critical
            ? 'hud.band.critical'
            : freq < F_NOMINAL
              ? 'hud.band.low'
              : 'hud.band.high';
      if (key !== lastBandKey) {
        lastBandKey = key;
        setText(bandLabel, t(key));
        el.dataset.band = band;
      }
      toggleClass(el, 'critical', critical);
    },
  };
}
