import type { LevelDef } from '../sim/types';

/** Baseload: a nuclear unit that cannot follow demand, and a town that empties for Midsummer. */
export const l07: LevelDef = {
  id: 'l07',
  seed: 707,
  start: { month: 6, day: 24, hour: 12 },
  hours: 36,
  weather: {
    temp: [[0, 19]],
    cloud: [
      [0, 0.3],
      [12, 0.4],
      [20, 0.1],
      [36, 0.2],
    ],
    wind: [
      [0, 6],
      [14, 8],
      [22, 10],
      [36, 7],
    ],
  },
  forecastError: 0.6,
  consumers: [
    { kind: 'homes', size: 150 },
    { kind: 'offices', size: 50 },
    { kind: 'factory', size: 40 },
    { kind: 'datacentre', size: 15 },
    { kind: 'trams', size: 6 },
    { kind: 'hospital', size: 6 },
    { kind: 'lights', size: 3 },
  ],
  plants: [
    { id: 'nuc1', kind: 'nuclear', capacity: 100 },
    { id: 'solar1', kind: 'solar', capacity: 70 },
    { id: 'wind1', kind: 'wind', capacity: 40 },
    { id: 'hydro1', kind: 'hydro', capacity: 40, reservoir: 200, reservoirStart: 0.6, inflow: 6 },
    { id: 'gas1', kind: 'gas', capacity: 30 },
  ],
  cable: { capacity: 40 },
  events: [{ type: 'midsummer', at: 12, hours: 24 }],
  features: { money: true, co2: true, forecast: true },
  goals: [{ type: 'delivered', min: 98 }, { type: 'noTrips' }, { type: 'profit', min: 205000 }],
  tips: ['nuclear', 'cable'],
};
