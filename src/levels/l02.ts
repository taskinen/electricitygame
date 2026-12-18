import type { LevelDef } from '../sim/types';

/** Slow giant: a coal plant that needs planning, a gas turbine for the peaks. */
export const l02: LevelDef = {
  id: 'l02',
  seed: 202,
  start: { month: 4, day: 13, hour: 4 },
  hours: 24,
  weather: { temp: [[0, 3]], cloud: [[0, 0.5]] },
  forecastError: 0,
  consumers: [
    { kind: 'homes', size: 70 },
    { kind: 'offices', size: 25 },
    { kind: 'factory', size: 15 },
    { kind: 'lights', size: 2 },
  ],
  plants: [
    { id: 'coal1', kind: 'coal', capacity: 60, on: true },
    { id: 'gas1', kind: 'gas', capacity: 30 },
  ],
  events: [],
  features: { money: true, co2: false, forecast: true },
  goals: [
    { type: 'delivered', min: 97 },
    { type: 'green', min: 70 },
    { type: 'profit', min: 36000 },
  ],
  tips: ['coal', 'forecast', 'money'],
};
