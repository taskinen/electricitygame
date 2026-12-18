/**
 * The city scene: one SVG that shows the town of the level and follows the
 * simulation. Nothing here feeds back into the game.
 */

import type { GameState, LevelDef } from '../../sim/types';
import { s, toggleClass } from '../dom';
import { lightOf, sceneColors } from './palette';
import { farY, type Layers, nearY, rect } from './parts';
import { createPlants } from './plants';
import { createSky, HEIGHT, HORIZON, type Part, TOP, WIDTH } from './sky';
import { createTown, ROAD_BOTTOM, ROAD_TOP } from './town';

export interface Scene {
  el: Element;
  /** dtMs is the time to animate; 0 while the game is paused. */
  update(state: GameState, dtMs: number): void;
}

/** Game minutes between recolouring; the light changes slowly. */
const RECOLOUR_EVERY = 4;

let serial = 0;

function hills(y: (x: number) => number, cls: string): SVGPathElement {
  let d = `M0 ${HEIGHT}`;
  for (let x = 0; x <= WIDTH; x += 10) d += ` L${x} ${y(x).toFixed(1)}`;
  return s('path', { d: `${d} L${WIDTH} ${HEIGHT} Z`, class: cls });
}

export function createScene(level: LevelDef): Scene {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = s('svg', {
    class: 'scene',
    viewBox: `0 ${TOP} ${WIDTH} ${HEIGHT - TOP}`,
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const layer = () => s('g');
  const layers: Layers = {
    ridge: layer(),
    shore: layer(),
    ground: layer(),
    town: layer(),
    street: layer(),
    front: layer(),
  };

  const sky = createSky(root, String(++serial), still);
  root.append(
    hills(farY, 'hill-far'),
    layers.ridge,
    // A strip of sea behind the right-hand shore.
    rect(700, HORIZON - 14, 300, 20, 'water'),
    hills(nearY, 'hill-near'),
    rect(0, HORIZON, WIDTH, HEIGHT - HORIZON, 'ground'),
    layers.shore,
    layers.ground,
    layers.town,
    rect(0, ROAD_TOP, WIDTH, ROAD_BOTTOM - ROAD_TOP, 'road'),
    s('path', { class: 'road-line', d: `M0 ${(ROAD_TOP + ROAD_BOTTOM) / 2} H${WIDTH}` }),
    layers.street,
    layers.front,
    sky.front,
  );

  const parts: Part[] = [sky, createTown(level, layers, still), createPlants(level, layers, still)];
  const applied = new Map<string, string>();
  let lastT = Number.NaN;
  let lastColour = Number.NaN;

  return {
    el: root,
    update(state, dtMs) {
      toggleClass(root, 'paused', dtMs <= 0);
      if (state.t !== lastT) {
        lastT = state.t;
        const light = lightOf(state);
        if (!(Math.abs(state.t - lastColour) < RECOLOUR_EVERY)) {
          lastColour = state.t;
          for (const [name, value] of Object.entries(sceneColors(state, light))) {
            if (applied.get(name) === value) continue;
            applied.set(name, value);
            root.style.setProperty(name, value);
          }
        }
        for (const part of parts) part.minute(state, light);
      }
      for (const part of parts) part.frame?.(state, dtMs);
    },
  };
}
