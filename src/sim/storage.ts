/** Battery storage. Flow is positive when the battery feeds the grid. */

import { clamp } from './rng';
import type { BatterySpec, BatteryState } from './types';

/** Share of charged energy that ends up stored. Discharging has no further loss. */
export const CHARGE_EFFICIENCY = 0.9;

export function createBattery(spec: BatterySpec): BatteryState {
  return { spec, energy: spec.energy * spec.start, target: 0, auto: false, flow: 0 };
}

/** Largest discharge in MW the battery can keep up for one minute. */
export function maxDischarge(b: BatteryState): number {
  return Math.min(b.spec.power, b.energy * 60);
}

/** Largest charging power in MW the battery can take for one minute. */
export function maxCharge(b: BatteryState): number {
  return Math.min(b.spec.power, ((b.spec.energy - b.energy) * 60) / CHARGE_EFFICIENCY);
}

/** Apply a flow for one minute. Returns the flow that was possible. */
export function stepBattery(b: BatteryState, wanted: number): number {
  const flow = clamp(wanted, -maxCharge(b), maxDischarge(b));
  if (flow >= 0) b.energy -= flow / 60;
  else b.energy += (-flow / 60) * CHARGE_EFFICIENCY;
  b.energy = clamp(b.energy, 0, b.spec.energy);
  b.flow = flow;
  return flow;
}
