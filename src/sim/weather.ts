/**
 * Weather as a pure function of the level seed and time, so the same level
 * plays the same way everywhere and the forecast can look ahead.
 */

import type { TimeInfo } from './clock';
import { clamp, smoothNoise, valueNoise } from './rng';

/** Keyframe: [hours since level start, value]. Values are linearly interpolated. */
export type Key = readonly [hour: number, value: number];

/** Optional hand-written course of the weather for a level. Replaces the seasonal mean. */
export interface WeatherScript {
  /** Mean temperature in degrees C. */
  temp?: readonly Key[];
  /** Mean wind speed in m/s at turbine height. */
  wind?: readonly Key[];
  /** Mean cloud cover 0-1. */
  cloud?: readonly Key[];
}

export interface Weather {
  /** Degrees C. */
  temp: number;
  /** 0 = clear, 1 = overcast. */
  cloud: number;
  /** m/s at turbine height. */
  wind: number;
  /** 0-1 intensity of rain or snow. */
  precip: number;
  snow: boolean;
  /** Sun height above the horizon in degrees; negative at night. */
  sunElev: number;
  /** 0 = dark, 1 = full daylight. */
  daylight: number;
  /** Share of solar capacity available right now. */
  solarFactor: number;
  /** Share of wind capacity available right now. */
  windFactor: number;
}

const DEG = Math.PI / 180;
const LATITUDE = 62 * DEG;
export const WIND_CUT_IN = 3;
export const WIND_RATED = 13;
export const WIND_CUT_OUT = 25;

export function keyAt(keys: readonly Key[], hour: number): number {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) return 0;
  if (hour <= first[0]) return first[1];
  if (hour >= last[0]) return last[1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1] as Key;
    const b = keys[i] as Key;
    if (hour <= b[0]) {
      const span = b[0] - a[0];
      return span <= 0 ? b[1] : a[1] + ((b[1] - a[1]) * (hour - a[0])) / span;
    }
  }
  return last[1];
}

/** Sun height in degrees for a day of year and clock hour at 62 degrees north. */
export function sunElevation(doy: number, hour: number, dst: boolean): number {
  const decl = -23.44 * Math.cos((2 * Math.PI * (doy + 10)) / 365) * DEG;
  const solarNoon = dst ? 13.4 : 12.4;
  const hourAngle = ((hour - solarNoon) / 24) * 2 * Math.PI;
  const s =
    Math.sin(LATITUDE) * Math.sin(decl) + Math.cos(LATITUDE) * Math.cos(decl) * Math.cos(hourAngle);
  return Math.asin(clamp(s, -1, 1)) / DEG;
}

/** Share of rated power a wind turbine gives at a wind speed. */
export function windPower(wind: number): number {
  if (wind < WIND_CUT_IN || wind >= WIND_CUT_OUT) return 0;
  if (wind >= WIND_RATED) return 1;
  const cubeIn = WIND_CUT_IN ** 3;
  return (wind ** 3 - cubeIn) / (WIND_RATED ** 3 - cubeIn);
}

export function solarPower(sunElev: number, cloud: number): number {
  if (sunElev <= 0) return 0;
  return clamp(Math.sin(sunElev * DEG) * 1.12, 0, 1) * (1 - 0.72 * cloud ** 1.3);
}

export function seasonalMeanTemp(doy: number): number {
  return 4.5 - 12.5 * Math.cos((2 * Math.PI * (doy - 20)) / 365);
}

function seasonalMeanWind(doy: number): number {
  return 7 + 1.2 * Math.cos((2 * Math.PI * (doy - 15)) / 365);
}

function seasonalMeanCloud(doy: number): number {
  return 0.55 + 0.12 * Math.cos((2 * Math.PI * (doy - 345)) / 365);
}

function diurnalAmplitude(doy: number): number {
  return 4 + 2 * Math.cos((2 * Math.PI * (doy - 172)) / 365);
}

function derive(temp: number, cloud: number, wind: number, time: TimeInfo, wet: number): Weather {
  const sunElev = sunElevation(time.doy, time.hour, time.dst);
  return {
    temp,
    cloud,
    wind,
    precip: clamp((cloud - 0.72) / 0.28, 0, 1) * wet,
    snow: temp < 0.5,
    sunElev,
    daylight: clamp((sunElev + 6) / 9, 0, 1),
    solarFactor: solarPower(sunElev, cloud),
    windFactor: windPower(wind),
  };
}

interface Raw {
  temp: number;
  cloud: number;
  wind: number;
  wet: number;
}

function rawAt(seed: number, script: WeatherScript | undefined, time: TimeInfo): Raw {
  const h = time.t / 60;
  const cloudMean = script?.cloud ? keyAt(script.cloud, h) : seasonalMeanCloud(time.doy);
  const cloud = clamp(cloudMean + smoothNoise(seed + 2, h / 7) * (script?.cloud ? 0.2 : 0.5), 0, 1);

  const tempMean = script?.temp ? keyAt(script.temp, h) : seasonalMeanTemp(time.doy);
  const diurnal =
    diurnalAmplitude(time.doy) *
    (1 - 0.6 * cloud) *
    Math.cos((2 * Math.PI * (time.hour - 15)) / 24);
  const front = smoothNoise(seed + 1, h / 40) * (script?.temp ? 1.2 : 5);
  const temp = tempMean + diurnal + front;

  const windMean = script?.wind ? keyAt(script.wind, h) : seasonalMeanWind(time.doy);
  const windSwing = smoothNoise(seed + 3, h / 9) * (script?.wind ? 0.16 : 0.55);
  const gust = valueNoise(seed + 4, h / 1.3) * 0.07;
  const wind = Math.max(0, windMean * (1 + windSwing + gust));

  const wet = 0.6 + 0.4 * valueNoise(seed + 5, h / 3);
  return { temp, cloud, wind, wet };
}

/** The real weather at a moment. */
export function weatherAt(
  seed: number,
  script: WeatherScript | undefined,
  time: TimeInfo,
): Weather {
  const r = rawAt(seed, script, time);
  return derive(r.temp, r.cloud, r.wind, time, r.wet);
}

/**
 * What the forecast made at `tNow` says about `target`.
 * The error grows with lead time and shrinks smoothly to zero as the moment arrives.
 * `errScale` 0 gives a perfect forecast.
 */
export function forecastWeatherAt(
  seed: number,
  script: WeatherScript | undefined,
  tNow: number,
  target: TimeInfo,
  errScale: number,
): Weather {
  const r = rawAt(seed, script, target);
  if (errScale <= 0) return derive(r.temp, r.cloud, r.wind, target, r.wet);
  const leadHours = Math.max(0, (target.t - tNow) / 60);
  const g = clamp(leadHours / 18, 0, 1.3) * errScale;
  const h = target.t / 60;
  const wind = Math.max(0, r.wind * (1 + smoothNoise(seed + 11, h / 6) * 0.45 * g));
  const cloud = clamp(r.cloud + smoothNoise(seed + 12, h / 6) * 0.4 * g, 0, 1);
  const temp = r.temp + smoothNoise(seed + 13, h / 12) * 4 * g;
  return derive(temp, cloud, wind, target, r.wet);
}

/** The same moment with a different temperature or wind, derived values recomputed. */
export function adjustWeather(w: Weather, change: { temp?: number; wind?: number }): Weather {
  const temp = change.temp ?? w.temp;
  const wind = change.wind ?? w.wind;
  return { ...w, temp, wind, snow: temp < 0.5, windFactor: windPower(wind) };
}
