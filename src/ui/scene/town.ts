/** The town: the consumers of the level, drawn as buildings, lamps and a tram. */

import { hash01 } from '../../sim/rng';
import type { ConsumerKind, GameState, GroupState, LevelDef } from '../../sim/types';
import { s, setAttr, toggleClass } from '../dom';
import type { Light } from './palette';
import { at, atScale, type Layers, Lights, offMark, path, poly, rect } from './parts';
import { type Part, WIDTH } from './sky';

const TOWN_LEFT = 150;
const TOWN_RIGHT = 628;
const BACK_ROW = 306;
const FRONT_ROW = 332;
export const ROAD_TOP = 338;
export const ROAD_BOTTOM = 352;

/** One drawn thing that belongs to a consumer group. */
interface Unit {
  el: SVGGElement;
  width: number;
  kind: ConsumerKind;
  /** Index into the level's consumers. */
  group: number;
  /** Position within the group, 0-1, used to pick which feeder it hangs on. */
  share: number;
  lights: Lights;
}

function unit(kind: ConsumerKind, group: number, share: number, width: number, seed: number): Unit {
  return {
    el: s('g', { class: `bldg bldg-${kind}` }),
    width,
    kind,
    group,
    share,
    lights: new Lights(seed),
  };
}

const WALLS = ['wall-a', 'wall-d', 'wall-b', 'wall-d', 'wall-a'];

function house(group: number, i: number, n: number): Unit {
  const seed = 500 + i;
  const tall = hash01(41, i) > 0.62;
  const u = unit('homes', group, (i + 0.5) / n, tall ? 28 : 24, seed);
  if (tall) {
    // A small block of flats.
    u.el.append(
      rect(0, -33, 28, 33, 'wall-b'),
      rect(-1, -35, 30, 2.5, 'roof'),
      ...u.lights.grid(4, -29, 3, 3, 4.5, 5.5, 8, 9.5),
      offMark(14, -43),
    );
  } else {
    const wall = WALLS[Math.floor(hash01(42, i) * WALLS.length)] ?? 'wall-a';
    u.el.append(
      rect(16.5, -24, 3, 7, 'wall-c'),
      rect(0, -14, 24, 14, wall),
      poly('-2,-14 12,-25 26,-14', 'roof'),
      u.lights.window(3.5, -10.5, 5.5, 5.5),
      u.lights.window(15, -10.5, 5.5, 5.5),
      offMark(12, -33),
    );
  }
  return u;
}

function office(group: number, i: number, n: number): Unit {
  const w = 24 + (i % 2) * 7;
  const height = 42 + Math.round(hash01(43, i) * 30) + (i === 1 ? 10 : 0);
  const u = unit('offices', group, (i + 0.5) / n, w, 600 + i);
  const cols = Math.floor((w - 5) / 6.5);
  const rows = Math.floor((height - 8) / 8);
  const left = (w - (cols * 6.5 - 2.5)) / 2;
  u.el.append(
    rect(0, -height, w, height, i % 2 ? 'wall-c' : 'wall-b'),
    rect(w / 2 - 0.6, -height - 9, 1.2, 9, 'metal'),
    ...u.lights.grid(left, -height + 5, cols, rows, 4, 5, 6.5, 8),
    offMark(w / 2, -height - 16),
  );
  return u;
}

function hospital(group: number): Unit {
  const u = unit('hospital', group, 0.5, 78, 700);
  u.el.append(
    rect(0, -32, 56, 32, 'wall-a'),
    rect(56, -21, 22, 21, 'wall-a'),
    rect(-1, -34, 58, 2.5, 'wall-c'),
    rect(22, -47, 13, 13, 'sign', 2),
    path('M28.5 -44 V-37 M25 -40.5 H32', 'sign-cross'),
    ...u.lights.grid(4, -28, 7, 3, 4.5, 5.5, 7.2, 9),
    ...u.lights.grid(60, -17, 2, 2, 4.5, 5, 9, 8),
    offMark(67, -29),
  );
  return u;
}

function datacentre(group: number): Unit {
  const u = unit('datacentre', group, 0.5, 60, 710);
  u.el.append(rect(0, -21, 60, 21, 'metal'), rect(0, -21, 60, 3, 'wall-c'));
  for (let i = 0; i < 4; i++) u.el.append(rect(6 + i * 14, -26, 8, 5, 'wall-c', 1));
  for (let i = 0; i < 9; i++) u.el.append(rect(5 + i * 6, -9, 2.4, 2.4, 'led'));
  u.el.append(offMark(30, -34));
  return u;
}

function icehall(group: number): Unit {
  const u = unit('icehall', group, 0.5, 70, 720);
  u.el.append(
    path('M0 0 V-13 Q35 -37 70 -13 V0 Z', 'wall-b'),
    path('M0 -13 Q35 -37 70 -13', 'roof-line'),
    rect(30, -9, 10, 9, 'wall-c'),
    ...u.lights.grid(5, -9, 3, 1, 5, 4, 8, 0),
    ...u.lights.grid(44, -9, 3, 1, 5, 4, 8, 0),
    offMark(35, -34),
  );
  return u;
}

function factory(group: number): Unit {
  const u = unit('factory', group, 0.5, 80, 730);
  u.el.append(
    rect(64, -50, 6, 28, 'concrete'),
    rect(0, -22, 80, 22, 'wall-d'),
    path('M0 -22 V-32 L20 -22 V-32 L40 -22 V-32 L60 -22 V-32 L80 -22 Z', 'roof'),
    ...u.lights.grid(5, -17, 6, 1, 8, 6, 12, 0),
    rect(34, -8, 12, 8, 'wall-c'),
    offMark(40, -41),
  );
  return u;
}

function spruce(x: number, y: number, size: number): SVGGElement {
  return at(
    x,
    y,
    'tree',
    rect(-0.8, -3 * size, 1.6, 3 * size, 'trunk'),
    poly(`${-5 * size},${-2 * size} 0,${-11 * size} ${5 * size},${-2 * size}`, 'spruce'),
    poly(`${-4 * size},${-7 * size} 0,${-15 * size} ${4 * size},${-7 * size}`, 'spruce'),
  );
}

/** How brightly a kind of building is lit at this hour, before darkness is counted in. */
function occupancy(kind: ConsumerKind, hour: number, weekend: boolean): number {
  switch (kind) {
    case 'homes':
      if (hour < 5.5) return 0.1;
      if (hour < 8.5) return 0.6;
      if (hour < 16) return 0.35;
      if (hour < 22.5) return 0.92;
      if (hour < 23.5) return 0.5;
      return 0.2;
    case 'offices':
      if (weekend) return 0.1;
      if (hour >= 7 && hour < 18) return 0.88;
      return hour >= 18 && hour < 21 ? 0.3 : 0.1;
    case 'hospital':
      return 0.65;
    case 'factory':
      return 0.75;
    case 'icehall':
      return hour >= 15 && hour < 22 ? 0.95 : 0.2;
    default:
      return 0.3;
  }
}

function isDead(g: GroupState | undefined, share: number): boolean {
  if (!g || g.shed <= 0) return false;
  return Math.floor(share * g.feeders) < g.shed;
}

export function createTown(level: LevelDef, layers: Layers, still: boolean): Part {
  const units: Unit[] = [];
  const back: Unit[] = [];
  const houses: Unit[] = [];
  const indexOf = (kind: ConsumerKind) => level.consumers.findIndex((c) => c.kind === kind);
  const sizeOf = (kind: ConsumerKind) => level.consumers.find((c) => c.kind === kind)?.size ?? 0;

  // Back row: public and commercial buildings.
  if (indexOf('icehall') >= 0) back.push(icehall(indexOf('icehall')));
  if (indexOf('offices') >= 0) {
    const n = Math.min(5, Math.max(2, 1 + Math.floor(sizeOf('offices') / 18)));
    for (let i = 0; i < n; i++) back.push(office(indexOf('offices'), i, n));
  }
  if (indexOf('hospital') >= 0) back.push(hospital(indexOf('hospital')));
  if (indexOf('datacentre') >= 0) back.push(datacentre(indexOf('datacentre')));
  if (indexOf('factory') >= 0) back.push(factory(indexOf('factory')));

  // Front row: homes.
  if (indexOf('homes') >= 0) {
    const n = Math.min(10, Math.max(5, 4 + Math.round(sizeOf('homes') / 28)));
    for (let i = 0; i < n; i++) houses.push(house(indexOf('homes'), i, n));
  }

  // A row is drawn as large as wanted, or smaller when it would not fit.
  const layRow = (row: Unit[], y: number, maxGap: number, want: number) => {
    if (row.length === 0) return;
    const raw = row.reduce((a, u) => a + u.width, 0);
    const span = TOWN_RIGHT - TOWN_LEFT;
    const gaps = row.length - 1;
    const k = Math.min(want, (span - 3 * gaps) / raw);
    const gap = gaps > 0 ? Math.max(3, Math.min(maxGap, (span - raw * k) / gaps)) : 0;
    let x = TOWN_LEFT + (span - raw * k - gap * gaps) / 2;
    for (const u of row) {
      setAttr(u.el, 'transform', `translate(${x.toFixed(1)} ${y}) scale(${k.toFixed(3)})`);
      x += u.width * k + gap;
    }
  };
  layRow(back, BACK_ROW, 20, 1.35);
  layRow(houses, FRONT_ROW, 12, 1.4);

  // Spruces behind and between the buildings, and on the open ground.
  for (let i = 0; i < 26; i++) {
    const x = hash01(51, i) * WIDTH;
    const inTown = x > TOWN_LEFT - 20 && x < TOWN_RIGHT + 20;
    const y = inTown ? 296 + hash01(52, i) * 8 : 298 + hash01(52, i) * 34;
    if (!inTown && x > 630 && x < 880) continue; // room for the power plants
    layers.ground.append(spruce(x, y, 1.1 + hash01(53, i) * 0.6));
  }

  for (const u of back) layers.town.append(u.el);
  for (const u of houses) layers.town.append(u.el);
  units.push(...back, ...houses);

  // Street lamps.
  const lampGroup = indexOf('lights');
  const lamps: SVGGElement[] = [];
  if (lampGroup >= 0) {
    for (let x = 36; x < WIDTH; x += 84) {
      const lamp = atScale(
        x,
        ROAD_TOP,
        1.3,
        'lamp',
        s('circle', { class: 'lamp-glow', cx: 5, cy: -15, r: 7 }),
        path('M0 0 V-15 H5', 'lamp-pole'),
        s('circle', { class: 'lamp-head', cx: 5, cy: -15, r: 1.9 }),
      );
      lamps.push(lamp);
      layers.street.append(lamp);
    }
  }

  // The tram runs back and forth along the road.
  const tramGroup = indexOf('trams');
  let tram: SVGGElement | null = null;
  const tramLights = new Lights(800);
  let tramX = 120;
  let tramDir = 1;
  let tramRuns = true;
  if (tramGroup >= 0) {
    tram = s(
      'g',
      { class: 'tram' },
      path('M14 -11 L20 -16 H26 L32 -11', 'tram-arm'),
      rect(0, -11, 46, 9.5, 'tram-body', 3),
      rect(0, -4.5, 46, 3, 'tram-skirt', 1.5),
      ...tramLights.grid(4, -9.5, 5, 1, 6, 4, 8, 0),
      s('circle', { class: 'wheel', cx: 9, cy: -1, r: 1.8 }),
      s('circle', { class: 'wheel', cx: 37, cy: -1, r: 1.8 }),
    );
    layers.street.append(tram);
  }
  const placeTram = () => {
    if (tram) {
      setAttr(tram, 'transform', `translate(${tramX.toFixed(1)} ${ROAD_BOTTOM - 2}) scale(1.35)`);
    }
  };
  placeTram();

  return {
    frame(_state, dtMs) {
      if (!tram || still || dtMs <= 0 || !tramRuns) return;
      tramX += tramDir * (dtMs / 1000) * 34;
      if (tramX > WIDTH + 30) tramDir = -1;
      if (tramX < -92) tramDir = 1;
      placeTram();
    },
    minute(state: GameState, light: Light) {
      const { hour, weekend } = state.time;
      const night = Math.min(1, Math.max(0, (light.dark - 0.3) / 0.35));
      for (const u of units) {
        const dead = isDead(state.groups[u.group], u.share);
        toggleClass(u.el, 'dead', dead);
        u.lights.set(dead ? -1 : occupancy(u.kind, hour, weekend) * night);
      }
      const lampsShed = isDead(state.groups[lampGroup], 0.5);
      const lit = night > 0.25 && !lampsShed;
      for (const lamp of lamps) toggleClass(lamp, 'lit', lit);
      if (tram) {
        const stopped = isDead(state.groups[tramGroup], 0.5);
        // Trams sleep in the small hours.
        tramRuns = !stopped && (hour >= 5 || hour < 1);
        toggleClass(tram, 'dead', stopped);
        tramLights.set(stopped ? -1 : tramRuns ? night : night * 0.2);
      }
    },
  };
}
