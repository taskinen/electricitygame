import type { LevelDef } from '../sim/types';

/** Shifting winds: wind power comes and goes, and the forecast is no longer exact. */
export const l04: LevelDef = {
  id: 'l04',
  seed: 404,
  start: { month: 10, day: 12, hour: 4 },
  hours: 30,
  weather: {
    temp: [[0, 5]],
    wind: [
      [0, 10],
      [6, 12],
      [12, 6],
      [15, 4],
      [20, 9],
      [30, 12],
    ],
  },
  forecastError: 0.8,
  consumers: [
    { kind: 'homes', size: 90 },
    { kind: 'offices', size: 30 },
    { kind: 'factory', size: 20 },
    { kind: 'trams', size: 4 },
    { kind: 'lights', size: 3 },
  ],
  plants: [
    { id: 'wind1', kind: 'wind', capacity: 40 },
    { id: 'wind2', kind: 'wind', capacity: 40 },
    { id: 'coal1', kind: 'coal', capacity: 70, on: true },
    { id: 'gas1', kind: 'gas', capacity: 25 },
    { id: 'gas2', kind: 'gas', capacity: 25 },
  ],
  events: [],
  features: { money: true, co2: true, forecast: true },
  goals: [
    { type: 'delivered', min: 97 },
    { type: 'co2', max: 1500 },
    { type: 'profit', min: 96000 },
  ],
  tips: ['wind', 'co2'],
};
