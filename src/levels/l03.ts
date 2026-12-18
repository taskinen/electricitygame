import type { LevelDef } from '../sim/types';

/** Sunny day: solar power fills the midday and leaves a steep evening ramp. */
export const l03: LevelDef = {
  id: 'l03',
  seed: 303,
  start: { month: 6, day: 15, hour: 4 },
  hours: 24,
  weather: {
    temp: [[0, 16]],
    cloud: [
      [0, 0.15],
      [9.5, 0.1],
      [11, 0.6],
      [12.5, 0.12],
      [24, 0.2],
    ],
  },
  forecastError: 0,
  consumers: [
    { kind: 'homes', size: 80 },
    { kind: 'offices', size: 30 },
    { kind: 'factory', size: 15 },
    { kind: 'lights', size: 2 },
  ],
  plants: [
    { id: 'solar1', kind: 'solar', capacity: 60 },
    { id: 'coal1', kind: 'coal', capacity: 50, on: true },
    { id: 'gas1', kind: 'gas', capacity: 30 },
  ],
  events: [],
  features: { money: true, co2: false, forecast: true },
  goals: [{ type: 'delivered', min: 97 }, { type: 'noTrips' }, { type: 'profit', min: 54000 }],
  tips: ['solar', 'surplus'],
};
