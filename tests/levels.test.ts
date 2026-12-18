import { describe, expect, it } from 'vitest';
import { ENDLESS, LEVELS, levelById } from '../src/levels';
import { Game } from '../src/sim/engine';

const all = [...LEVELS, ENDLESS];

describe('levels', () => {
  it('has twelve levels with ids in order, and an endless mode', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(
      Array.from({ length: 12 }, (_, i) => `l${String(i + 1).padStart(2, '0')}`),
    );
    expect(ENDLESS.hours).toBe(Number.POSITIVE_INFINITY);
    expect(levelById('l03')).toBe(LEVELS[2]);
    expect(levelById(ENDLESS.id)).toBe(ENDLESS);
    expect(levelById('nope')).toBeUndefined();
  });

  it('gives every level its own seed', () => {
    expect(new Set(all.map((l) => l.seed)).size).toBe(all.length);
  });

  it('names its plants uniquely and points its events at plants that exist', () => {
    for (const level of all) {
      const ids = level.plants.map((p) => p.id);
      expect(new Set(ids).size, level.id).toBe(ids.length);
      for (const e of level.events) {
        if (e.type === 'failure') expect(ids, level.id).toContain(e.plant);
        if (e.type === 'cableFault') expect(level.cable, level.id).toBeDefined();
        expect(e.at, level.id).toBeGreaterThanOrEqual(0);
        expect(e.at, level.id).toBeLessThan(level.hours);
      }
    }
  });

  it('makes the first goal a delivery goal and only uses goals the level can show', () => {
    for (const level of LEVELS) {
      expect(level.goals[0].type, level.id).toBe('delivered');
      for (const goal of level.goals) {
        if (goal.type === 'profit') expect(level.features.money, level.id).toBe(true);
        if (goal.type === 'co2') expect(level.features.co2, level.id).toBe(true);
      }
    }
  });

  it('starts every level in balance', () => {
    for (const level of all) {
      const s = new Game(level).state;
      expect(Math.abs(s.imbalance), level.id).toBeLessThan(s.demand * 0.03);
      expect(s.band, level.id).toBe('green');
    }
  });

  it('gets harder: the town grows through the campaign', () => {
    const size = (i: number) => (LEVELS[i]?.consumers ?? []).reduce((sum, c) => sum + c.size, 0);
    expect(size(11)).toBeGreaterThan(size(0) * 2);
    expect(LEVELS[11]?.plants.length ?? 0).toBeGreaterThan(LEVELS[0]?.plants.length ?? 0);
  });
});
