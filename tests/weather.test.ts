import { describe, expect, it } from 'vitest';
import { timeAt } from '../src/sim/clock';
import {
  forecastWeatherAt,
  keyAt,
  solarPower,
  sunElevation,
  WIND_CUT_IN,
  WIND_CUT_OUT,
  WIND_RATED,
  weatherAt,
  windPower,
} from '../src/sim/weather';

const MIDSUMMER = 172;
const MIDWINTER = 355;

function daylightHours(doy: number, dst: boolean): number {
  let hours = 0;
  for (let h = 0; h < 24; h += 0.1) if (sunElevation(doy, h, dst) > 0) hours += 0.1;
  return hours;
}

describe('sun at 62 degrees north', () => {
  it('stands high at midsummer noon and barely sets at night', () => {
    expect(sunElevation(MIDSUMMER, 13.4, true)).toBeGreaterThan(49);
    expect(sunElevation(MIDSUMMER, 13.4, true)).toBeLessThan(53);
    const midnight = sunElevation(MIDSUMMER, 1.4, true);
    expect(midnight).toBeLessThan(0);
    expect(midnight).toBeGreaterThan(-6);
  });

  it('stays low at midwinter noon', () => {
    const noon = sunElevation(MIDWINTER, 12.4, false);
    expect(noon).toBeGreaterThan(3);
    expect(noon).toBeLessThan(6);
  });

  it('gives short winter days and long summer days', () => {
    expect(daylightHours(MIDWINTER, false)).toBeLessThan(6);
    expect(daylightHours(MIDSUMMER, true)).toBeGreaterThan(19);
  });
});

describe('wind and solar power curves', () => {
  it('gives no wind power below cut-in or in a storm', () => {
    expect(windPower(WIND_CUT_IN - 0.1)).toBe(0);
    expect(windPower(WIND_CUT_OUT)).toBe(0);
    expect(windPower(WIND_RATED)).toBe(1);
    expect(windPower(20)).toBe(1);
  });

  it('rises with wind speed between cut-in and rated', () => {
    let last = 0;
    for (let w = WIND_CUT_IN; w <= WIND_RATED; w += 0.5) {
      const p = windPower(w);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
  });

  it('gives no solar power at night and less under cloud', () => {
    expect(solarPower(-2, 0)).toBe(0);
    expect(solarPower(40, 0)).toBeGreaterThan(solarPower(40, 1));
    expect(solarPower(40, 1)).toBeGreaterThan(0);
    expect(solarPower(50, 0)).toBeLessThanOrEqual(1);
  });
});

describe('weather', () => {
  const start = { month: 1, day: 1, hour: 0 };

  it('is the same every time for the same seed', () => {
    const time = timeAt(start, 5000);
    expect(weatherAt(42, undefined, time)).toEqual(weatherAt(42, undefined, time));
    expect(weatherAt(42, undefined, time).temp).not.toBe(weatherAt(43, undefined, time).temp);
  });

  it('stays within believable limits all year', () => {
    let coldest = 100;
    let warmest = -100;
    for (let t = 0; t < 365 * 24 * 60; t += 97) {
      const w = weatherAt(7, undefined, timeAt(start, t));
      coldest = Math.min(coldest, w.temp);
      warmest = Math.max(warmest, w.temp);
      expect(w.cloud).toBeGreaterThanOrEqual(0);
      expect(w.cloud).toBeLessThanOrEqual(1);
      expect(w.wind).toBeGreaterThanOrEqual(0);
      expect(w.wind).toBeLessThan(40);
      expect(w.precip).toBeGreaterThanOrEqual(0);
      expect(w.precip).toBeLessThanOrEqual(1);
      expect(w.solarFactor).toBeLessThanOrEqual(1);
    }
    expect(coldest).toBeLessThan(-10);
    expect(coldest).toBeGreaterThan(-40);
    expect(warmest).toBeGreaterThan(20);
    expect(warmest).toBeLessThan(36);
  });

  it('follows the keyframes of a level script', () => {
    const script = { temp: [[0, -20]] as const, wind: [[0, 2]] as const };
    const w = weatherAt(3, script, timeAt(start, 600));
    expect(w.temp).toBeLessThan(-10);
    expect(w.wind).toBeLessThan(WIND_CUT_IN + 2);
  });

  it('interpolates keyframes', () => {
    const keys = [
      [0, 10],
      [10, 20],
    ] as const;
    expect(keyAt(keys, -5)).toBe(10);
    expect(keyAt(keys, 5)).toBe(15);
    expect(keyAt(keys, 99)).toBe(20);
  });

  it('forecasts exactly when the error is switched off', () => {
    const target = timeAt(start, 3000);
    expect(forecastWeatherAt(9, undefined, 0, target, 0)).toEqual(weatherAt(9, undefined, target));
  });

  it('forecasts the near future better than the far future', () => {
    let near = 0;
    let far = 0;
    for (let i = 0; i < 300; i++) {
      const target = timeAt(start, 4000 + i * 211);
      const truth = weatherAt(9, undefined, target).wind;
      near += Math.abs(forecastWeatherAt(9, undefined, target.t - 60, target, 1).wind - truth);
      far += Math.abs(forecastWeatherAt(9, undefined, target.t - 24 * 60, target, 1).wind - truth);
    }
    expect(near).toBeLessThan(far * 0.25);
  });
});
