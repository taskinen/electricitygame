import type { LevelDef } from '../sim/types';

/** Water power: fast and free, but the reservoir is not bottomless. */
export const l06: LevelDef = {
  id: 'l06',
  seed: 606,
  start: { month: 9, day: 14, hour: 4 },
  hours: 36,
  weather: {
    temp: [[0, 10]],
    wind: [
      [0, 9],
      [10, 11],
      [16, 5],
      [26, 4],
      [36, 8],
    ],
  },
  forecastError: 0.6,
  consumers: [
    { kind: 'homes', size: 100 },
    { kind: 'offices', size: 35 },
    { kind: 'factory', size: 25 },
    { kind: 'trams', size: 4 },
    { kind: 'hospital', size: 5 },
    { kind: 'lights', size: 3 },
  ],
  plants: [
    { id: 'hydro1', kind: 'hydro', capacity: 50, reservoir: 300, reservoirStart: 0.7, inflow: 8 },
    { id: 'wind1', kind: 'wind', capacity: 60 },
    { id: 'coal1', kind: 'coal', capacity: 50, on: true },
    { id: 'gas1', kind: 'gas', capacity: 30 },
  ],
  events: [],
  features: { money: true, co2: true, forecast: true },
  goals: [{ type: 'delivered', min: 97 }, { type: 'noShed' }, { type: 'profit', min: 92000 }],
  tips: ['hydro'],
};
