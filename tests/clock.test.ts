import { describe, expect, it } from 'vitest';
import { formatClock, timeAt } from '../src/sim/clock';

describe('clock', () => {
  it('starts at the given date and hour', () => {
    const t = timeAt({ month: 6, day: 9, hour: 6 }, 0);
    expect(t.month).toBe(6);
    expect(t.day).toBe(9);
    expect(t.hour).toBe(6);
    expect(t.dayIndex).toBe(0);
  });

  it('knows the weekday: 1 January 2027 is a Friday', () => {
    const t = timeAt({ month: 1, day: 1, hour: 0 }, 0);
    expect(t.weekday).toBe(4);
    expect(t.weekend).toBe(false);
    expect(timeAt({ month: 1, day: 1, hour: 0 }, 24 * 60).weekend).toBe(true);
  });

  it('rolls over midnight', () => {
    const t = timeAt({ month: 3, day: 31, hour: 23 }, 90);
    expect(t.month).toBe(4);
    expect(t.day).toBe(1);
    expect(t.minuteOfDay).toBe(30);
    expect(t.dayIndex).toBe(1);
  });

  it('uses summer time between the end of March and the end of October', () => {
    expect(timeAt({ month: 1, day: 15, hour: 12 }, 0).dst).toBe(false);
    expect(timeAt({ month: 7, day: 15, hour: 12 }, 0).dst).toBe(true);
    expect(timeAt({ month: 11, day: 15, hour: 12 }, 0).dst).toBe(false);
  });

  it('runs the season ahead of the weekday in endless mode', () => {
    const start = { month: 5, day: 1, hour: 0 };
    const plain = timeAt(start, 10 * 24 * 60);
    const fast = timeAt(start, 10 * 24 * 60, 9);
    expect(fast.weekday).toBe(plain.weekday);
    expect(fast.doy - plain.doy).toBe(80);
  });

  it('formats the clock with two digits', () => {
    expect(formatClock(7 * 60 + 5)).toBe('07:05');
    expect(formatClock(0)).toBe('00:00');
  });
});
