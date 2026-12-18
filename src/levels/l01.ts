import type { LevelDef } from '../sim/types';

/** First shift: a village on a summer day, one gas turbine. */
export const l01: LevelDef = {
  id: 'l01',
  seed: 101,
  start: { month: 6, day: 9, hour: 6 },
  hours: 18,
  weather: { temp: [[0, 15]], cloud: [[0, 0.3]] },
  forecastError: 0,
  consumers: [
    { kind: 'homes', size: 60 },
    { kind: 'offices', size: 20 },
    { kind: 'lights', size: 2 },
  ],
  plants: [{ id: 'gas1', kind: 'gas', capacity: 50, on: true }],
  events: [],
  features: { money: false, co2: false, forecast: false },
  goals: [
    { type: 'delivered', min: 97 },
    { type: 'green', min: 60 },
    { type: 'green', min: 85 },
  ],
  tips: ['balance', 'frequency', 'gas'],
};
