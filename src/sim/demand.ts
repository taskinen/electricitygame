/** Consumer models: how much each group of customers wants at a given moment. */

import type { TimeInfo } from './clock';
import { clamp } from './rng';
import type { ConsumerKind } from './types';
import type { Weather } from './weather';

/** Hourly shapes, value at index h is the load at h:00; linear in between. */
const HOMES_WEEKDAY = [
  0.42, 0.38, 0.36, 0.35, 0.36, 0.42, 0.58, 0.78, 0.74, 0.62, 0.58, 0.58, 0.6, 0.58, 0.57, 0.6, 0.7,
  0.86, 0.98, 1.0, 0.95, 0.85, 0.68, 0.52,
];
const HOMES_WEEKEND = [
  0.46, 0.41, 0.38, 0.36, 0.36, 0.38, 0.42, 0.52, 0.66, 0.76, 0.8, 0.8, 0.8, 0.76, 0.74, 0.76, 0.82,
  0.9, 0.96, 0.98, 0.92, 0.84, 0.7, 0.56,
];
const OFFICES_WEEKDAY = [
  0.25, 0.25, 0.25, 0.25, 0.25, 0.3, 0.5, 0.8, 0.98, 1.0, 1.0, 0.98, 0.96, 1.0, 1.0, 0.98, 0.9, 0.7,
  0.5, 0.4, 0.34, 0.3, 0.27, 0.25,
];
const OFFICES_WEEKEND = [
  0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.26, 0.28, 0.32, 0.4, 0.46, 0.48, 0.48, 0.48, 0.48, 0.46,
  0.44, 0.4, 0.34, 0.3, 0.28, 0.26, 0.25, 0.25,
];
const FACTORY_WEEKDAY = [
  0.86, 0.86, 0.86, 0.86, 0.86, 0.88, 0.95, 1.0, 1.0, 1.0, 1.0, 0.97, 0.98, 1.0, 1.0, 0.98, 0.96,
  0.95, 0.95, 0.94, 0.93, 0.92, 0.88, 0.86,
];
const TRAMS_WEEKDAY = [
  0.1, 0.02, 0, 0, 0.05, 0.35, 0.75, 1.0, 0.95, 0.65, 0.6, 0.6, 0.62, 0.62, 0.7, 0.9, 1.0, 0.9,
  0.65, 0.5, 0.4, 0.35, 0.3, 0.2,
];
const TRAMS_WEEKEND = [
  0.2, 0.1, 0.02, 0, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.55, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.55, 0.5,
  0.45, 0.4, 0.4, 0.35, 0.3,
];

function shape(profile: readonly number[], hour: number): number {
  const i = Math.floor(hour) % 24;
  const f = hour - Math.floor(hour);
  const a = profile[i] as number;
  const b = profile[(i + 1) % 24] as number;
  return a + (b - a) * f;
}

function bell(hour: number, centre: number, width: number): number {
  const d = (hour - centre) / width;
  return Math.exp(-d * d);
}

/** Heating need: 0 above 16 degrees C, 1 at -12, about 1.5 at -25. */
export function heatingNeed(temp: number): number {
  return clamp((16 - temp) / 28, 0, 1.6);
}

/** The everyday rhythm of homes, 0-1. Also used by the market price model. */
export function homesShape(time: TimeInfo): number {
  return shape(time.weekend ? HOMES_WEEKEND : HOMES_WEEKDAY, time.hour);
}

/**
 * Load of one consumer group in MW.
 * `holiday` makes workplaces behave as on a weekend.
 */
export function consumerLoad(
  kind: ConsumerKind,
  size: number,
  time: TimeInfo,
  weather: Weather,
  holiday = false,
): number {
  const off = time.weekend || holiday;
  const heat = heatingNeed(weather.temp);
  switch (kind) {
    case 'homes': {
      const s = shape(off ? HOMES_WEEKEND : HOMES_WEEKDAY, time.hour);
      // Saturday is sauna day.
      const sauna = time.weekday === 5 ? 0.14 * bell(time.hour, 18.5, 1.4) : 0;
      return size * (0.55 * s + 0.5 * heat * (0.85 + 0.15 * s) + sauna);
    }
    case 'offices': {
      const s = shape(off ? OFFICES_WEEKEND : OFFICES_WEEKDAY, time.hour);
      const cooling = 0.12 * clamp((weather.temp - 21) / 8, 0, 1) * s;
      return size * (0.75 * s + 0.3 * heat * (0.6 + 0.4 * s) + cooling);
    }
    case 'factory':
      return size * (off ? 0.6 : shape(FACTORY_WEEKDAY, time.hour));
    case 'datacentre':
      return size * (0.95 + 0.05 * clamp((weather.temp - 10) / 15, 0, 1));
    case 'lights':
      return size * (1 - weather.daylight);
    case 'trams':
      return size * shape(off ? TRAMS_WEEKEND : TRAMS_WEEKDAY, time.hour);
    case 'icehall': {
      // Matches on Wednesday, Friday and Saturday evenings.
      const matchDay = time.weekday === 2 || time.weekday === 4 || time.weekday === 5;
      return size * (0.45 + (matchDay ? 0.55 * bell(time.hour, 19.5, 1.3) : 0));
    }
    case 'hospital':
      return size * (0.84 + 0.16 * bell(time.hour, 13, 5));
  }
}

/**
 * Uncontrolled evening car charging as a share of the fleet's charging power.
 * Used for the forecast when the player has not yet decided how to charge.
 */
export function evPluggedIn(hour: number): boolean {
  return hour >= 17 || hour < 7;
}
