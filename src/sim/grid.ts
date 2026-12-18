/** Frequency and protection: the link between imbalance and what the player sees. */

import { clamp } from './rng';
import type { Band, ConsumerKind, GroupState } from './types';

export const F_NOMINAL = 50;
/** Hz of deviation per unit of relative imbalance: 3 % gives 0.1 Hz. */
export const HZ_PER_UNIT = 0.1 / 0.03;
/**
 * Share of the load that the automatic reserve covers. A shortage within it
 * only lowers the frequency; what goes beyond it is energy nobody gets.
 */
export const RESERVE_SHARE = 0.03;
/** Half-width of the normal band in Hz. */
export const GREEN_BAND = 0.1;
/** Below this, customers are disconnected to save the grid. */
export const SHED_BELOW = 49.5;
/** Above this, plants are disconnected by their protection. */
export const TRIP_ABOVE = 50.5;
export const BLACKOUT_LOW = 48;
export const BLACKOUT_HIGH = 51.5;
/** Game minutes the frequency may stay beyond a blackout limit. */
export const BLACKOUT_GRACE = 8;
/** Game minutes above TRIP_ABOVE before a plant trips. */
export const TRIP_GRACE = 5;

/** Frequency the grid settles at for a given imbalance. */
export function targetFrequency(imbalance: number, load: number): number {
  return clamp(F_NOMINAL + (HZ_PER_UNIT * imbalance) / Math.max(load, 1), 45, 55);
}

/**
 * Frequency one game minute later. Spinning machines slow the change:
 * `inertiaShare` is spinning capacity relative to load.
 */
export function nextFrequency(freq: number, target: number, inertiaShare: number): number {
  const tau = 8 + 14 * clamp(inertiaShare, 0, 1.2);
  return freq + (target - freq) * (1 - Math.exp(-1 / tau));
}

/** Tolerance for comparing against a band edge: 50 - 49.9 is not exactly 0.1. */
const EDGE = 1e-9;

export function bandOf(freq: number): Band {
  const d = Math.abs(freq - F_NOMINAL);
  if (d <= GREEN_BAND + EDGE) return 'green';
  if (freq >= SHED_BELOW && freq <= TRIP_ABOVE) return 'yellow';
  return 'red';
}

/** 1 in the green band, falling to 0.3 at the edge of the yellow band, 0 beyond. */
export function frequencyQuality(freq: number): number {
  const d = Math.abs(freq - F_NOMINAL);
  if (d <= GREEN_BAND + EDGE) return 1;
  if (d >= 0.5) return 0;
  return 1 - (0.7 * (d - GREEN_BAND)) / (0.5 - GREEN_BAND);
}

/** Which groups lose power first. The hospital is always last. */
const SHED_PRIORITY: readonly ConsumerKind[] = [
  'factory',
  'icehall',
  'offices',
  'homes',
  'trams',
  'lights',
  'datacentre',
  'hospital',
];

/** Largest share of total demand one feeder should carry. */
const FEEDER_SHARE = 0.05;

/** Split each group into feeders so that disconnecting one is a small step. */
export function feederCount(size: number, totalSize: number): number {
  return Math.max(1, Math.round(size / totalSize / FEEDER_SHARE));
}

/**
 * Order in which feeders are disconnected: one from each group in priority
 * order, then the second of each, and so on, with every hospital feeder last.
 * Entries are indexes into `groups`.
 */
export function shedOrder(groups: readonly GroupState[]): number[] {
  const order: number[] = [];
  const byPriority = groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => SHED_PRIORITY.indexOf(a.g.kind) - SHED_PRIORITY.indexOf(b.g.kind));
  const maxFeeders = Math.max(0, ...groups.map((g) => g.feeders));
  for (let round = 0; round < maxFeeders; round++) {
    for (const { g, i } of byPriority) {
      if (g.kind !== 'hospital' && round < g.feeders) order.push(i);
    }
  }
  for (const { g, i } of byPriority) {
    if (g.kind === 'hospital') for (let n = 0; n < g.feeders; n++) order.push(i);
  }
  return order;
}
