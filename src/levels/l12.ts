import type { LevelDef } from '../sim/types';

/** Christmas Eve: hams in every oven, hard frost, and something breaks. */
export const l12: LevelDef = {
  id: 'l12',
  seed: 1212,
  start: { month: 12, day: 23, hour: 12 },
  hours: 36,
  weather: {
    temp: [
      [0, -10],
      [12, -18],
      [24, -22],
      [36, -20],
    ],
    wind: [
      [0, 8],
      [12, 5],
      [24, 4],
      [36, 6],
    ],
    cloud: [[0, 0.35]],
  },
  forecastError: 0.8,
  consumers: [
    { kind: 'homes', size: 180 },
    { kind: 'offices', size: 55 },
    { kind: 'factory', size: 45 },
    { kind: 'datacentre', size: 20 },
    { kind: 'trams', size: 6 },
    { kind: 'hospital', size: 8 },
    { kind: 'icehall', size: 4 },
    { kind: 'lights', size: 4 },
  ],
  plants: [
    { id: 'nuc1', kind: 'nuclear', capacity: 110 },
    { id: 'bio1', kind: 'biomass', capacity: 50, on: true },
    { id: 'coal1', kind: 'coal', capacity: 80, on: true },
    { id: 'wind1', kind: 'wind', capacity: 55 },
    { id: 'wind2', kind: 'wind', capacity: 55 },
    { id: 'hydro1', kind: 'hydro', capacity: 40, reservoir: 200, reservoirStart: 0.7, inflow: 4 },
    { id: 'gas1', kind: 'gas', capacity: 40 },
    { id: 'gas2', kind: 'gas', capacity: 40 },
  ],
  battery: { power: 30, energy: 90, start: 0.5, auto: true },
  cable: { capacity: 40 },
  boiler: { capacity: 20 },
  demandResponse: { cut: 15, maxMinutes: 120, cooldownMinutes: 240 },
  events: [
    { type: 'ham', at: 9, hours: 13 },
    { type: 'holiday', at: 12, hours: 24 },
    { type: 'failure', at: 19, hours: 4, plant: 'bio1' },
    { type: 'cableFault', at: 28, hours: 3 },
  ],
  features: { money: true, co2: true, forecast: true },
  goals: [{ type: 'delivered', min: 98.5 }, { type: 'noShed' }, { type: 'profit', min: 310000 }],
  tips: ['ham'],
};
