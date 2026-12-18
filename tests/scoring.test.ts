import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/engine';
import { evaluate, minutePoints, POINTS_PER_MINUTE, STAR_BONUS } from '../src/sim/scoring';
import { testLevel } from './helpers';

describe('scoring', () => {
  it('gives full points for full delivery in the normal band', () => {
    expect(minutePoints(1, 50)).toBe(POINTS_PER_MINUTE);
    expect(minutePoints(1, 49.92)).toBe(POINTS_PER_MINUTE);
  });

  it('gives fewer points outside the normal band', () => {
    expect(minutePoints(1, 49.7)).toBeLessThan(POINTS_PER_MINUTE);
    expect(minutePoints(1, 49.7)).toBeGreaterThan(0);
    expect(minutePoints(1, 50.6)).toBe(0);
  });

  it('takes points away for undelivered energy', () => {
    expect(minutePoints(0.9, 50)).toBeLessThan(minutePoints(1, 50) * 0.9);
    expect(minutePoints(0.5, 50)).toBeLessThan(0);
  });

  it('counts a star for every goal met once the first one is met', () => {
    const level = testLevel({
      goals: [
        { type: 'delivered', min: 90 },
        { type: 'profit', min: 100 },
        { type: 'co2', max: 10 },
      ],
    });
    const state = new Game(level).state;
    state.stats.demandMWh = 100;
    state.stats.servedMWh = 95;
    state.stats.income = 500;
    state.stats.cost = 300;
    state.stats.co2 = 50;
    state.score = 1000;
    const result = evaluate(level, state);
    expect(result.goals.map((g) => g.met)).toEqual([true, true, false]);
    expect(result.stars).toBe(2);
    expect(result.score).toBe(1000 + 2 * STAR_BONUS);
    expect(result.profit).toBe(200);
    expect(result.deliveredPct).toBe(95);
  });

  it('gives no stars without the first goal, whatever else went well', () => {
    const level = testLevel({
      goals: [{ type: 'delivered', min: 99 }, { type: 'noTrips' }, { type: 'noShed' }],
    });
    const state = new Game(level).state;
    state.stats.demandMWh = 100;
    state.stats.servedMWh = 95;
    expect(evaluate(level, state).stars).toBe(0);
  });

  it('fails the first goal after a blackout even if most energy was delivered', () => {
    const level = testLevel();
    const state = new Game(level).state;
    state.stats.demandMWh = 100;
    state.stats.servedMWh = 99.9;
    state.outcome = 'blackout';
    const result = evaluate(level, state);
    expect(result.stars).toBe(0);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });
});
