/**
 * The game engine: owns the state of one level and advances it one game
 * minute at a time. No DOM, no timers, no Math.random.
 */

import { timeAt } from './clock';
import { consumerLoad, evPluggedIn } from './demand';
import {
  announcesEnd,
  applyEventWeather,
  demandModsAt,
  eventHours,
  leadHours,
  priceFactorAt,
  randomEventsForDay,
} from './events';
import {
  BLACKOUT_GRACE,
  BLACKOUT_HIGH,
  BLACKOUT_LOW,
  bandOf,
  F_NOMINAL,
  feederCount,
  GREEN_BAND,
  nextFrequency,
  RESERVE_SHARE,
  SHED_BELOW,
  shedOrder,
  TRIP_ABOVE,
  TRIP_GRACE,
  targetFrequency,
} from './grid';
import {
  BOILER_HEAT_VALUE,
  CABLE_FEE,
  DEMAND_RESPONSE_FEE,
  marketPrice,
  OUTAGE_COMPENSATION,
  TARIFF,
} from './market';
import { createPlant, KIND, settlePlant, stepPlant, TRIP_ORDER, tripPlant } from './plants';
import { clamp, smoothNoise } from './rng';
import { evaluate, minutePoints, TRIP_PENALTY } from './scoring';
import { createBattery, maxCharge, maxDischarge, stepBattery } from './storage';
import type {
  Command,
  EventSpec,
  ForecastEvent,
  ForecastPoint,
  GameState,
  HistorySample,
  LevelDef,
  LevelResult,
  NewsItem,
  NewsTone,
  PlantState,
  Stats,
} from './types';
import { forecastWeatherAt, weatherAt } from './weather';

/** Game minutes between samples kept for the report. */
export const HISTORY_STEP = 10;
/** Feeders reconnected per minute when there is a clear surplus. */
const RECONNECT_BURST = 3;
const MAX_NEWS = 40;
/** Share of cable capacity the flow can change per game minute. */
const CABLE_RAMP = 0.25;
/** Hour by which the cars must be charged. */
const EV_DEADLINE_HOUR = 7;

/** Event life cycle: nothing yet, announced, started, over. */
type Phase = 0 | 1 | 2 | 3;

function emptyStats(): Stats {
  return {
    minutes: 0,
    demandMWh: 0,
    servedMWh: 0,
    unservedMWh: 0,
    greenMinutes: 0,
    yellowMinutes: 0,
    redMinutes: 0,
    trips: 0,
    shedEvents: 0,
    income: 0,
    cost: 0,
    co2: 0,
    mixMWh: {},
    exportMWh: 0,
    curtailedMWh: 0,
  };
}

export class Game {
  readonly level: LevelDef;
  readonly state: GameState;
  readonly history: HistorySample[] = [];

  private readonly events: EventSpec[];
  private readonly phases: Phase[];
  private readonly order: number[];
  /** Group index of every disconnected feeder, in the order they were shed. */
  private readonly shedStack: number[] = [];
  private shedCooldown = 0;
  private reconnectCooldown = 0;
  private highMinutes = 0;
  private blackoutMinutes = 0;
  private eventDay = 0;
  private consumerRaw = 0;
  private consumerServed = 0;

  constructor(level: LevelDef) {
    this.level = level;
    this.events = [...level.events];
    this.phases = this.events.map(() => 0);

    const time = timeAt(level.start, 0, level.seasonSpeed ?? 1);
    const weather = applyEventWeather(this.events, 0, weatherAt(level.seed, level.weather, time));
    const totalSize = level.consumers.reduce((sum, c) => sum + c.size, 0);

    this.state = {
      t: 0,
      time,
      weather,
      plants: level.plants.map(createPlant),
      groups: level.consumers.map((c) => ({
        kind: c.kind,
        size: c.size,
        raw: 0,
        served: 0,
        feeders: feederCount(c.size, totalSize),
        shed: 0,
      })),
      battery: level.battery ? createBattery(level.battery) : null,
      cable: level.cable ? { spec: level.cable, target: 0, flow: 0, faultLeft: 0 } : null,
      boiler: level.boiler ? { spec: level.boiler, target: 0, load: 0 } : null,
      ev: level.ev
        ? { spec: level.ev, mode: 'slow', plugged: evPluggedIn(time.hour), need: 0, load: 0 }
        : null,
      demandResponse: level.demandResponse
        ? { spec: level.demandResponse, active: false, activeLeft: 0, cooldownLeft: 0, cut: 0 }
        : null,
      demand: 0,
      served: 0,
      supply: 0,
      load: 0,
      imbalance: 0,
      shortfall: 0,
      freq: F_NOMINAL,
      freqTarget: F_NOMINAL,
      band: 'green',
      price: 0,
      growth: 1,
      allowance: level.outageAllowance ?? Number.POSITIVE_INFINITY,
      score: 0,
      stats: emptyStats(),
      news: [],
      outcome: 'running',
    };
    this.order = shedOrder(this.state.groups);

    for (const p of this.state.plants) settlePlant(p, weather);
    this.computeLoads();
    this.balanceStart();
    this.computeBalance();
    this.state.price = marketPrice(level.seed, time, weather, 1);
    this.sample();
  }

  get finished(): boolean {
    return this.state.outcome !== 'running';
  }

  /** Advance the simulation by one game minute. */
  step(): void {
    const s = this.state;
    if (s.outcome !== 'running') return;
    const L = this.level;

    s.t += 1;
    const hours = s.t / 60;
    s.time = timeAt(L.start, s.t, L.seasonSpeed ?? 1);
    s.growth = 1 + (L.growthPerDay ?? 0) * (s.t / 1440);
    if (L.randomEvents && s.time.dayIndex > this.eventDay) {
      this.eventDay = s.time.dayIndex;
      for (const e of randomEventsForDay(L, this.eventDay)) {
        this.events.push(e);
        this.phases.push(0);
      }
    }
    s.weather = applyEventWeather(this.events, hours, weatherAt(L.seed, L.weather, s.time));
    const priceFactor = priceFactorAt(this.events, hours);
    s.price = marketPrice(L.seed, s.time, s.weather, priceFactor);

    this.runEvents(hours);

    let startCosts = 0;
    for (const p of s.plants) startCosts += stepPlant(p, s.weather);

    const cable = s.cable;
    if (cable) {
      if (cable.faultLeft > 0) {
        cable.faultLeft -= 1;
        cable.flow = 0;
      } else {
        const goal = cable.target * cable.spec.capacity;
        const maxStep = CABLE_RAMP * cable.spec.capacity;
        cable.flow =
          cable.flow < goal
            ? Math.min(goal, cable.flow + maxStep)
            : Math.max(goal, cable.flow - maxStep);
      }
    }

    this.stepDemandResponse();
    this.computeLoads();
    const evMissed = this.stepEv();
    if (s.boiler) s.boiler.load = s.boiler.target * s.boiler.spec.capacity;

    const battery = s.battery;
    if (battery) {
      if (battery.auto) {
        battery.flow = 0;
        this.computeBalance();
        stepBattery(battery, -s.imbalance);
      } else {
        stepBattery(battery, battery.target * battery.spec.power);
      }
    }
    this.computeBalance();

    const refLoad = Math.max(1, s.served);
    s.freqTarget = targetFrequency(s.imbalance, refLoad);
    let spinning = 0;
    for (const p of s.plants) {
      if (p.output > 0) spinning += KIND[p.spec.kind].inertia * p.spec.capacity;
    }
    s.freq = nextFrequency(s.freq, s.freqTarget, spinning / refLoad);
    s.band = bandOf(s.freq);

    this.protect(refLoad);
    this.account(startCosts, priceFactor, evMissed);

    if (s.t % HISTORY_STEP === 0) this.sample();
    if (s.outcome === 'running' && s.t >= L.hours * 60) s.outcome = 'done';
  }

  command(cmd: Command): void {
    const s = this.state;
    switch (cmd.type) {
      case 'plantPower': {
        const p = this.plant(cmd.id);
        if (p && KIND[p.spec.kind].switchable) p.wantOn = cmd.on;
        break;
      }
      case 'plantTarget': {
        const p = this.plant(cmd.id);
        if (p) p.target = clamp(cmd.value, KIND[p.spec.kind].minLoad, 1);
        break;
      }
      case 'battery':
        if (s.battery) {
          s.battery.target = clamp(cmd.value, -1, 1);
          s.battery.auto = false;
        }
        break;
      case 'batteryAuto':
        if (s.battery?.spec.auto) {
          s.battery.auto = cmd.on;
          if (cmd.on) s.battery.target = 0;
        }
        break;
      case 'cable':
        if (s.cable) s.cable.target = clamp(cmd.value, -1, 1);
        break;
      case 'boiler':
        if (s.boiler) s.boiler.target = clamp(cmd.value, 0, 1);
        break;
      case 'ev':
        if (s.ev) s.ev.mode = cmd.mode;
        break;
      case 'demandResponse': {
        const dr = s.demandResponse;
        if (!dr) break;
        if (cmd.on && !dr.active && dr.cooldownLeft <= 0) {
          dr.active = true;
          dr.activeLeft = dr.spec.maxMinutes;
        } else if (!cmd.on && dr.active) {
          this.endDemandResponse();
        }
        break;
      }
    }
  }

  /** Expected demand, wind and sun from now on, as the forecast sees them at this moment. */
  forecast(hours = 24, stepMinutes = 30): ForecastPoint[] {
    const s = this.state;
    const L = this.level;
    const windCap = this.capacityOf('wind');
    const solarCap = this.capacityOf('solar');
    const points: ForecastPoint[] = [];
    for (let t = s.t; t <= s.t + hours * 60; t += stepMinutes) {
      const time = timeAt(L.start, t, L.seasonSpeed ?? 1);
      const h = t / 60;
      const w = applyEventWeather(
        this.events,
        h,
        forecastWeatherAt(L.seed, L.weather, s.t, time, L.forecastError),
      );
      const mods = demandModsAt(this.events, h);
      const growth = 1 + (L.growthPerDay ?? 0) * (t / 1440);
      let demand = 0;
      for (const g of s.groups) {
        demand +=
          consumerLoad(g.kind, g.size * growth, time, w, mods.holiday) * (mods.mult[g.kind] ?? 1);
      }
      if (L.ev && evPluggedIn(time.hour)) demand += (L.ev.energy * growth) / 14;
      points.push({
        t,
        hour: time.hour,
        demand,
        wind: windCap * w.windFactor,
        solar: solarCap * w.solarFactor,
        temp: w.temp,
        cloud: w.cloud,
        windSpeed: w.wind,
      });
    }
    return points;
  }

  /** Events the player may know about within the forecast horizon. */
  forecastEvents(hours = 24): ForecastEvent[] {
    const now = this.state.t / 60;
    const out: ForecastEvent[] = [];
    this.events.forEach((e, i) => {
      const surprise = e.type === 'failure' || e.type === 'cableFault';
      if (surprise && (this.phases[i] ?? 0) < 1) return;
      if (e.at + eventHours(e) < now || e.at > now + hours) return;
      out.push({ t: Math.max(e.at, now) * 60, type: e.type });
    });
    return out;
  }

  result(): LevelResult {
    return evaluate(this.level, this.state);
  }

  private plant(id: string): PlantState | undefined {
    return this.state.plants.find((p) => p.spec.id === id);
  }

  private capacityOf(kind: string): number {
    let sum = 0;
    for (const p of this.state.plants) if (p.spec.kind === kind) sum += p.spec.capacity;
    return sum;
  }

  private news(key: string, tone: NewsTone, params?: NewsItem['params']): void {
    const list = this.state.news;
    list.push(params ? { t: this.state.t, key, tone, params } : { t: this.state.t, key, tone });
    if (list.length > MAX_NEWS) list.splice(0, list.length - MAX_NEWS);
  }

  /** Announce, start and end scheduled events. */
  private runEvents(hours: number): void {
    const s = this.state;
    for (let i = 0; i < this.events.length; i++) {
      const e = this.events[i] as EventSpec;
      const phase = this.phases[i] ?? 0;
      if (phase === 3) continue;
      const lead = leadHours(e);
      const plant = e.type === 'failure' ? e.plant : '';
      if (phase === 0 && lead > 0 && hours >= e.at - lead && hours < e.at) {
        this.phases[i] = 1;
        this.news(`news.${e.type}.soon`, 'warn', {
          plant,
          hours: Math.round((e.at - hours) * 10) / 10,
        });
        continue;
      }
      if (phase < 2 && hours >= e.at) {
        this.phases[i] = 2;
        if (e.type === 'failure') {
          const p = this.plant(e.plant);
          if (p) tripPlant(p, 'failed', e.hours * 60);
        } else if (e.type === 'cableFault' && s.cable) {
          s.cable.faultLeft = e.hours * 60;
          s.cable.flow = 0;
        }
        const tone: NewsTone = e.type === 'failure' || e.type === 'cableFault' ? 'bad' : 'warn';
        this.news(`news.${e.type}.start`, tone, { plant, hours: Math.round(eventHours(e)) });
        continue;
      }
      if (phase === 2 && hours >= e.at + eventHours(e)) {
        this.phases[i] = 3;
        if (announcesEnd(e.type)) this.news(`news.${e.type}.end`, 'good', { plant });
      }
    }
  }

  private stepDemandResponse(): void {
    const dr = this.state.demandResponse;
    if (!dr) return;
    if (dr.active) {
      dr.activeLeft -= 1;
      if (dr.activeLeft <= 0) {
        this.endDemandResponse();
        this.news('news.dr.end', 'info');
      }
    } else if (dr.cooldownLeft > 0) {
      dr.cooldownLeft -= 1;
    }
  }

  private endDemandResponse(): void {
    const dr = this.state.demandResponse;
    if (!dr) return;
    dr.active = false;
    dr.activeLeft = 0;
    dr.cut = 0;
    dr.cooldownLeft = dr.spec.cooldownMinutes;
  }

  /** What every consumer group wants and gets right now. */
  private computeLoads(): void {
    const s = this.state;
    const L = this.level;
    const mods = demandModsAt(this.events, s.t / 60);
    const dr = s.demandResponse;
    let raw = 0;
    let served = 0;
    for (let i = 0; i < s.groups.length; i++) {
      const g = s.groups[i];
      if (!g) continue;
      const noise = 1 + 0.02 * smoothNoise(L.seed + 31 + i, s.t / 45);
      let want =
        consumerLoad(g.kind, g.size * s.growth, s.time, s.weather, mods.holiday) *
        (mods.mult[g.kind] ?? 1) *
        noise;
      if (g.kind === 'factory' && dr?.active) {
        dr.cut = Math.min(dr.spec.cut * s.growth, want * 0.8);
        want -= dr.cut;
      }
      g.raw = want;
      g.served = want * (1 - g.shed / g.feeders);
      raw += g.raw;
      served += g.served;
    }
    this.consumerRaw = raw;
    this.consumerServed = served;
  }

  /** Car charging. Returns MWh that were still missing at the morning deadline. */
  private stepEv(): number {
    const s = this.state;
    const ev = s.ev;
    if (!ev) return 0;
    const hour = s.time.hour;
    const plugged = evPluggedIn(hour);
    let missed = 0;
    if (plugged && !ev.plugged) {
      ev.need = ev.spec.energy * s.growth;
      this.news('news.ev.plugged', 'info', { mwh: Math.round(ev.need) });
    } else if (!plugged && ev.plugged && ev.need > 0.05) {
      missed = ev.need;
      ev.need = 0;
      this.news('news.ev.missed', 'bad', { mwh: Math.round(missed) });
    }
    ev.plugged = plugged;
    ev.load = 0;
    if (plugged && ev.need > 0) {
      const power = ev.spec.power * s.growth;
      const hoursLeft = ((EV_DEADLINE_HOUR - hour + 24) % 24) - 0.25;
      if (ev.mode === 'full') ev.load = power;
      else if (ev.mode === 'slow') ev.load = Math.min(power, ev.need / Math.max(hoursLeft, 1 / 60));
      ev.load = Math.min(ev.load, ev.need * 60);
      ev.need -= ev.load / 60;
    }
    return missed;
  }

  /** Sum up supply and load from the current state of everything. */
  private computeBalance(): void {
    const s = this.state;
    let supply = 0;
    for (const p of s.plants) supply += p.output;
    const controllable = (s.ev?.load ?? 0) + (s.boiler?.load ?? 0);
    let load = this.consumerServed + controllable;
    if (s.battery) {
      if (s.battery.flow >= 0) supply += s.battery.flow;
      else load -= s.battery.flow;
    }
    if (s.cable) {
      if (s.cable.flow >= 0) supply += s.cable.flow;
      else load -= s.cable.flow;
    }
    s.demand = this.consumerRaw + controllable;
    s.served = this.consumerServed + controllable;
    s.supply = supply;
    s.load = load;
    s.imbalance = supply - load;
    const reserve = RESERVE_SHARE * Math.max(1, s.served);
    s.shortfall = clamp(-s.imbalance - reserve, 0, this.consumerServed);
  }

  /**
   * Set the running plants so that the level starts in balance: cheapest
   * thermal plants first, then hydro for what is left.
   */
  private balanceStart(): void {
    const s = this.state;
    let needed = this.consumerRaw;
    for (const p of s.plants) {
      if (KIND[p.spec.kind].dispatch === 'weather') needed -= p.output;
    }
    const thermal = s.plants
      .filter((p) => KIND[p.spec.kind].dispatch === 'thermal' && p.status === 'on')
      .sort((a, b) => KIND[a.spec.kind].cost - KIND[b.spec.kind].cost);
    for (const p of thermal) {
      const k = KIND[p.spec.kind];
      p.target = clamp(needed / p.spec.capacity, k.minLoad, 1);
      p.output = p.target * p.spec.capacity;
      needed -= p.output;
    }
    for (const p of s.plants) {
      if (KIND[p.spec.kind].dispatch !== 'hydro') continue;
      p.target = clamp(needed / p.spec.capacity, 0, 1);
      p.output = Math.min(p.available, p.target * p.spec.capacity);
      needed -= p.output;
    }
    // Still too much with everything else at its minimum: limit wind and solar.
    for (const p of s.plants) {
      if (needed >= 0) break;
      if (KIND[p.spec.kind].dispatch !== 'weather') continue;
      const cut = Math.min(p.output, -needed);
      p.output -= cut;
      p.target = p.output / p.spec.capacity;
      needed += cut;
    }
  }

  /** Automatic protection: load shedding, reconnection, plant trips and blackout. */
  private protect(refLoad: number): void {
    const s = this.state;

    if (this.shedCooldown > 0) this.shedCooldown -= 1;
    if (
      s.freq < SHED_BELOW &&
      s.freqTarget < SHED_BELOW + 0.1 &&
      this.shedCooldown === 0 &&
      this.shedStack.length < this.order.length
    ) {
      const gi = this.order[this.shedStack.length] as number;
      const g = s.groups[gi];
      if (g) {
        if (this.shedStack.length === 0) this.news('news.shed', 'bad');
        g.shed += 1;
        this.shedStack.push(gi);
        s.stats.shedEvents += 1;
        this.shedCooldown = 2;
        this.reconnectCooldown = 5;
      }
    }

    if (this.shedStack.length > 0 && s.freq >= F_NOMINAL - GREEN_BAND) {
      if (this.reconnectCooldown > 0) this.reconnectCooldown -= 1;
      // Normally one feeder at a time. With a clear surplus customers come back
      // quickly, so that raising production does not push the frequency too high.
      const surplus = s.freq > F_NOMINAL + GREEN_BAND;
      let budget = surplus ? RECONNECT_BURST : this.reconnectCooldown === 0 ? 1 : 0;
      let imbalance = s.imbalance;
      let load = refLoad;
      while (budget > 0 && this.shedStack.length > 0) {
        const gi = this.shedStack[this.shedStack.length - 1] as number;
        const g = s.groups[gi];
        if (!g) break;
        const feederLoad = g.raw / g.feeders;
        const after = targetFrequency(imbalance - feederLoad, load + feederLoad);
        if (after < F_NOMINAL - GREEN_BAND) break;
        g.shed -= 1;
        this.shedStack.pop();
        imbalance -= feederLoad;
        load += feederLoad;
        budget -= 1;
        this.reconnectCooldown = 3;
        if (this.shedStack.length === 0) this.news('news.restored', 'good');
      }
    }

    if (s.freq > TRIP_ABOVE && s.freqTarget > TRIP_ABOVE - 0.1) {
      this.highMinutes += 1;
      if (this.highMinutes >= TRIP_GRACE) {
        this.highMinutes = 0;
        this.tripOne();
      }
    } else {
      this.highMinutes = 0;
    }

    if (s.freq < BLACKOUT_LOW || s.freq > BLACKOUT_HIGH) {
      this.blackoutMinutes += 1;
      if (this.blackoutMinutes >= BLACKOUT_GRACE) {
        s.outcome = 'blackout';
        this.news('news.blackout', 'bad');
      }
    } else {
      this.blackoutMinutes = 0;
    }
  }

  /** Over-frequency protection disconnects one source. */
  private tripOne(): void {
    const s = this.state;
    for (const kind of TRIP_ORDER) {
      let pick: PlantState | undefined;
      for (const p of s.plants) {
        if (p.spec.kind !== kind || p.output <= 0.5) continue;
        if (!pick || p.output > pick.output) pick = p;
      }
      if (pick) {
        tripPlant(pick, 'tripped', KIND[kind].tripLock);
        s.stats.trips += 1;
        s.score -= TRIP_PENALTY;
        this.news('news.trip', 'bad', { plant: pick.spec.id });
        return;
      }
    }
    if (s.cable && s.cable.flow > 0) {
      s.cable.flow = 0;
      s.cable.target = 0;
      this.news('news.cableTrip', 'bad');
    } else if (s.battery && s.battery.flow > 0) {
      s.battery.flow = 0;
      s.battery.target = 0;
    }
  }

  /** Energy, money, emissions and points for the minute that just passed. */
  private account(startCosts: number, priceFactor: number, evMissed: number): void {
    const s = this.state;
    const st = s.stats;
    const dt = 1 / 60;
    const evLoad = s.ev?.load ?? 0;
    const boilerLoad = s.boiler?.load ?? 0;

    const got = this.consumerServed - s.shortfall;
    const delivered = (got + evLoad) * dt;
    const unserved = (this.consumerRaw - got) * dt + evMissed;
    st.minutes += 1;
    st.demandMWh += (this.consumerRaw + evLoad) * dt + evMissed;
    st.servedMWh += delivered;
    st.unservedMWh += unserved;
    if (s.band === 'green') st.greenMinutes += 1;
    else if (s.band === 'yellow') st.yellowMinutes += 1;
    else st.redMinutes += 1;

    st.income += delivered * TARIFF + boilerLoad * dt * BOILER_HEAT_VALUE;
    st.cost += startCosts + unserved * OUTAGE_COMPENSATION;

    for (const p of s.plants) {
      const k = KIND[p.spec.kind];
      const mwh = p.output * dt;
      if (mwh > 0) {
        const fuelFactor = p.spec.kind === 'gas' ? priceFactor : 1;
        st.cost += mwh * k.cost * fuelFactor;
        st.co2 += mwh * k.co2;
        st.mixMWh[p.spec.kind] = (st.mixMWh[p.spec.kind] ?? 0) + mwh;
      }
      if (k.dispatch === 'weather' && p.status === 'on') {
        st.curtailedMWh += Math.max(0, p.available - p.output) * dt;
      }
    }
    if (s.cable) {
      const mwh = s.cable.flow * dt;
      if (mwh > 0) {
        st.cost += mwh * (Math.max(s.price, 0) + CABLE_FEE);
        if (s.price < 0) st.income += mwh * -s.price;
        st.mixMWh.import = (st.mixMWh.import ?? 0) + mwh;
      } else if (mwh < 0) {
        st.income += -mwh * (s.price - CABLE_FEE);
        st.exportMWh += -mwh;
      }
    }
    if (s.battery && s.battery.flow > 0) {
      st.mixMWh.battery = (st.mixMWh.battery ?? 0) + s.battery.flow * dt;
    }
    if (s.demandResponse?.active) st.cost += s.demandResponse.cut * dt * DEMAND_RESPONSE_FEE;

    const servedShare = this.consumerRaw > 0 ? got / this.consumerRaw : 1;
    s.score += minutePoints(servedShare, s.freq);

    if (Number.isFinite(s.allowance)) {
      s.allowance = Math.max(0, s.allowance - unserved);
      if (s.allowance <= 0 && s.outcome === 'running') {
        s.outcome = 'allowance';
        this.news('news.allowance', 'bad');
      }
    }
  }

  private sample(): void {
    const s = this.state;
    const mix: Record<string, number> = {};
    for (const p of s.plants) mix[p.spec.kind] = (mix[p.spec.kind] ?? 0) + p.output;
    if (s.cable && s.cable.flow > 0) mix.import = s.cable.flow;
    if (s.battery && s.battery.flow > 0) mix.battery = s.battery.flow;
    this.history.push({
      t: s.t,
      demand: s.demand,
      served: s.served,
      freq: s.freq,
      price: s.price,
      profit: s.stats.income - s.stats.cost,
      co2: s.stats.co2,
      mix,
    });
  }
}

/** Largest flows the battery can take right now; for the controls. */
export function batteryRange(game: Game): { charge: number; discharge: number } {
  const b = game.state.battery;
  return b ? { charge: maxCharge(b), discharge: maxDischarge(b) } : { charge: 0, discharge: 0 };
}
