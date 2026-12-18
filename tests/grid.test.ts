import { describe, expect, it } from 'vitest';
import {
  bandOf,
  feederCount,
  frequencyQuality,
  nextFrequency,
  shedOrder,
  targetFrequency,
} from '../src/sim/grid';
import type { ConsumerKind, GroupState } from '../src/sim/types';

const group = (kind: ConsumerKind, feeders: number): GroupState => ({
  kind,
  size: 10,
  raw: 10,
  served: 10,
  feeders,
  shed: 0,
});

describe('frequency', () => {
  it('rests at 50 Hz when production equals consumption', () => {
    expect(targetFrequency(0, 100)).toBe(50);
  });

  it('absorbs a 3 % imbalance inside the normal band', () => {
    expect(targetFrequency(-3, 100)).toBeCloseTo(49.9);
    expect(targetFrequency(3, 100)).toBeCloseTo(50.1);
  });

  it('falls with a shortage and rises with a surplus', () => {
    expect(targetFrequency(-20, 100)).toBeLessThan(49.5);
    expect(targetFrequency(20, 100)).toBeGreaterThan(50.5);
  });

  it('moves towards its target without overshooting', () => {
    let f = 50;
    for (let i = 0; i < 200; i++) {
      const next = nextFrequency(f, 49.6, 0.5);
      expect(next).toBeLessThanOrEqual(f);
      expect(next).toBeGreaterThanOrEqual(49.6);
      f = next;
    }
    expect(f).toBeCloseTo(49.6, 2);
  });

  it('changes more slowly when more machines are spinning', () => {
    const light = 50 - nextFrequency(50, 49, 0);
    const heavy = 50 - nextFrequency(50, 49, 1.2);
    expect(light).toBeGreaterThan(heavy * 2);
  });

  it('names the bands', () => {
    expect(bandOf(50.05)).toBe('green');
    expect(bandOf(49.7)).toBe('yellow');
    expect(bandOf(50.4)).toBe('yellow');
    expect(bandOf(49.4)).toBe('red');
    expect(bandOf(50.6)).toBe('red');
  });

  it('rewards the normal band and nothing beyond half a hertz', () => {
    expect(frequencyQuality(50)).toBe(1);
    expect(frequencyQuality(49.9)).toBe(1);
    expect(frequencyQuality(49.7)).toBeLessThan(1);
    expect(frequencyQuality(49.7)).toBeGreaterThan(frequencyQuality(49.55));
    expect(frequencyQuality(49.4)).toBe(0);
  });
});

describe('load shedding', () => {
  it('splits big groups into several feeders', () => {
    expect(feederCount(60, 100)).toBe(12);
    expect(feederCount(2, 100)).toBe(1);
  });

  it('disconnects the hospital last', () => {
    const groups = [group('hospital', 2), group('homes', 3), group('factory', 1)];
    const order = shedOrder(groups);
    expect(order).toHaveLength(6);
    expect(order.slice(-2)).toEqual([0, 0]);
    expect(order[0]).toBe(2);
    expect(order.slice(0, 4)).not.toContain(0);
  });
});
