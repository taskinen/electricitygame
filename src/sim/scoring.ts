/** Points, goals and stars. */

import { frequencyQuality } from './grid';
import type { GameState, Goal, GoalResult, LevelDef, LevelResult } from './types';

/** Most points one game minute can give. */
export const POINTS_PER_MINUTE = 10;
const UNSERVED_PENALTY = 30;
export const TRIP_PENALTY = 200;
export const STAR_BONUS = 2000;

/** Points for one game minute. `servedShare` is delivered demand over wanted demand. */
export function minutePoints(servedShare: number, freq: number): number {
  return (
    POINTS_PER_MINUTE * servedShare * frequencyQuality(freq) - UNSERVED_PENALTY * (1 - servedShare)
  );
}

export function deliveredPct(state: GameState): number {
  const s = state.stats;
  return s.demandMWh > 0 ? (100 * s.servedMWh) / s.demandMWh : 100;
}

export function greenPct(state: GameState): number {
  const s = state.stats;
  return s.minutes > 0 ? (100 * s.greenMinutes) / s.minutes : 100;
}

export function profit(state: GameState): number {
  return state.stats.income - state.stats.cost;
}

export function evaluateGoal(goal: Goal, state: GameState): GoalResult {
  switch (goal.type) {
    case 'delivered': {
      const value = deliveredPct(state);
      return { goal, value, met: state.outcome !== 'blackout' && value >= goal.min };
    }
    case 'profit': {
      const value = profit(state);
      return { goal, value, met: value >= goal.min };
    }
    case 'co2': {
      const value = state.stats.co2;
      return { goal, value, met: value <= goal.max };
    }
    case 'green': {
      const value = greenPct(state);
      return { goal, value, met: value >= goal.min };
    }
    case 'noTrips':
      return { goal, value: state.stats.trips, met: state.stats.trips === 0 };
    case 'noShed':
      return { goal, value: state.stats.shedEvents, met: state.stats.shedEvents === 0 };
  }
}

/**
 * Result of a level. The first goal is the pass condition: without it the
 * other goals earn no stars.
 */
export function evaluate(level: LevelDef, state: GameState): LevelResult {
  const goals = level.goals.map((g) => evaluateGoal(g, state)) as [
    GoalResult,
    GoalResult,
    GoalResult,
  ];
  const passed = goals[0].met;
  const stars = passed ? goals.filter((g) => g.met).length : 0;
  return {
    outcome: state.outcome,
    goals,
    stars,
    score: Math.max(0, Math.round(state.score + stars * STAR_BONUS)),
    profit: profit(state),
    co2: state.stats.co2,
    deliveredPct: deliveredPct(state),
    greenPct: greenPct(state),
    trips: state.stats.trips,
    days: state.stats.minutes / 1440,
  };
}
