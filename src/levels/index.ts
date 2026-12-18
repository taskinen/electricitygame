import type { LevelDef } from '../sim/types';
import { endless } from './endless';
import { l01 } from './l01';
import { l02 } from './l02';
import { l03 } from './l03';
import { l04 } from './l04';
import { l05 } from './l05';
import { l06 } from './l06';
import { l07 } from './l07';
import { l08 } from './l08';
import { l09 } from './l09';
import { l10 } from './l10';
import { l11 } from './l11';
import { l12 } from './l12';

/** The campaign, in playing order. */
export const LEVELS: readonly LevelDef[] = [
  l01,
  l02,
  l03,
  l04,
  l05,
  l06,
  l07,
  l08,
  l09,
  l10,
  l11,
  l12,
];

export const ENDLESS: LevelDef = endless;

export function levelById(id: string): LevelDef | undefined {
  return id === ENDLESS.id ? ENDLESS : LEVELS.find((l) => l.id === id);
}
