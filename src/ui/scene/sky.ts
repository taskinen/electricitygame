/** Sky: gradient, sun, moon, stars, clouds, rain and snow. */

import { hash01 } from '../../sim/rng';
import type { GameState } from '../../sim/types';
import { s, setAttr, toggleClass } from '../dom';
import type { Light } from './palette';

export const WIDTH = 1000;
export const HEIGHT = 400;
/** The picture starts here; the sky above it is not drawn. */
export const TOP = 72;
/** Height of the horizon line in scene units. */
export const HORIZON = 288;

const CLOUD_COUNT = 6;
const DROPS = 46;

export interface Part {
  /** Called when game time has moved on. */
  minute(state: GameState, light: Light): void;
  /** Called on every frame; dtMs is 0 while the game is paused. */
  frame?(state: GameState, dtMs: number): void;
}

export interface Sky extends Part {
  /** Rain and snow, to be added in front of everything else. */
  front: SVGGElement;
}

export function createSky(root: SVGSVGElement, uid: string, still: boolean): Sky {
  const gradId = `sky-${uid}`;
  root.append(
    s(
      'defs',
      {},
      s(
        'linearGradient',
        { id: gradId, x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: 0, style: 'stop-color: var(--sky-top)' }),
        s('stop', { offset: 1, style: 'stop-color: var(--sky-bottom)' }),
      ),
    ),
    s('rect', { x: 0, y: TOP, width: WIDTH, height: HORIZON + 14 - TOP, fill: `url(#${gradId})` }),
  );

  const stars = s('g', { class: 'stars' });
  for (let i = 0; i < 46; i++) {
    stars.append(
      s('circle', {
        cx: (hash01(11, i) * WIDTH).toFixed(1),
        cy: (TOP + hash01(12, i) * 150).toFixed(1),
        r: (0.6 + hash01(13, i) * 0.9).toFixed(2),
      }),
    );
  }

  const sun = s(
    'g',
    { class: 'sun' },
    s('circle', { class: 'sun-glow', r: 34 }),
    s('circle', { class: 'sun-disc', r: 15 }),
  );
  const moon = s(
    'g',
    { class: 'moon' },
    s('circle', { class: 'moon-disc', r: 11 }),
    s('circle', { class: 'moon-mark', cx: -3, cy: -3, r: 2.4 }),
    s('circle', { class: 'moon-mark', cx: 4, cy: 2, r: 1.8 }),
  );

  const clouds = s('g', { class: 'clouds' });
  const cloudEls: { el: SVGGElement; x: number; y: number; speed: number }[] = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const scale = 0.8 + hash01(21, i) * 0.9;
    const el = s(
      'g',
      { class: 'cloud' },
      s('ellipse', { cx: 0, cy: 0, rx: 34 * scale, ry: 11 * scale }),
      s('ellipse', { cx: -18 * scale, cy: -7 * scale, rx: 18 * scale, ry: 10 * scale }),
      s('ellipse', { cx: 10 * scale, cy: -10 * scale, rx: 22 * scale, ry: 13 * scale }),
    );
    cloudEls.push({
      el,
      x: hash01(22, i) * WIDTH,
      y: TOP + 26 + hash01(23, i) * 96,
      speed: 0.6 + hash01(24, i) * 0.8,
    });
    clouds.append(el);
  }

  // Rain and snow fall inside this group; the stylesheet animates them.
  const precip = s('g', { class: 'precip' });
  for (let i = 0; i < DROPS; i++) {
    const x = (hash01(31, i) * (WIDTH + 80) - 40).toFixed(0);
    const delay = (-hash01(32, i) * 2).toFixed(2);
    precip.append(
      s('line', {
        class: 'drop',
        x1: x,
        y1: TOP - 20,
        x2: Number(x) - 5,
        y2: TOP - 6,
        // --y places the drop when motion is turned off.
        style: `animation-delay: ${delay}s; --y: ${(hash01(33, i) * HEIGHT).toFixed(0)}px`,
      }),
      s('circle', {
        class: 'flake',
        cx: x,
        cy: TOP - 10,
        r: 1.7,
        style: `animation-delay: ${(Number(delay) * 2.5).toFixed(2)}s; --y: ${(hash01(34, i) * HEIGHT).toFixed(0)}px`,
      }),
    );
  }

  root.append(stars, sun, moon, clouds);

  const place = () => {
    for (const c of cloudEls) {
      setAttr(c.el, 'transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`);
    }
  };
  place();

  return {
    front: precip,
    frame(state, dtMs) {
      if (still || dtMs <= 0) return;
      // Clouds drift with the wind.
      for (const c of cloudEls) {
        c.x += (dtMs / 1000) * (1.5 + state.weather.wind * 1.2) * c.speed;
        if (c.x > WIDTH + 80) c.x = -80;
      }
      place();
    },
    minute(state, light) {
      const w = state.weather;
      const t = state.time;
      const noon = t.dst ? 13.4 : 12.4;
      const hourAngle = ((t.hour - noon) / 24) * 2 * Math.PI;
      const sunX = WIDTH / 2 + 430 * Math.sin(hourAngle);
      const sunY = HORIZON - w.sunElev * 3.5;
      setAttr(sun, 'transform', `translate(${sunX.toFixed(1)} ${sunY.toFixed(1)})`);
      sun.style.opacity = String(Math.max(0, 1 - w.cloud * 0.75).toFixed(2));
      const moonX = WIDTH / 2 - 430 * Math.sin(hourAngle);
      const moonY = Math.max(TOP + 24, HORIZON + w.sunElev * 3.2 - 24);
      setAttr(moon, 'transform', `translate(${moonX.toFixed(1)} ${moonY.toFixed(1)})`);
      moon.style.opacity = (light.dark * (1 - w.cloud * 0.7)).toFixed(2);
      stars.style.opacity = (Math.max(0, light.dark - 0.4) * 1.6 * (1 - w.cloud)).toFixed(2);

      // More clouds appear as the cover grows.
      cloudEls.forEach((c, i) => {
        c.el.style.opacity = Math.min(1, Math.max(0, (w.cloud - i * 0.14) * 5)).toFixed(2);
      });

      const wet = w.precip > 0.08;
      toggleClass(precip, 'on', wet);
      toggleClass(precip, 'snowing', wet && w.snow);
      if (wet) precip.style.opacity = Math.min(1, 0.35 + w.precip).toFixed(2);
    },
  };
}
