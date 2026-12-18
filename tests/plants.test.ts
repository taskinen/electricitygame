import { describe, expect, it } from 'vitest';
import { timeAt } from '../src/sim/clock';
import { createPlant, KIND, minutesUntilOnline, stepPlant, tripPlant } from '../src/sim/plants';
import type { PlantState } from '../src/sim/types';
import { adjustWeather, weatherAt } from '../src/sim/weather';

const noon = timeAt({ month: 6, day: 1, hour: 13 }, 0);
const calm = weatherAt(1, { wind: [[0, 8]], cloud: [[0, 0.2]] }, noon);
const steps = (p: PlantState, n: number, w = calm) => {
  let cost = 0;
  for (let i = 0; i < n; i++) cost += stepPlant(p, w);
  return cost;
};

describe('thermal plants', () => {
  it('starts a gas turbine in ten minutes and charges the start once', () => {
    const p = createPlant({ id: 'g', kind: 'gas', capacity: 40 });
    expect(p.status).toBe('off');
    p.wantOn = true;
    const cost = steps(p, 1);
    expect(p.status).toBe('starting');
    expect(cost).toBe(KIND.gas.startCost * 40);
    expect(steps(p, KIND.gas.startMinutes - 1)).toBe(0);
    expect(p.status).toBe('starting');
    steps(p, 1);
    expect(p.status).toBe('on');
  });

  it('takes hours to start a coal plant', () => {
    const p = createPlant({ id: 'c', kind: 'coal', capacity: 60 });
    p.wantOn = true;
    steps(p, 120);
    expect(p.status).toBe('starting');
    expect(p.output).toBe(0);
    steps(p, 70);
    expect(p.status).toBe('on');
  });

  it('ramps no faster than the plant kind allows', () => {
    const p = createPlant({ id: 'c', kind: 'coal', capacity: 100, on: true, level: 0.4 });
    p.target = 1;
    steps(p, 10);
    expect(p.output).toBeCloseTo(40 + 10 * KIND.coal.rampPerMin * 100);
    const g = createPlant({ id: 'g', kind: 'gas', capacity: 100, on: true, level: 0.2 });
    g.target = 1;
    steps(g, 10);
    expect(g.output).toBeCloseTo(100);
  });

  it('never runs below its minimum load', () => {
    const p = createPlant({ id: 'c', kind: 'coal', capacity: 100, on: true, level: 0.8 });
    p.target = 0;
    steps(p, 200);
    expect(p.output).toBeCloseTo(KIND.coal.minLoad * 100);
  });

  it('runs down before it is off', () => {
    const p = createPlant({ id: 'g', kind: 'gas', capacity: 50, on: true, level: 1 });
    p.wantOn = false;
    steps(p, 1);
    expect(p.status).toBe('stopping');
    steps(p, 30);
    expect(p.status).toBe('off');
    expect(p.output).toBe(0);
  });

  it('stays off after a trip until it is started again', () => {
    const p = createPlant({ id: 'g', kind: 'gas', capacity: 50, on: true, level: 1 });
    tripPlant(p, 'tripped', KIND.gas.tripLock);
    expect(p.output).toBe(0);
    expect(p.wantOn).toBe(false);
    expect(minutesUntilOnline(p)).toBe(KIND.gas.tripLock + KIND.gas.startMinutes);
    steps(p, KIND.gas.tripLock - 1);
    expect(p.status).toBe('tripped');
    steps(p, 30);
    expect(p.status).toBe('off');
    p.wantOn = true;
    steps(p, KIND.gas.startMinutes + 1);
    expect(p.status).toBe('on');
  });

  it('comes back by itself after a repair', () => {
    const p = createPlant({ id: 'g', kind: 'gas', capacity: 50, on: true, level: 1 });
    tripPlant(p, 'failed', 60);
    expect(p.wantOn).toBe(true);
    steps(p, 60 + KIND.gas.startMinutes + 2);
    expect(p.status).toBe('on');
  });

  it('lets wind and solar return after a trip without a switch', () => {
    const p = createPlant({ id: 'w', kind: 'wind', capacity: 40 });
    tripPlant(p, 'tripped', KIND.wind.tripLock);
    steps(p, KIND.wind.tripLock + 30, adjustWeather(calm, { wind: 13 }));
    expect(p.status).toBe('on');
    expect(p.output).toBeGreaterThan(30);
  });

  it('keeps nuclear running: it has no switch', () => {
    expect(KIND.nuclear.switchable).toBe(false);
    const p = createPlant({ id: 'n', kind: 'nuclear', capacity: 100 });
    expect(p.status).toBe('on');
    expect(p.output).toBeGreaterThanOrEqual(KIND.nuclear.minLoad * 100);
  });
});

describe('weather-driven plants', () => {
  it('follows the wind and stops in a storm until it has passed', () => {
    const p = createPlant({ id: 'w', kind: 'wind', capacity: 60 });
    steps(p, 30, adjustWeather(calm, { wind: 13 }));
    expect(p.output).toBeCloseTo(60);
    steps(p, 1, adjustWeather(calm, { wind: 26 }));
    expect(p.stormStop).toBe(true);
    expect(p.output).toBe(0);
    steps(p, 1, adjustWeather(calm, { wind: 23 }));
    expect(p.output).toBe(0);
    steps(p, 30, adjustWeather(calm, { wind: 21 }));
    expect(p.stormStop).toBe(false);
    expect(p.output).toBeCloseTo(60);
  });

  it('respects the limit the player sets', () => {
    const p = createPlant({ id: 'w', kind: 'wind', capacity: 60 });
    const windy = adjustWeather(calm, { wind: 13 });
    steps(p, 30, windy);
    p.target = 0.5;
    steps(p, 30, windy);
    expect(p.output).toBeCloseTo(30);
    expect(p.available).toBeCloseTo(60);
  });

  it('gives no solar power at night', () => {
    const night = timeAt({ month: 12, day: 1, hour: 23 }, 0);
    const p = createPlant({ id: 's', kind: 'solar', capacity: 50 });
    steps(p, 5, weatherAt(1, undefined, night));
    expect(p.output).toBe(0);
  });
});

describe('hydro', () => {
  it('empties its reservoir and then gives only the inflow', () => {
    const spec = {
      id: 'h',
      kind: 'hydro' as const,
      capacity: 40,
      reservoir: 20,
      reservoirStart: 1,
      inflow: 5,
    };
    const p = createPlant(spec);
    const dry = { ...calm, precip: 0 };
    p.target = 1;
    steps(p, 10, dry);
    expect(p.output).toBeCloseTo(40);
    expect(p.reservoir).toBeLessThan(20);
    steps(p, 120, dry);
    expect(p.reservoir).toBeCloseTo(0, 1);
    expect(p.output).toBeCloseTo(5, 0);
  });

  it('fills again when it is not used, faster in the rain', () => {
    const spec = {
      id: 'h',
      kind: 'hydro' as const,
      capacity: 40,
      reservoir: 100,
      reservoirStart: 0.5,
      inflow: 6,
    };
    const dry = createPlant(spec);
    const wet = createPlant(spec);
    steps(dry, 60, { ...calm, precip: 0 });
    steps(wet, 60, { ...calm, precip: 1 });
    expect(dry.reservoir).toBeCloseTo(56);
    expect(wet.reservoir).toBeGreaterThan(dry.reservoir + 5);
  });
});
