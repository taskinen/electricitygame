import type { LevelDef } from '../sim/types';

/** Cold snap: two days of hard frost with no wind, and imports that cost a fortune. */
export const l08: LevelDef = {
  id: 'l08',
  seed: 808,
  start: { month: 1, day: 19, hour: 4 },
  hours: 48,
  weather: {
    temp: [
      [0, -8],
      [10, -16],
      [20, -24],
      [40, -24],
      [48, -16],
    ],
    wind: [
      [0, 7],
      [10, 3.5],
      [38, 3.5],
      [48, 7],
    ],
    cloud: [[0, 0.25]],
  },
  forecastError: 0.6,
  consumers: [
    { kind: 'homes', size: 160 },
    { kind: 'offices', size: 50 },
    { kind: 'factory', size: 45 },
    { kind: 'datacentre', size: 15 },
    { kind: 'trams', size: 6 },
    { kind: 'hospital', size: 8 },
    { kind: 'icehall', size: 4 },
    { kind: 'lights', size: 4 },
  ],
  plants: [
    { id: 'nuc1', kind: 'nuclear', capacity: 110 },
    { id: 'coal1', kind: 'coal', capacity: 80, on: true },
    { id: 'bio1', kind: 'biomass', capacity: 50 },
    { id: 'gas1', kind: 'gas', capacity: 35 },
    { id: 'gas2', kind: 'gas', capacity: 35 },
    { id: 'hydro1', kind: 'hydro', capacity: 30, reservoir: 150, reservoirStart: 0.8, inflow: 3 },
    { id: 'wind1', kind: 'wind', capacity: 60 },
  ],
  cable: { capacity: 40 },
  demandResponse: { cut: 15, maxMinutes: 120, cooldownMinutes: 240 },
  events: [
    { type: 'priceSpike', at: 22, hours: 20, factor: 2 },
    { type: 'failure', at: 27, hours: 3, plant: 'gas1', warnMinutes: 30 },
  ],
  features: { money: true, co2: true, forecast: true },
  goals: [{ type: 'delivered', min: 98 }, { type: 'noShed' }, { type: 'profit', min: 340000 }],
  tips: ['dr', 'events'],
};
