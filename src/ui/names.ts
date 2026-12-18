/** Display names for plants and the icons that go with things. */

import { lowerFirst, tr } from '../i18n';
import type { LevelDef, PlantKind } from '../sim/types';
import type { IconName } from './icons';

export const KIND_ICON: Record<PlantKind, IconName> = {
  gas: 'gas',
  coal: 'coal',
  biomass: 'biomass',
  nuclear: 'nuclear',
  hydro: 'hydro',
  wind: 'windfarm',
  solar: 'solar',
};

export const TIP_ICON: Record<string, IconName> = {
  balance: 'bolt',
  frequency: 'bolt',
  gas: 'gas',
  coal: 'coal',
  forecast: 'list',
  money: 'info',
  solar: 'solar',
  surplus: 'warning',
  wind: 'windfarm',
  co2: 'cloud',
  battery: 'battery',
  hydro: 'hydro',
  nuclear: 'nuclear',
  cable: 'cable',
  dr: 'factory',
  events: 'info',
  storm: 'wind',
  batteryAuto: 'battery',
  ev: 'car',
  boiler: 'boiler',
  biomass: 'biomass',
  ham: 'temp',
  endless: 'endless',
};

/** Order in which tips are listed on the help screen. */
export const ALL_TIPS = Object.keys(TIP_ICON);

/** "Gas turbine", or "Gas turbine 2" when the level has several of the kind. */
export function plantName(level: LevelDef, id: string): string {
  const spec = level.plants.find((p) => p.id === id);
  if (!spec) return id;
  const same = level.plants.filter((p) => p.kind === spec.kind);
  const base = tr(`plant.${spec.kind}`);
  return same.length > 1 ? `${base} ${same.indexOf(spec) + 1}` : base;
}

/** The plant name as it reads in the middle of a sentence. */
export function plantNameInline(level: LevelDef, id: string): string {
  return lowerFirst(plantName(level, id));
}
