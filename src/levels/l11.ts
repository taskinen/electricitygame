import type { LevelDef } from '../sim/types';

/** Coal exit: the cheap plant is still there, but the emission cap says no. */
export const l11: LevelDef = {
  id: 'l11',
  seed: 1111,
  start: { month: 2, day: 9, hour: 4 },
  hours: 48,
  weather: {
    temp: [[0, -8]],
    wind: [
      [0, 9],
      [10, 12],
      [20, 5],
      [30, 4],
      [40, 10],
      [48, 11],
    ],
  },
  forecastError: 0.8,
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
    { id: 'nuc1', kind: 'nuclear', capacity: 110 },
    { id: 'bio1', kind: 'biomass', capacity: 45, on: true },
    { id: 'bio2', kind: 'biomass', capacity: 45 },
    { id: 'coal1', kind: 'coal', capacity: 80 },
    { id: 'wind1', kind: 'wind', capacity: 55 },
    { id: 'wind2', kind: 'wind', capacity: 55 },
    { id: 'hydro1', kind: 'hydro', capacity: 40, reservoir: 200, reservoirStart: 0.7, inflow: 4 },
    { id: 'gas1', kind: 'gas', capacity: 40 },
  ],
  battery: { power: 30, energy: 90, start: 0.5, auto: true },
  cable: { capacity: 40 },
  demandResponse: { cut: 15, maxMinutes: 120, cooldownMinutes: 240 },
  events: [{ type: 'calm', at: 20, hours: 12 }],
  features: { money: true, co2: true, forecast: true },
  goals: [
    { type: 'delivered', min: 98.5 },
    { type: 'co2', max: 1200 },
    { type: 'profit', min: 455000 },
  ],
  tips: ['biomass'],
};
