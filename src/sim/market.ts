/** Money: tariffs, fees and the price of electricity at the cable to the neighbouring grid. */

import type { TimeInfo } from './clock';
import { homesShape } from './demand';
import { clamp, smoothNoise } from './rng';
import type { Weather } from './weather';

/** Euro per MWh the town's customers pay for delivered energy. */
export const TARIFF = 75;
/** Compensation paid for every MWh that was demanded but not delivered. */
export const OUTAGE_COMPENSATION = 400;
/** Paid to the factory for every MWh it gives up on request. */
export const DEMAND_RESPONSE_FEE = 110;
/** Earned for every MWh the electric boiler turns into district heat. */
export const BOILER_HEAT_VALUE = 28;
/** Transmission fee per MWh moved through the cable, either way. */
export const CABLE_FEE = 4;

/**
 * Price in the neighbouring grid. The neighbours have the same weather:
 * frost and calm make it dear, wind and sun make it cheap.
 */
export function marketPrice(seed: number, time: TimeInfo, weather: Weather, factor = 1): number {
  const cold = Math.max(0, 2 - weather.temp) * 2.2;
  const calm = (0.5 - weather.windFactor) * 22;
  const sun = weather.solarFactor * 28;
  const peak = (homesShape(time) - 0.6) * 40;
  const noise = smoothNoise(seed + 21, time.t / 60 / 5) * 6;
  return clamp((48 + cold + calm - sun + peak + noise) * factor, -10, 500);
}
