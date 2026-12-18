import type { LevelDef } from '../sim/types';

/** Smart town: car charging and an electric boiler turn consumption into a tool. */
export const l10: LevelDef = {
  id: 'l10',
  seed: 1010,
  start: { month: 3, day: 16, hour: 12 },
  hours: 36,
  weather: {
    temp: [[0, -2]],
    wind: [
      [0, 6],
      [8, 5],
      [14, 13],
      [22, 14],
      [30, 7],
      [36, 6],
    ],
    cloud: [
      [0, 0.3],
      [18, 0.5],
      [24, 0.15],
      [36, 0.2],
    ],
  },
  forecastError: 0.7,
  consumers: [
    { kind: 'homes', size: 170 },
    { kind: 'offices', size: 55 },
    { kind: 'factory', size: 45 },
    { kind: 'datacentre', size: 20 },
    { kind: 'trams', size: 6 },
    { kind: 'hospital', size: 8 },
    { kind: 'icehall', size: 4 },
    { kind: 'lights', size: 4 },
  ],
  plants: [
    { id: 'nuc1', kind: 'nuclear', capacity: 100 },
    { id: 'wind1', kind: 'wind', capacity: 60 },
    { id: 'wind2', kind: 'wind', capacity: 60 },
    { id: 'solar1', kind: 'solar', capacity: 60 },
    { id: 'bio1', kind: 'biomass', capacity: 60, on: true },
    { id: 'gas1', kind: 'gas', capacity: 40, on: true },
  ],
  battery: { power: 30, energy: 90, start: 0.5, auto: true },
  cable: { capacity: 40 },
  boiler: { capacity: 30 },
  ev: { power: 35, energy: 160 },
  events: [],
  features: { money: true, co2: true, forecast: true },
  goals: [
    { type: 'delivered', min: 98.5 },
    { type: 'profit', min: 335000 },
    { type: 'co2', max: 350 },
  ],
  tips: ['ev', 'boiler'],
};
