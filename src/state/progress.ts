/** Which levels are open, derived from the save. */

import { LEVELS } from '../levels';
import { save } from './settings';

/** `?all` in the address opens every level, for testing. */
const allOpen = typeof location !== 'undefined' && new URLSearchParams(location.search).has('all');

export function isPassed(id: string): boolean {
  return (save.levels[id]?.stars ?? 0) >= 1;
}

export function isLevelOpen(index: number): boolean {
  if (allOpen || index <= 0) return true;
  const previous = LEVELS[index - 1];
  return previous ? isPassed(previous.id) : true;
}

export function isEndlessOpen(): boolean {
  return allOpen || LEVELS.every((l) => isPassed(l.id));
}

/** The first level that has not been passed yet, or the last one. */
export function nextLevelId(): string {
  const next = LEVELS.find((l) => !isPassed(l.id)) ?? LEVELS[LEVELS.length - 1];
  return next ? next.id : 'l01';
}

export function hasProgress(): boolean {
  return Object.keys(save.levels).length > 0;
}

export function totalStars(): number {
  return LEVELS.reduce((sum, l) => sum + (save.levels[l.id]?.stars ?? 0), 0);
}
