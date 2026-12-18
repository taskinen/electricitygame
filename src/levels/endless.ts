import type { LevelDef } from '../sim/types';

/**
 * Endless mode: every plant type, a town that grows each day, seasons that
 * pass in fast forward and surprise events. Ends when the outage allowance
 * is used up or the grid collapses.
 */
export const endless: LevelDef = {
  id: 'endless',
  seed: 5050,
  start: { month: 5, day: 3, hour: 4 },
  hours: Number.POSITIVE_INFINITY,
  seasonSpeed: 30,
  growthPerDay: 0.05,
  outageAllowance: 200,
  randomEvents: true,
  forecastError: 0.8,
  consumers: [
    { kind: 'homes', size: 150 },
    { kind: 'offices', size: 50 },
    { kind: 'factory', size: 40 },
    { kind: 'datacentre', size: 15 },
    { kind: 'trams', size: 6 },
    { kind: 'hospital', size: 8 },
    { kind: 'icehall', size: 4 },
    { kind: 'lights', size: 4 },
  ],
  plants: [
    { id: 'nuc1', kind: 'nuclear', capacity: 100 },
    { id: 'coal1', kind: 'coal', capacity: 70 },
    { id: 'bio1', kind: 'biomass', capacity: 50, on: true },
    { id: 'gas1', kind: 'gas', capacity: 40 },
    { id: 'gas2', kind: 'gas', capacity: 40 },
    { id: 'hydro1', kind: 'hydro', capacity: 40, reservoir: 200, reservoirStart: 0.7, inflow: 6 },
    { id: 'wind1', kind: 'wind', capacity: 60 },
    { id: 'wind2', kind: 'wind', capacity: 60 },
    { id: 'solar1', kind: 'solar', capacity: 60 },
  ],
  battery: { power: 30, energy: 90, start: 0.5, auto: true },
  cable: { capacity: 40 },
  boiler: { capacity: 20 },
  demandResponse: { cut: 15, maxMinutes: 120, cooldownMinutes: 240 },
  events: [],
  features: { money: true, co2: true, forecast: true },
  goals: [
    { type: 'delivered', min: 0 },
    { type: 'delivered', min: 0 },
    { type: 'delivered', min: 0 },
  ],
  tips: ['endless'],
};
