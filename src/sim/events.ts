/** Scheduled events: how they change demand and prices, and when they are announced. */

import { clamp, hash01 } from './rng';
import type { ConsumerKind, EventSpec, EventType, LevelDef } from './types';
import { adjustWeather, type Weather } from './weather';

export interface DemandMods {
  /** Multipliers per consumer group; missing means 1. */
  mult: Partial<Record<ConsumerKind, number>>;
  /** Workplaces behave as on a weekend. */
  holiday: boolean;
}

/** Hours before the start at which an event appears in the news and on the forecast. */
const LEAD_HOURS: Record<EventType, number> = {
  failure: 0,
  cableFault: 0,
  priceSpike: 2,
  storm: 6,
  coldSnap: 6,
  calm: 4,
  hockey: 3,
  ham: 4,
  midsummer: 4,
  holiday: 0,
};

export function leadHours(e: EventSpec): number {
  if (e.type === 'failure') return (e.warnMinutes ?? 0) / 60;
  return LEAD_HOURS[e.type];
}

export function eventHours(e: EventSpec): number {
  return e.type === 'hockey' ? HOCKEY_HOURS : e.hours;
}

/** 0 outside the window, 1 inside, with soft edges. */
function windowed(hours: number, from: number, to: number, edge: number): number {
  return clamp((hours - from) / edge, 0, 1) * clamp((to - hours) / edge, 0, 1);
}

/**
 * An ice hockey final on television: three periods with two intermissions.
 * People sit still during play and put the kettle and the oven on in the breaks.
 */
const HOCKEY_HOURS = 3;
const HOCKEY_PARTS: readonly (readonly [from: number, to: number, mult: number])[] = [
  [0, 0.67, 0.92],
  [0.67, 0.97, 1.15],
  [0.97, 1.63, 0.92],
  [1.63, 1.93, 1.15],
  [1.93, 2.6, 0.92],
  [2.6, 3.0, 1.1],
];

function hockeyMult(rel: number): number {
  for (const [from, to, mult] of HOCKEY_PARTS) {
    if (rel >= from && rel < to) {
      // Two-minute soft edges so the change is steep but not a single step.
      const edge = windowed(rel, from, to, 0.035);
      return 1 + (mult - 1) * edge;
    }
  }
  return 1;
}

export function demandModsAt(events: readonly EventSpec[], hours: number): DemandMods {
  const mult: Partial<Record<ConsumerKind, number>> = {};
  let holiday = false;
  const apply = (kind: ConsumerKind, m: number) => {
    mult[kind] = (mult[kind] ?? 1) * m;
  };
  for (const e of events) {
    if (e.type === 'hockey') {
      const rel = hours - e.at;
      if (rel >= 0 && rel < HOCKEY_HOURS) apply('homes', hockeyMult(rel));
    } else if (e.type === 'ham') {
      const w = windowed(hours, e.at, e.at + e.hours, 1);
      if (w > 0) apply('homes', 1 + 0.2 * w);
    } else if (e.type === 'holiday') {
      if (hours >= e.at && hours < e.at + e.hours) holiday = true;
    } else if (e.type === 'midsummer') {
      const w = windowed(hours, e.at, e.at + e.hours, 2);
      if (w > 0) {
        holiday = true;
        apply('homes', 1 - 0.38 * w);
        apply('offices', 1 - 0.5 * w);
        apply('factory', 1 - 0.35 * w);
        apply('trams', 1 - 0.5 * w);
        apply('icehall', 1 - 0.6 * w);
      }
    }
  }
  return { mult, holiday };
}

export function priceFactorAt(events: readonly EventSpec[], hours: number): number {
  let f = 1;
  for (const e of events) {
    if (e.type === 'priceSpike') {
      const w = windowed(hours, e.at, e.at + e.hours, 0.5);
      f *= 1 + (e.factor - 1) * w;
    }
  }
  return f;
}

/** Wind speed a storm event pushes the weather to, m/s. */
const STORM_WIND = 30;
/** Degrees C a cold snap takes off. */
const COLD_SNAP_DROP = 14;

/** Storms, cold snaps and calm spells change the weather itself. */
export function applyEventWeather(
  events: readonly EventSpec[],
  hours: number,
  weather: Weather,
): Weather {
  let w = weather;
  for (const e of events) {
    if (e.type === 'storm') {
      const k = windowed(hours, e.at, e.at + e.hours, 1.5);
      if (k > 0)
        w = adjustWeather(w, { wind: Math.max(w.wind, w.wind + (STORM_WIND - w.wind) * k) });
    } else if (e.type === 'coldSnap') {
      const k = windowed(hours, e.at, e.at + e.hours, 4);
      if (k > 0) w = adjustWeather(w, { temp: w.temp - COLD_SNAP_DROP * k });
    } else if (e.type === 'calm') {
      const k = windowed(hours, e.at, e.at + e.hours, 2);
      if (k > 0) w = adjustWeather(w, { wind: w.wind * (1 - 0.85 * k) });
    }
  }
  return w;
}

/**
 * Surprise events for one game day of endless mode. More of them, and
 * harsher, as the days go by. `day` counts from 0; nothing happens on day 0.
 */
export function randomEventsForDay(level: LevelDef, day: number): EventSpec[] {
  if (day < 1) return [];
  const out: EventSpec[] = [];
  const base = day * 24 - level.start.hour;
  const r = (n: number) => hash01(level.seed + 977 * day, n);
  const chance = clamp(0.25 + 0.06 * day, 0, 0.9);

  if (r(1) < chance) {
    const candidates = level.plants.filter((p) => p.kind !== 'solar' && p.kind !== 'wind');
    const plant = candidates[Math.floor(r(2) * candidates.length)];
    if (plant) {
      out.push({
        type: 'failure',
        at: base + 2 + r(3) * 18,
        hours: 2 + r(4) * Math.min(8, 2 + day * 0.5),
        plant: plant.id,
        warnMinutes: r(5) < 0.5 ? 30 : 0,
      });
    }
  }
  if (r(6) < chance * 0.6)
    out.push({ type: 'storm', at: base + 3 + r(7) * 14, hours: 4 + r(8) * 4 });
  else if (r(6) < chance) out.push({ type: 'calm', at: base + 2 + r(7) * 12, hours: 6 + r(8) * 8 });
  if (r(9) < chance * 0.5)
    out.push({ type: 'coldSnap', at: base + r(10) * 6, hours: 14 + r(11) * 8 });
  if (level.cable && r(12) < chance * 0.4) {
    out.push({ type: 'cableFault', at: base + 4 + r(13) * 14, hours: 2 + r(14) * 4 });
  }
  if (r(15) < chance * 0.4) {
    out.push({ type: 'priceSpike', at: base + 6 + r(16) * 8, hours: 5, factor: 1.8 + r(17) });
  }
  if (r(18) < 0.25) out.push({ type: 'hockey', at: base + 18.5 });
  return out;
}

/** Events whose end is worth a line in the news. */
export function announcesEnd(type: EventType): boolean {
  return (
    type === 'failure' ||
    type === 'cableFault' ||
    type === 'storm' ||
    type === 'priceSpike' ||
    type === 'coldSnap' ||
    type === 'calm'
  );
}
