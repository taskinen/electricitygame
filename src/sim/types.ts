/** Shared types of the simulation: level definitions and game state. */

import type { StartDate, TimeInfo } from './clock';
import type { Weather, WeatherScript } from './weather';

export type PlantKind = 'gas' | 'coal' | 'biomass' | 'nuclear' | 'hydro' | 'wind' | 'solar';

export type ConsumerKind =
  'homes' | 'offices' | 'factory' | 'datacentre' | 'lights' | 'trams' | 'icehall' | 'hospital';

export interface PlantSpec {
  id: string;
  kind: PlantKind;
  /** MW */
  capacity: number;
  /** Running at level start. Default: true for nuclear, hydro, wind and solar. */
  on?: boolean;
  /** Setpoint at level start as a share of capacity. */
  level?: number;
  /** Hydro: reservoir size in MWh. */
  reservoir?: number;
  /** Hydro: reservoir fill at level start, 0-1. */
  reservoirStart?: number;
  /** Hydro: natural inflow in MW; rain adds to it. */
  inflow?: number;
}

export interface ConsumerSpec {
  kind: ConsumerKind;
  /** Roughly the group's peak load in MW on a cold winter weekday. */
  size: number;
}

export interface BatterySpec {
  /** MW in either direction. */
  power: number;
  /** MWh */
  energy: number;
  /** Fill at level start, 0-1. */
  start: number;
  /** Whether the automatic frequency-holding mode is available. */
  auto: boolean;
}

export interface CableSpec {
  /** MW in either direction. */
  capacity: number;
}

export interface BoilerSpec {
  /** MW */
  capacity: number;
}

export interface EvSpec {
  /** MW when every plugged-in car charges. */
  power: number;
  /** MWh the cars need every night. */
  energy: number;
}

export interface DemandResponseSpec {
  /** MW the factory can drop. */
  cut: number;
  maxMinutes: number;
  cooldownMinutes: number;
}

/** `at` and `hours` are in hours since level start. */
export type EventSpec =
  | { type: 'failure'; at: number; hours: number; plant: string; warnMinutes?: number }
  | { type: 'cableFault'; at: number; hours: number }
  | { type: 'priceSpike'; at: number; hours: number; factor: number }
  | { type: 'storm'; at: number; hours: number }
  | { type: 'coldSnap'; at: number; hours: number }
  | { type: 'calm'; at: number; hours: number }
  | { type: 'hockey'; at: number }
  | { type: 'ham'; at: number; hours: number }
  | { type: 'midsummer'; at: number; hours: number }
  /** Workplaces closed; nothing else changes. */
  | { type: 'holiday'; at: number; hours: number };

export type EventType = EventSpec['type'];

export type Goal =
  /** Share of demanded energy delivered, in percent, and no blackout. */
  | { type: 'delivered'; min: number }
  /** Profit in euros. */
  | { type: 'profit'; min: number }
  /** Tonnes of CO2. */
  | { type: 'co2'; max: number }
  /** Share of time in the green frequency band, in percent. */
  | { type: 'green'; min: number }
  | { type: 'noTrips' }
  | { type: 'noShed' };

export interface LevelFeatures {
  money: boolean;
  co2: boolean;
  forecast: boolean;
}

export interface LevelDef {
  id: string;
  seed: number;
  start: StartDate;
  /** Length in game hours. Infinity in endless mode. */
  hours: number;
  /** Calendar days per game day for season and sun (endless mode). Default 1. */
  seasonSpeed?: number;
  /** Demand growth per game day as a share (endless mode). */
  growthPerDay?: number;
  /** MWh of undelivered energy allowed before the game ends (endless mode). */
  outageAllowance?: number;
  /** Draw surprise events for each new day (endless mode). */
  randomEvents?: boolean;
  weather?: WeatherScript;
  /** 0 = perfect forecast, 1 = full uncertainty. */
  forecastError: number;
  consumers: ConsumerSpec[];
  plants: PlantSpec[];
  battery?: BatterySpec;
  cable?: CableSpec;
  boiler?: BoilerSpec;
  ev?: EvSpec;
  demandResponse?: DemandResponseSpec;
  events: EventSpec[];
  features: LevelFeatures;
  goals: [Goal, Goal, Goal];
  /** Tip ids shown when the level is played for the first time. */
  tips: string[];
}

export type PlantStatus = 'off' | 'starting' | 'on' | 'stopping' | 'tripped' | 'failed';

export interface PlantState {
  spec: PlantSpec;
  status: PlantStatus;
  wantOn: boolean;
  /** Setpoint as a share of capacity; for wind and solar the curtailment limit. */
  target: number;
  /** MW now. */
  output: number;
  /** MW the plant could give now at full setpoint. */
  available: number;
  /** Minutes until a starting plant synchronises. */
  startLeft: number;
  /** Minutes until a tripped or failed plant may start again. */
  lockLeft: number;
  /** Hydro: MWh in the reservoir. */
  reservoir: number;
  /** Wind: stopped by storm protection. */
  stormStop: boolean;
}

export interface GroupState {
  kind: ConsumerKind;
  size: number;
  /** MW the group wants. */
  raw: number;
  /** MW the group gets. */
  served: number;
  /** Number of feeders the group is split into for load shedding. */
  feeders: number;
  /** Feeders currently disconnected. */
  shed: number;
}

export interface BatteryState {
  spec: BatterySpec;
  /** MWh stored. */
  energy: number;
  /** -1 (charge at full power) ... 1 (discharge at full power). */
  target: number;
  auto: boolean;
  /** MW now; positive feeds the grid. */
  flow: number;
}

export interface CableState {
  spec: CableSpec;
  /** -1 (export) ... 1 (import). */
  target: number;
  /** MW now; positive is import. */
  flow: number;
  /** Minutes of fault left. */
  faultLeft: number;
}

export interface BoilerState {
  spec: BoilerSpec;
  target: number;
  /** MW now. */
  load: number;
}

export type EvMode = 'pause' | 'slow' | 'full';

export interface EvState {
  spec: EvSpec;
  mode: EvMode;
  plugged: boolean;
  /** MWh still needed before the morning deadline. */
  need: number;
  /** MW now. */
  load: number;
}

export interface DemandResponseState {
  spec: DemandResponseSpec;
  active: boolean;
  activeLeft: number;
  cooldownLeft: number;
  /** MW cut now. */
  cut: number;
}

export type NewsTone = 'info' | 'warn' | 'bad' | 'good';

export interface NewsItem {
  t: number;
  /** i18n key. */
  key: string;
  params?: Record<string, string | number>;
  tone: NewsTone;
}

export type Band = 'green' | 'yellow' | 'red';

export interface Stats {
  minutes: number;
  demandMWh: number;
  servedMWh: number;
  unservedMWh: number;
  greenMinutes: number;
  yellowMinutes: number;
  redMinutes: number;
  trips: number;
  shedEvents: number;
  income: number;
  cost: number;
  co2: number;
  /** Energy by source: plant kinds plus 'import' and 'battery'. */
  mixMWh: Record<string, number>;
  exportMWh: number;
  curtailedMWh: number;
}

export type Outcome = 'running' | 'done' | 'blackout' | 'allowance';

export interface GameState {
  t: number;
  time: TimeInfo;
  weather: Weather;
  plants: PlantState[];
  groups: GroupState[];
  battery: BatteryState | null;
  cable: CableState | null;
  boiler: BoilerState | null;
  ev: EvState | null;
  demandResponse: DemandResponseState | null;
  /** MW wanted by consumers, including controllable loads. */
  demand: number;
  /** MW delivered to consumers and controllable loads. */
  served: number;
  /** MW fed in: plants, battery discharge and import. */
  supply: number;
  /** MW taken out: delivered demand, battery charging and export. */
  load: number;
  /** MW, supply minus everything taken out. */
  imbalance: number;
  /**
   * MW that connected customers go without because production is short by
   * more than the reserve covers.
   */
  shortfall: number;
  freq: number;
  freqTarget: number;
  band: Band;
  /** Market price at the cable, euro/MWh. */
  price: number;
  /** Demand growth multiplier (endless mode). */
  growth: number;
  /** MWh of outage allowance left (endless mode), otherwise Infinity. */
  allowance: number;
  score: number;
  stats: Stats;
  news: NewsItem[];
  outcome: Outcome;
}

export type Command =
  | { type: 'plantPower'; id: string; on: boolean }
  | { type: 'plantTarget'; id: string; value: number }
  | { type: 'battery'; value: number }
  | { type: 'batteryAuto'; on: boolean }
  | { type: 'cable'; value: number }
  | { type: 'boiler'; value: number }
  | { type: 'ev'; mode: EvMode }
  | { type: 'demandResponse'; on: boolean };

export interface ForecastPoint {
  /** Minutes since level start. */
  t: number;
  hour: number;
  demand: number;
  wind: number;
  solar: number;
  temp: number;
  cloud: number;
  windSpeed: number;
}

export interface ForecastEvent {
  t: number;
  type: EventType;
}

export interface GoalResult {
  goal: Goal;
  /** The measured value the goal is compared against. */
  value: number;
  met: boolean;
}

export interface LevelResult {
  outcome: Outcome;
  goals: [GoalResult, GoalResult, GoalResult];
  stars: number;
  score: number;
  profit: number;
  co2: number;
  deliveredPct: number;
  greenPct: number;
  trips: number;
  days: number;
}

/** One sample of the series kept for the end-of-level report. */
export interface HistorySample {
  t: number;
  demand: number;
  served: number;
  freq: number;
  price: number;
  profit: number;
  co2: number;
  /** MW by source: plant kinds, 'import', 'battery'. */
  mix: Record<string, number>;
}
