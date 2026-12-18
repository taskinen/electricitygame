import type { Game } from '../src/sim/engine';
import type { LevelDef } from '../src/sim/types';

/** A small town with one gas turbine, for tests that need a whole game. */
export function testLevel(over: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'test',
    seed: 1,
    start: { month: 5, day: 11, hour: 12 },
    hours: 24,
    weather: { temp: [[0, 12]], wind: [[0, 6]], cloud: [[0, 0.5]] },
    forecastError: 0,
    consumers: [
      { kind: 'homes', size: 60 },
      { kind: 'offices', size: 30 },
      { kind: 'hospital', size: 5 },
    ],
    plants: [{ id: 'gas1', kind: 'gas', capacity: 80, on: true }],
    events: [],
    features: { money: true, co2: true, forecast: true },
    goals: [{ type: 'delivered', min: 97 }, { type: 'green', min: 60 }, { type: 'noTrips' }],
    tips: [],
    ...over,
  };
}

export function run(game: Game, minutes: number): void {
  for (let i = 0; i < minutes && !game.finished; i++) game.step();
}
