import type { LevelDef } from '../sim/types';

/** Saved for later: a battery moves midday sun to the evening peak. */
export const l05: LevelDef = {
  id: 'l05',
  seed: 505,
  start: { month: 5, day: 18, hour: 4 },
  hours: 30,
  weather: {
    temp: [[0, 10]],
    cloud: [
      [0, 0.2],
      [14, 0.25],
      [20, 0.5],
      [30, 0.3],
    ],
  },
  forecastError: 0.5,
  consumers: [
    { kind: 'homes', size: 90 },
    { kind: 'offices', size: 35 },
    { kind: 'factory', size: 20 },
    { kind: 'trams', size: 4 },
    { kind: 'lights', size: 3 },
  ],
  plants: [
    { id: 'solar1', kind: 'solar', capacity: 70 },
    { id: 'coal1', kind: 'coal', capacity: 45, on: true },
    { id: 'gas1', kind: 'gas', capacity: 30, on: true },
  ],
  battery: { power: 20, energy: 60, start: 0.3, auto: false },
  events: [],
  features: { money: true, co2: true, forecast: true },
  goals: [
    { type: 'delivered', min: 98 },
    { type: 'profit', min: 62000 },
    { type: 'co2', max: 1500 },
  ],
  tips: ['battery'],
};
