/** Producer models: parameters per plant kind and the per-minute state machine. */

import { clamp } from './rng';
import type { PlantKind, PlantSpec, PlantState } from './types';
import type { Weather } from './weather';

export interface KindParams {
  /** thermal: start-up and ramping; hydro: reservoir; weather: follows wind or sun. */
  dispatch: 'thermal' | 'hydro' | 'weather';
  /** Player can switch the plant on and off. */
  switchable: boolean;
  /** Lowest stable output as a share of capacity. */
  minLoad: number;
  /** Game minutes from the start command to synchronising. */
  startMinutes: number;
  /** Share of capacity the output can change per game minute. */
  rampPerMin: number;
  /** Running cost in euro/MWh, fuel and emission allowances included. */
  cost: number;
  /** Euro per MW of capacity for each start. */
  startCost: number;
  /** Tonnes of CO2 per MWh. */
  co2: number;
  /** How much spinning mass the plant adds; slows frequency changes. */
  inertia: number;
  /** Game minutes a plant stays locked out after a protection trip. */
  tripLock: number;
}

export const KIND: Record<PlantKind, KindParams> = {
  gas: {
    dispatch: 'thermal',
    switchable: true,
    minLoad: 0.2,
    startMinutes: 10,
    rampPerMin: 0.08,
    cost: 92,
    startCost: 8,
    co2: 0.45,
    inertia: 1,
    tripLock: 20,
  },
  coal: {
    dispatch: 'thermal',
    switchable: true,
    minLoad: 0.4,
    startMinutes: 180,
    rampPerMin: 0.01,
    cost: 42,
    startCost: 30,
    co2: 0.85,
    inertia: 1.2,
    tripLock: 60,
  },
  biomass: {
    dispatch: 'thermal',
    switchable: true,
    minLoad: 0.4,
    startMinutes: 150,
    rampPerMin: 0.012,
    cost: 58,
    startCost: 25,
    co2: 0.03,
    inertia: 1.2,
    tripLock: 60,
  },
  nuclear: {
    dispatch: 'thermal',
    switchable: false,
    minLoad: 0.6,
    startMinutes: 720,
    rampPerMin: 0.003,
    cost: 14,
    startCost: 0,
    co2: 0,
    inertia: 1.5,
    tripLock: 1440,
  },
  hydro: {
    dispatch: 'hydro',
    switchable: false,
    minLoad: 0,
    startMinutes: 0,
    rampPerMin: 0.34,
    cost: 3,
    startCost: 0,
    co2: 0,
    inertia: 1,
    tripLock: 15,
  },
  wind: {
    dispatch: 'weather',
    switchable: false,
    minLoad: 0,
    startMinutes: 0,
    rampPerMin: 0.2,
    cost: 4,
    startCost: 0,
    co2: 0,
    inertia: 0,
    tripLock: 30,
  },
  solar: {
    dispatch: 'weather',
    switchable: false,
    minLoad: 0,
    startMinutes: 0,
    rampPerMin: 0.2,
    cost: 3,
    startCost: 0,
    co2: 0,
    inertia: 0,
    tripLock: 30,
  },
};

/** Order in which over-frequency protection disconnects plants. */
export const TRIP_ORDER: readonly PlantKind[] = [
  'solar',
  'wind',
  'gas',
  'hydro',
  'biomass',
  'coal',
  'nuclear',
];

/** Wind turbines restart only after the storm has clearly passed. */
const STORM_STOP = 25;
const STORM_RESTART = 22;

export function createPlant(spec: PlantSpec): PlantState {
  const k = KIND[spec.kind];
  const on = spec.on ?? !k.switchable;
  const defaultLevel = k.dispatch === 'weather' ? 1 : k.dispatch === 'hydro' ? 0 : k.minLoad;
  const target = clamp(spec.level ?? defaultLevel, k.minLoad, 1);
  return {
    spec,
    status: on ? 'on' : 'off',
    wantOn: on,
    target,
    output: on && k.dispatch === 'thermal' ? target * spec.capacity : 0,
    available: 0,
    startLeft: 0,
    lockLeft: 0,
    reservoir: (spec.reservoir ?? 0) * (spec.reservoirStart ?? 0.6),
    stormStop: false,
  };
}

function approach(current: number, goal: number, maxStep: number): number {
  if (current < goal) return Math.min(goal, current + maxStep);
  return Math.max(goal, current - maxStep);
}

/**
 * Advance one plant by one game minute. Returns the start-up cost charged
 * during this minute (0 most of the time).
 */
export function stepPlant(p: PlantState, weather: Weather): number {
  const k = KIND[p.spec.kind];
  const cap = p.spec.capacity;
  let startCost = 0;

  if (p.lockLeft > 0) p.lockLeft -= 1;

  if (p.status === 'tripped' || p.status === 'failed') {
    p.output = 0;
    p.available = 0;
    if (p.lockLeft > 0) return 0;
    p.status = k.dispatch === 'thermal' ? 'off' : 'on';
    if (k.dispatch !== 'thermal') return 0;
  }

  if (k.dispatch === 'weather') {
    let factor = p.spec.kind === 'wind' ? weather.windFactor : weather.solarFactor;
    if (p.spec.kind === 'wind') {
      if (weather.wind >= STORM_STOP) p.stormStop = true;
      else if (weather.wind < STORM_RESTART) p.stormStop = false;
      if (p.stormStop) factor = 0;
    }
    p.available = cap * factor;
    const goal = Math.min(p.available, p.target * cap);
    // Weather moves the output directly; only the player's limit changes are ramped.
    p.output = goal < p.output ? goal : approach(p.output, goal, k.rampPerMin * cap);
    return 0;
  }

  if (k.dispatch === 'hydro') {
    const inflow = (p.spec.inflow ?? 0) * (1 + 2 * weather.precip);
    // What the water allows during this minute, in MW.
    p.available = Math.min(cap, p.reservoir * 60 + inflow);
    const goal = Math.min(p.available, p.target * cap);
    p.output = approach(p.output, goal, k.rampPerMin * cap);
    if (p.output > p.available) p.output = p.available;
    p.reservoir = clamp(p.reservoir + (inflow - p.output) / 60, 0, p.spec.reservoir ?? 0);
    return 0;
  }

  // Thermal plants.
  p.available = p.status === 'on' ? cap : 0;
  switch (p.status) {
    case 'off':
      p.output = 0;
      if (p.wantOn) {
        p.status = 'starting';
        p.startLeft = k.startMinutes;
        startCost = k.startCost * cap;
      }
      break;
    case 'starting':
      if (!p.wantOn) {
        p.status = 'off';
        p.startLeft = 0;
        break;
      }
      p.startLeft -= 1;
      if (p.startLeft <= 0) {
        p.startLeft = 0;
        p.status = 'on';
      }
      break;
    case 'on':
      if (!p.wantOn) {
        p.status = 'stopping';
        break;
      }
      p.output = approach(p.output, clamp(p.target, k.minLoad, 1) * cap, k.rampPerMin * cap);
      break;
    case 'stopping':
      if (p.wantOn) {
        p.status = 'on';
        break;
      }
      p.output = approach(p.output, 0, k.rampPerMin * cap * 2);
      if (p.output <= 0) p.status = 'off';
      break;
  }
  return startCost;
}

/** Put a plant straight at its setpoint, without ramping. Used when a level starts. */
export function settlePlant(p: PlantState, weather: Weather): void {
  const k = KIND[p.spec.kind];
  const cap = p.spec.capacity;
  if (k.dispatch === 'weather') {
    const factor = p.spec.kind === 'wind' ? weather.windFactor : weather.solarFactor;
    p.available = cap * factor;
    p.output = Math.min(p.available, p.target * cap);
  } else if (k.dispatch === 'hydro') {
    p.available = Math.min(cap, p.reservoir * 60 + (p.spec.inflow ?? 0));
    p.output = Math.min(p.available, p.target * cap);
  } else {
    p.available = p.status === 'on' ? cap : 0;
    p.output = p.status === 'on' ? clamp(p.target, k.minLoad, 1) * cap : 0;
  }
}

/** Disconnect a plant at once: protection trip or equipment failure. */
export function tripPlant(p: PlantState, status: 'tripped' | 'failed', lockMinutes: number): void {
  // After a protection trip a plant with a switch waits for the operator to
  // start it again. A repaired plant comes back by itself.
  if (status === 'tripped' && KIND[p.spec.kind].switchable) p.wantOn = false;
  p.status = status;
  p.output = 0;
  p.available = 0;
  p.startLeft = 0;
  p.lockLeft = Math.max(p.lockLeft, lockMinutes);
}

/** Minutes until a plant that is off, starting or locked out could deliver power. */
export function minutesUntilOnline(p: PlantState): number {
  const k = KIND[p.spec.kind];
  if (p.status === 'on' || p.status === 'stopping') return 0;
  if (p.status === 'starting') return p.startLeft;
  if (k.dispatch !== 'thermal') return p.lockLeft;
  return p.lockLeft + k.startMinutes;
}
