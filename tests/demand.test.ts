import { describe, expect, it } from 'vitest';
import { timeAt } from '../src/sim/clock';
import { consumerLoad, evPluggedIn, heatingNeed } from '../src/sim/demand';
import { adjustWeather, weatherAt } from '../src/sim/weather';

// 11 January 2027 is a Monday.
const MONDAY = { month: 1, day: 11, hour: 0 };
const at = (dayOffset: number, hour: number) => timeAt(MONDAY, dayOffset * 1440 + hour * 60);
const weather = (time: ReturnType<typeof at>, temp: number) =>
  adjustWeather(weatherAt(1, undefined, time), { temp });

describe('consumers', () => {
  it('heats more the colder it gets, and not at all in summer', () => {
    expect(heatingNeed(20)).toBe(0);
    expect(heatingNeed(-12)).toBeCloseTo(1);
    expect(heatingNeed(-25)).toBeGreaterThan(heatingNeed(-12));
  });

  it('gives homes a morning and an evening peak', () => {
    const load = (hour: number) => consumerLoad('homes', 100, at(0, hour), weather(at(0, hour), 5));
    expect(load(7.5)).toBeGreaterThan(load(3));
    expect(load(19)).toBeGreaterThan(load(13));
    expect(load(19)).toBeGreaterThan(load(3) * 1.3);
  });

  it('makes homes use more in the cold', () => {
    const time = at(0, 19);
    expect(consumerLoad('homes', 100, time, weather(time, -25))).toBeGreaterThan(
      consumerLoad('homes', 100, time, weather(time, 5)) * 1.3,
    );
  });

  it('heats the saunas on Saturday evening', () => {
    const friday = at(4, 18.5);
    const saturday = at(5, 18.5);
    const sunday = at(6, 18.5);
    expect(saturday.weekday).toBe(5);
    expect(consumerLoad('homes', 100, saturday, weather(saturday, 5))).toBeGreaterThan(
      consumerLoad('homes', 100, sunday, weather(sunday, 5)) + 10,
    );
    expect(friday.weekend).toBe(false);
  });

  it('empties the offices at the weekend and on a holiday', () => {
    const weekday = at(1, 11);
    const weekend = at(5, 11);
    const busy = consumerLoad('offices', 50, weekday, weather(weekday, 5));
    expect(busy).toBeGreaterThan(consumerLoad('offices', 50, weekend, weather(weekend, 5)) * 1.5);
    expect(consumerLoad('offices', 50, weekday, weather(weekday, 5), true)).toBeLessThan(busy);
  });

  it('lights the streets only in the dark', () => {
    const noon = timeAt({ month: 6, day: 21, hour: 13 }, 0);
    const night = at(0, 2);
    expect(consumerLoad('lights', 4, noon, weatherAt(1, undefined, noon))).toBeLessThan(0.2);
    expect(consumerLoad('lights', 4, night, weatherAt(1, undefined, night))).toBeCloseTo(4);
  });

  it('keeps the hospital and the data centre almost flat', () => {
    for (const kind of ['hospital', 'datacentre'] as const) {
      const loads = [2, 8, 14, 20].map((h) =>
        consumerLoad(kind, 10, at(0, h), weather(at(0, h), 5)),
      );
      expect(Math.max(...loads) - Math.min(...loads)).toBeLessThan(2);
    }
  });

  it('fills the ice hall on match evenings', () => {
    const wednesday = at(2, 19.5);
    const thursday = at(3, 19.5);
    expect(consumerLoad('icehall', 4, wednesday, weather(wednesday, 0))).toBeGreaterThan(
      consumerLoad('icehall', 4, thursday, weather(thursday, 0)) * 1.5,
    );
  });

  it('plugs the cars in for the night', () => {
    expect(evPluggedIn(18)).toBe(true);
    expect(evPluggedIn(3)).toBe(true);
    expect(evPluggedIn(12)).toBe(false);
  });
});
