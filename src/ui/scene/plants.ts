/** Power plants, storage and the controllable loads of the level. */

import { hash01 } from '../../sim/rng';
import type { GameState, LevelDef, PlantSpec, PlantState } from '../../sim/types';
import { s, setAttr, toggleClass } from '../dom';
import { plantName } from '../names';
import {
  at,
  atScale,
  farY,
  kindStrip,
  type Layers,
  Lights,
  path,
  poly,
  rect,
  type Smoke,
  smoke,
  statusMark,
} from './parts';
import type { Part } from './sky';

/** One drawn plant and how it follows the simulation. */
interface Drawn {
  id: string;
  el: SVGGElement;
  width: number;
  minute(p: PlantState, state: GameState, night: number): void;
  frame?(p: PlantState, dtMs: number): void;
}

const PLANT_ROW = 330;
const THERMAL_LEFT = 640;
const THERMAL_RIGHT = 884;
/** Plants are drawn this much larger than their own coordinates, room permitting. */
const THERMAL_SCALE = 1.4;

function group(level: LevelDef, spec: PlantSpec): SVGGElement {
  return s('g', { class: `plant plant-${spec.kind}` }, s('title', {}, plantName(level, spec.id)));
}

function share(p: PlantState): number {
  return p.spec.capacity > 0 ? p.output / p.spec.capacity : 0;
}

/** Common part of every plant's update: status for the stylesheet. */
function setStatus(el: SVGGElement, p: PlantState): void {
  setAttr(el, 'data-status', p.status);
}

function thermal(level: LevelDef, spec: PlantSpec, seed: number): Drawn {
  const el = group(level, spec);
  const lights = new Lights(seed);
  let plume: Smoke;
  let width: number;
  if (spec.kind === 'coal') {
    width = 80;
    plume = smoke(45.5, -90, 6.5, 'smoke-dark');
    el.append(
      plume.el,
      path('M0 0 Q11 -16 24 0 Z', 'pile-coal'),
      path('M19 -8 L34 -35', 'conveyor'),
      rect(42, -90, 7, 44, 'stack'),
      rect(42, -90, 7, 4, 'band'),
      rect(42, -78, 7, 4, 'band'),
      rect(32, -48, 26, 48, 'concrete'),
      rect(58, -23, 22, 23, 'wall-c'),
      ...lights.grid(36, -42, 3, 3, 4, 5, 7, 11),
      ...lights.grid(62, -18, 2, 2, 5, 5, 9, 9),
      kindStrip(0, 3, 80, 'coal'),
      statusMark(20, -62),
    );
  } else if (spec.kind === 'biomass') {
    width = 72;
    plume = smoke(47, -70, 5.5);
    el.append(
      plume.el,
      path('M0 0 Q9 -12 20 0 Z', 'pile-wood'),
      rect(22, -30, 11, 30, 'metal', 5),
      rect(44, -70, 6, 30, 'stack'),
      rect(36, -40, 22, 40, 'wall-b'),
      rect(36, -40, 22, 3.5, 'bio-stripe'),
      rect(58, -19, 14, 19, 'wall-c'),
      ...lights.grid(40, -32, 2, 3, 5, 5, 9, 10),
      lights.window(61, -14, 8, 5),
      kindStrip(0, 3, 72, 'biomass'),
      statusMark(12, -52),
    );
  } else {
    width = 52;
    plume = smoke(25, -42, 4.5, 'smoke-light');
    el.append(
      plume.el,
      rect(21, -42, 8, 26, 'stack'),
      rect(0, -17, 32, 17, 'metal'),
      rect(4, -23, 11, 6, 'wall-c'),
      path('M36 0 V-4 M48 0 V-4', 'tank-leg'),
      s('circle', { class: 'tank', cx: 42, cy: -10, r: 8 }),
      ...lights.grid(4, -12, 2, 1, 6, 5, 9, 0),
      kindStrip(0, 3, 52, 'gas'),
      statusMark(8, -38),
    );
  }
  return {
    id: spec.id,
    el,
    width,
    minute(p, state, night) {
      setStatus(el, p);
      // A starting plant already burns fuel and smokes a little.
      const burning = p.status === 'starting' ? 0.25 : share(p);
      plume.set(burning, state.weather.wind);
      const awake = p.status === 'on' || p.status === 'starting' || p.status === 'stopping';
      lights.set(awake ? night * 0.9 : night * 0.15);
    },
  };
}

function nuclear(level: LevelDef, spec: PlantSpec): Drawn {
  const el = group(level, spec);
  const lights = new Lights(900);
  el.append(
    rect(86, -66, 4, 66, 'stack'),
    s('circle', { class: 'beacon', cx: 88, cy: -68, r: 1.8 }),
    rect(0, -21, 46, 21, 'wall-a'),
    rect(0, -21, 46, 3, 'wall-c'),
    rect(46, -34, 36, 34, 'concrete'),
    path('M48 -34 A16 16 0 0 1 80 -34 Z', 'dome'),
    ...lights.grid(4, -14, 5, 1, 5, 5, 8.2, 0),
    ...lights.grid(52, -12, 3, 1, 5, 5, 9, 0),
    kindStrip(0, 3, 92, 'nuclear'),
    statusMark(22, -36),
  );
  return {
    id: spec.id,
    el,
    width: 92,
    minute(p, _state, night) {
      setStatus(el, p);
      lights.set(p.status === 'on' ? night : night * 0.3);
    },
  };
}

function hydro(level: LevelDef, spec: PlantSpec, layers: Layers): Drawn {
  const el = group(level, spec);
  // A lake in a valley, held back by a wall with the power house at its foot.
  const water = s('ellipse', { class: 'water', cx: 0, cy: 0, rx: 60, ry: 6 });
  const jet = path('M-4 22 Q-5 30 -8 38 H8 Q5 30 4 22 Z', 'foam');
  el.append(
    s('ellipse', { class: 'mud', cx: 0, cy: 0, rx: 61, ry: 6.6 }),
    water,
    path('M-70 40 Q-62 -14 -34 2 L-30 40 Z', 'hill-near'),
    path('M70 40 Q62 -14 34 2 L30 40 Z', 'hill-near'),
    path('M-36 1 Q0 9 36 1 L30 40 H-30 Z', 'concrete'),
    path('M-36 1 Q0 9 36 1', 'dam-crest'),
    path('M-18 6 L-16 40 M0 8 V40 M18 6 L16 40', 'dam-rib'),
    rect(-10, 24, 20, 16, 'wall-c'),
    rect(-11, 22, 22, 3, 'roof'),
    jet,
    kindStrip(-26, 43, 52, 'hydro'),
    statusMark(0, -16),
  );
  setAttr(el, 'transform', 'translate(84 250) scale(1.2)');
  // The river runs from the dam under the road and out of the picture.
  layers.ground.append(
    path(
      'M72 292 C66 314 38 330 32 352 S16 384 4 400 H42 C50 384 60 370 62 352 S90 314 96 292 Z',
      'water',
    ),
  );
  let lastFill = -1;
  return {
    id: spec.id,
    el,
    width: 124,
    minute(p) {
      setStatus(el, p);
      const fill = spec.reservoir ? Math.min(1, Math.max(0, p.reservoir / spec.reservoir)) : 1;
      if (Math.abs(fill - lastFill) > 0.004) {
        lastFill = fill;
        const k = 0.35 + 0.65 * fill;
        setAttr(water, 'rx', (60 * k).toFixed(1));
        setAttr(water, 'ry', (9 * k).toFixed(1));
      }
      jet.style.opacity = share(p) > 0.02 ? (0.4 + 0.6 * share(p)).toFixed(2) : '0';
    },
  };
}

function windFarm(
  level: LevelDef,
  spec: PlantSpec,
  index: number,
  farms: number,
  still: boolean,
): Drawn {
  const el = group(level, spec);
  const count = farms >= 3 ? 2 : 3;
  // Farms share the ridge from left to right.
  const span = 430 / farms;
  const left = 190 + index * span;
  const rotors: SVGGElement[] = [];
  let midX = 0;
  for (let i = 0; i < count; i++) {
    const x =
      left +
      18 +
      (i * (span - 50)) / Math.max(1, count - 1) +
      (hash01(61, index * 7 + i) - 0.5) * 10;
    const base = farY(x) + 2;
    const height = 66 + hash01(62, index * 7 + i) * 18;
    const rotor = s('g', { class: 'rotor' });
    for (let b = 0; b < 3; b++) {
      rotor.append(
        s('path', {
          class: 'blade',
          d: 'M0 0 L2.2 -4 L0.6 -31 L-0.9 -4 Z',
          transform: `rotate(${b * 120})`,
        }),
      );
    }
    rotor.append(s('circle', { class: 'hub', r: 2.6 }));
    rotors.push(rotor);
    el.append(
      at(
        x,
        base,
        'turbine',
        poly(`-1.7,0 1.7,0 0.9,${-height} -0.9,${-height}`, 'tower'),
        rect(-3, -height - 2, 7, 4, 'tower', 2),
        s('g', { transform: `translate(0 ${-height})` }, rotor),
      ),
    );
    midX += x / count;
  }
  el.append(statusMark(midX, farY(midX) - 124));
  let angle = hash01(63, index) * 120;
  let speed = 0;
  const turn = () => {
    rotors.forEach((r, i) => {
      setAttr(r, 'transform', `rotate(${((angle + i * 37) % 360).toFixed(1)})`);
    });
  };
  turn();
  return {
    id: spec.id,
    el,
    width: span,
    minute(p, state) {
      setStatus(el, p);
      const turning = p.status === 'on' && !p.stormStop && p.available > 0.01 && p.target > 0.01;
      // Degrees per second: lazy in a light wind, brisk at rated power.
      speed = turning ? 40 + 150 * Math.min(1, state.weather.wind / 13) : 0;
      toggleClass(el, 'storm', p.stormStop);
      // With motion turned off the blades cannot show that the farm runs.
      if (still) toggleClass(el, 'idle', !turning);
    },
    frame(_p, dtMs) {
      if (still || speed === 0 || dtMs <= 0) return;
      angle = (angle + (speed * dtMs) / 1000) % 360;
      turn();
    },
  };
}

function solarField(level: LevelDef, spec: PlantSpec, index: number): Drawn {
  const el = group(level, spec);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      const x = i * 17 + row * 6;
      const y = -20 + row * 15;
      el.append(
        path(`M${x} ${y} h13 l4 -8 h-13 Z`, 'panel'),
        path(`M${x + 6.5} ${y} l4 -8 M${x + 2} ${y - 4} h13`, 'panel-line'),
        path(`M${x + 3} ${y} v3 M${x + 11} ${y} v3`, 'panel-leg'),
      );
    }
  }
  el.append(kindStrip(32, -1, 50, 'solar'), statusMark(56, -40));
  setAttr(el, 'transform', `translate(${66 + index * 165} 397) scale(1.3)`);
  return {
    id: spec.id,
    el,
    width: 140,
    minute(p, state) {
      setStatus(el, p);
      toggleClass(el, 'sunny', state.weather.solarFactor > 0.25 && p.status === 'on');
    },
  };
}

/** A lattice pylon; its cross arm ends 16 to each side, 55 above the foot. */
function pylon(x: number, y: number): SVGGElement {
  return atScale(
    x,
    y,
    1.25,
    'pylon',
    path(
      'M-8 0 L-1.5 -56 H1.5 L8 0 M-6 -14 L6 -14 M-4.4 -28 L4.4 -28 M-6 -14 L4.4 -28 M6 -14 L-4.4 -28 M-13 -44 H13 M-10 -34 H10 M-13 -44 L-1.5 -50 M13 -44 L1.5 -50',
      'lattice',
    ),
  );
}

export function createPlants(level: LevelDef, layers: Layers, still: boolean): Part {
  const drawn: Drawn[] = [];

  // Thermal plants stand in a row on the industrial side of town.
  const thermals = level.plants
    .filter((p) => p.kind === 'coal' || p.kind === 'biomass' || p.kind === 'gas')
    .map((spec, i) => thermal(level, spec, 850 + i));
  const total = thermals.reduce((a, d) => a + d.width, 0);
  const room = THERMAL_RIGHT - THERMAL_LEFT;
  const gap =
    thermals.length > 1 ? Math.min(16, Math.max(4, (room - total) / (thermals.length - 1))) : 0;
  const scale = Math.min(THERMAL_SCALE, room / (total + gap * (thermals.length - 1)));
  let x = THERMAL_RIGHT - (total + gap * (thermals.length - 1)) * scale;
  for (const d of thermals) {
    setAttr(
      d.el,
      'transform',
      `translate(${x.toFixed(1)} ${PLANT_ROW}) scale(${scale.toFixed(3)})`,
    );
    x += (d.width + gap) * scale;
    layers.town.append(d.el);
    drawn.push(d);
  }

  const farms = level.plants.filter((p) => p.kind === 'wind');
  farms.forEach((spec, i) => {
    const d = windFarm(level, spec, i, farms.length, still);
    layers.ridge.append(d.el);
    drawn.push(d);
  });

  level.plants
    .filter((p) => p.kind === 'solar')
    .forEach((spec, i) => {
      const d = solarField(level, spec, i);
      layers.front.append(d.el);
      drawn.push(d);
    });

  for (const spec of level.plants) {
    if (spec.kind === 'nuclear') {
      const d = nuclear(level, spec);
      setAttr(d.el, 'transform', 'translate(886 298) scale(1.2)');
      layers.shore.append(d.el);
      drawn.push(d);
    } else if (spec.kind === 'hydro') {
      const d = hydro(level, spec, layers);
      layers.shore.append(d.el);
      drawn.push(d);
    }
  }

  // Battery: containers with a charge gauge each.
  const gauges: SVGRectElement[] = [];
  let battery: SVGGElement | null = null;
  if (level.battery) {
    battery = s('g', { class: 'battery', transform: 'translate(430 392) scale(1.3)' });
    for (let i = 0; i < 3; i++) {
      const gauge = rect(i * 31 + 3, -9, 0, 4, 'batt-fill', 1);
      gauges.push(gauge);
      battery.append(
        rect(i * 31, -14, 27, 14, 'container', 1.5),
        rect(i * 31 + 3, -9, 21, 4, 'batt-track', 1),
        gauge,
      );
    }
    battery.append(kindStrip(20, 3, 46, 'battery'));
    layers.front.append(battery);
  }

  // Car park with chargers.
  let cars: SVGGElement | null = null;
  if (level.ev) {
    cars = s('g', { class: 'carpark', transform: 'translate(262 395) scale(1.25)' });
    cars.append(rect(-4, -30, 118, 30, 'tarmac', 2));
    for (let i = 0; i < 6; i++) {
      const cx = 4 + i * 18;
      cars.append(
        path(`M${cx - 3} -28 V-12`, 'bay'),
        at(
          cx,
          -15,
          'car',
          rect(0, -4.5, 12, 4.5, 'car-body', 1.5),
          rect(2.5, -7.5, 7, 3.5, 'car-top', 1.5),
        ),
        rect(cx + 5, -27, 1.6, 6, 'charger'),
        s('circle', { class: 'charge-light', cx: cx + 5.8, cy: -28, r: 1.5 }),
      );
    }
    layers.front.append(cars);
  }

  // Electric boiler with its heat storage tank.
  let boiler: SVGGElement | null = null;
  let steam: Smoke | null = null;
  if (level.boiler) {
    steam = smoke(8, -20, 3.5, 'smoke-light');
    boiler = s('g', { class: 'boiler', transform: 'translate(578 393) scale(1.3)' });
    boiler.append(
      steam.el,
      rect(0, -17, 26, 17, 'wall-b'),
      poly('-1,-17 13,-23 27,-17', 'roof'),
      rect(30, -34, 15, 34, 'heat-tank', 4),
      rect(30, -34, 15, 34, 'heat-glow', 4),
      path('M26 -6 H30', 'pipe'),
    );
    layers.front.append(boiler);
  }

  // Cable to the neighbouring grid: a substation and pylons leading out of the picture.
  let cable: SVGGElement | null = null;
  if (level.cable) {
    const wire = 'M873 369 L911.7 337 L967.7 333 L1004 331';
    cable = s('g', { class: 'cable' });
    cable.append(
      rect(862, 373, 36, 19, 'fence', 1),
      rect(868, 377, 10, 13, 'metal', 1),
      rect(882, 377, 10, 13, 'metal', 1),
      path('M873 377 V369 M887 377 V369', 'lattice'),
      pylon(928, 392),
      pylon(984, 388),
      path(wire, 'wire'),
      path('M887 369 L944.3 337 L1000.3 333 L1010 332', 'wire'),
      path(wire, 'flow'),
      kindStrip(905, 394, 46, 'import'),
      statusMark(928, 312),
    );
    layers.front.append(cable);
  }

  const byId = (state: GameState, id: string) => state.plants.find((p) => p.spec.id === id);

  return {
    frame(state, dtMs) {
      for (const d of drawn) {
        if (!d.frame) continue;
        const p = byId(state, d.id);
        if (p) d.frame(p, dtMs);
      }
    },
    minute(state, light) {
      const night = Math.min(1, Math.max(0, (light.dark - 0.3) / 0.35));
      for (const d of drawn) {
        const p = byId(state, d.id);
        if (p) d.minute(p, state, night);
      }
      if (battery && state.battery) {
        const b = state.battery;
        const soc = b.spec.energy > 0 ? b.energy / b.spec.energy : 0;
        for (const g of gauges)
          setAttr(g, 'width', (21 * Math.min(1, Math.max(0, soc))).toFixed(1));
        setAttr(battery, 'data-flow', b.flow > 0.05 ? 'out' : b.flow < -0.05 ? 'in' : 'idle');
      }
      if (cars && state.ev) {
        toggleClass(cars, 'plugged', state.ev.plugged);
        toggleClass(cars, 'charging', state.ev.load > 0.05);
      }
      if (boiler && steam && state.boiler) {
        const on =
          state.boiler.spec.capacity > 0 ? state.boiler.load / state.boiler.spec.capacity : 0;
        steam.set(on, state.weather.wind);
        toggleClass(boiler, 'heating', on > 0.02);
      }
      if (cable && state.cable) {
        const c = state.cable;
        const flow =
          c.faultLeft > 0 ? 'fault' : c.flow > 0.05 ? 'in' : c.flow < -0.05 ? 'out' : 'idle';
        setAttr(cable, 'data-flow', flow);
        setAttr(cable, 'data-status', c.faultLeft > 0 ? 'failed' : 'on');
      }
    },
  };
}
