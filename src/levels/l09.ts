import type { LevelDef } from '../sim/types';

/** Autumn storm: too much wind is as bad as none, and machines break. */
export const l09: LevelDef = {
  id: 'l09',
  seed: 909,
  start: { month: 11, day: 9, hour: 4 },
  hours: 40,
  weather: {
    temp: [[0, 1]],
    wind: [
      [0, 11],
      [8, 15],
      [24, 12],
      [40, 9],
    ],
  },
  forecastError: 0.7,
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
    { id: 'wind1', kind: 'wind', capacity: 40 },
    { id: 'wind2', kind: 'wind', capacity: 40 },
    { id: 'wind3', kind: 'wind', capacity: 40 },
    { id: 'coal1', kind: 'coal', capacity: 70, on: true },
    { id: 'bio1', kind: 'biomass', capacity: 50 },
    { id: 'gas1', kind: 'gas', capacity: 35 },
    { id: 'gas2', kind: 'gas', capacity: 35 },
    { id: 'hydro1', kind: 'hydro', capacity: 40, reservoir: 180, reservoirStart: 0.7, inflow: 6 },
  ],
  battery: { power: 30, energy: 90, start: 0.5, auto: true },
  cable: { capacity: 40 },
  events: [
    { type: 'storm', at: 12, hours: 6 },
    { type: 'failure', at: 28, hours: 4, plant: 'coal1', warnMinutes: 30 },
  ],
  features: { money: true, co2: true, forecast: true },
  goals: [
    { type: 'delivered', min: 98 },
    { type: 'green', min: 70 },
    { type: 'profit', min: 280000 },
  ],
  tips: ['storm', 'batteryAuto'],
};
