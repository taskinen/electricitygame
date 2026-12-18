/**
 * A rule-based autopilot. It is used by the tests to check that every level
 * can be passed, and it gives a baseline for tuning the star goals.
 * It only uses what a player can see: the state and the forecast.
 */

import type { Game } from './engine';
import { CABLE_FEE } from './market';
import { KIND } from './plants';
import { clamp } from './rng';
import { maxCharge, maxDischarge } from './storage';
import type { ForecastPoint, PlantState } from './types';

/** Game minutes between look-ahead decisions for slow plants. */
const PLAN_EVERY = 10;
/** Share of the reservoir kept for peaks; above it water is used freely. */
const WATER_KEPT = 0.6;
/** How far ahead each slow plant kind aims its setpoint, in minutes. */
const LEAD_MINUTES: Record<string, number> = { nuclear: 90, coal: 40, biomass: 35 };

function isSlow(p: PlantState): boolean {
  return p.spec.kind === 'nuclear' || p.spec.kind === 'coal' || p.spec.kind === 'biomass';
}

function at(fc: readonly ForecastPoint[], now: number, minutesAhead: number): ForecastPoint {
  const target = now + minutesAhead;
  let best = fc[0] as ForecastPoint;
  for (const p of fc) {
    if (Math.abs(p.t - target) < Math.abs(best.t - target)) best = p;
  }
  return best;
}

export class Autopilot {
  private readonly game: Game;
  private readonly co2Aware: boolean;
  private readonly interval: number;
  private forecast: ForecastPoint[] = [];
  /** MWh of water that the coming day's peaks will need. */
  private waterNeeded = 0;

  /**
   * `interval` is the number of game minutes between actions. 1 is a player
   * with perfect reactions; 20 is closer to a person watching at normal speed.
   */
  constructor(game: Game, interval = 1) {
    this.game = game;
    this.interval = interval;
    this.co2Aware = game.level.goals.some((g) => g.type === 'co2');
  }

  /** Call once before every game step. */
  act(): void {
    const s = this.game.state;
    if (s.t % this.interval !== 0) return;
    if (s.t % PLAN_EVERY === 0 || this.forecast.length === 0) {
      this.forecast = this.game.forecast(10, 30);
      this.planSlow();
      this.planWater();
    }
    this.balance();
  }

  /** Cost used for ordering plants; emissions count when the level caps them. */
  private merit(p: PlantState): number {
    const k = KIND[p.spec.kind];
    return k.cost + (this.co2Aware ? k.co2 * 100 : 0);
  }

  /** Decide which slow plants run and where their setpoints should be heading. */
  private planSlow(): void {
    const g = this.game;
    const s = g.state;
    const fc = this.forecast;
    const slow = s.plants.filter(isSlow).sort((a, b) => this.merit(a) - this.merit(b));
    const residual = (p: ForecastPoint) => p.demand - p.wind - p.solar;

    // Capacity planned from cheaper slow plants, as a function of nothing: a running total.
    let below = 0;
    for (const p of slow) {
      const k = KIND[p.spec.kind];
      const cap = p.spec.capacity;
      const min = k.minLoad * cap;
      const lead = LEAD_MINUTES[p.spec.kind] ?? 40;

      if (k.switchable && p.status !== 'failed' && p.status !== 'tripped') {
        // Is the plant needed once it could be online, and for long enough?
        const from = p.status === 'on' ? 0 : k.startMinutes;
        let sum = 0;
        let count = 0;
        let peak = Number.NEGATIVE_INFINITY;
        for (const f of fc) {
          const ahead = f.t - s.t;
          if (ahead < from || ahead > from + 300) continue;
          const r = residual(f) - below;
          sum += r;
          count += 1;
          if (r > peak) peak = r;
        }
        const mean = count > 0 ? sum / count : 0;
        if (!p.wantOn && mean > min * 0.9)
          g.command({ type: 'plantPower', id: p.spec.id, on: true });
        else if (p.wantOn && peak < min * 0.5) {
          g.command({ type: 'plantPower', id: p.spec.id, on: false });
        }
      }

      const aim = residual(at(fc, s.t, lead)) - below;
      g.command({ type: 'plantTarget', id: p.spec.id, value: clamp(aim / cap, k.minLoad, 1) });
      if (p.wantOn && p.status !== 'failed' && p.status !== 'tripped') {
        below += clamp(aim, min, cap);
      }
    }
  }

  /**
   * How much water the peaks of the coming day need: the energy that the other
   * plants and the cable cannot cover even when all of them run.
   */
  private planWater(): void {
    const s = this.game.state;
    if (!s.plants.some((p) => p.spec.kind === 'hydro')) return;
    let firm = s.cable && s.cable.faultLeft <= 0 ? s.cable.spec.capacity : 0;
    for (const p of s.plants) {
      const out = p.status === 'failed' || p.status === 'tripped';
      if (KIND[p.spec.kind].dispatch === 'weather' || out) continue;
      firm += p.spec.kind === 'hydro' ? (p.spec.inflow ?? 0) : p.spec.capacity;
    }
    const stepMinutes = 30;
    let mwh = 0;
    for (const f of this.game.forecast(24, stepMinutes)) {
      mwh += Math.max(0, f.demand - f.wind - f.solar - firm) * (stepMinutes / 60);
    }
    this.waterNeeded = mwh * 1.25;
  }

  /** Minute-by-minute balancing with the fast resources. */
  private balance(): void {
    const g = this.game;
    const s = g.state;

    let need = 0;
    for (const grp of s.groups) need += grp.raw;
    need += s.ev?.load ?? 0;

    let fixed = 0;
    let weatherAvail = 0;
    for (const p of s.plants) {
      if (isSlow(p)) fixed += p.output;
      else if (KIND[p.spec.kind].dispatch === 'weather' && p.status === 'on') {
        weatherAvail += p.available;
      }
    }
    let gap = need - fixed - weatherAvail;
    const tolerance = need * 0.01;

    const hydro = s.plants.filter((p) => p.spec.kind === 'hydro');
    const gas = s.plants.filter((p) => p.spec.kind === 'gas');
    const weather = s.plants.filter((p) => KIND[p.spec.kind].dispatch === 'weather');
    const battery = s.battery;
    const cable = s.cable;
    const cableOk = cable !== null && cable.faultLeft <= 0;
    const gasCost = KIND.gas.cost;

    let batteryFlow = 0;
    let hydroLeft = 0;
    let cableFlow = 0;
    let boiler = 0;
    let curtail = 0;
    const gasTargets = new Map<string, number>();

    if (gap >= 0) {
      // With plenty of water hydro goes first; otherwise gas runs first and the
      // water is kept for what gas cannot cover.
      const stored = hydro.reduce((sum, p) => sum + p.reservoir, 0);
      const room = hydro.reduce((sum, p) => sum + (p.spec.reservoir ?? 0), 0);
      const plenty = stored > Math.max(this.waterNeeded, WATER_KEPT * room);
      for (const p of hydro) {
        // When saving, only the inflow is used here. Gas is asked for the rest,
        // and the saved water fills in below until the gas turbine is running.
        const wanted = plenty ? gap : Math.min(gap, p.spec.inflow ?? 0);
        const use = clamp(wanted, 0, p.available);
        g.command({ type: 'plantTarget', id: p.spec.id, value: use / p.spec.capacity });
        gap -= use;
        hydroLeft += p.available - use;
      }
      if (battery && !battery.auto) {
        batteryFlow = clamp(gap, 0, maxDischarge(battery));
        gap -= batteryFlow;
      }
      const importCheap = cableOk && s.price + CABLE_FEE < gasCost;
      if (cable && importCheap) {
        cableFlow = clamp(gap, 0, cable.spec.capacity);
        gap -= cableFlow;
      }
      for (const p of gas) {
        const cap = p.spec.capacity;
        const min = KIND.gas.minLoad * cap;
        const running = p.wantOn;
        const wanted = running ? gap > min * 0.3 : gap > Math.max(tolerance * 2, min * 0.6);
        if (wanted && p.status !== 'failed' && p.status !== 'tripped') {
          const out = clamp(gap, min, cap);
          gasTargets.set(p.spec.id, out / cap);
          // Only count on it once it is synchronised.
          if (p.status === 'on') gap -= out;
        }
      }
      if (cable && cableOk && !importCheap && gap > 0) {
        cableFlow = clamp(gap, 0, cable.spec.capacity);
        gap -= cableFlow;
      }
      // Still short: use the water that was being saved.
      if (gap > 0 && hydroLeft > 0) {
        for (const p of hydro) {
          const extra = clamp(gap, 0, p.available - p.target * p.spec.capacity);
          if (extra <= 0) continue;
          g.command({
            type: 'plantTarget',
            id: p.spec.id,
            value: p.target + extra / p.spec.capacity,
          });
          gap -= extra;
        }
      }
      // Gas at minimum load may overshoot; hand the excess back.
      if (gap < 0) {
        if (cableFlow > 0) {
          const back = Math.min(cableFlow, -gap);
          cableFlow -= back;
          gap += back;
        }
        if (batteryFlow > 0 && gap < 0) {
          const back = Math.min(batteryFlow, -gap);
          batteryFlow -= back;
          gap += back;
        }
      }
    } else {
      for (const p of hydro) g.command({ type: 'plantTarget', id: p.spec.id, value: 0 });
    }

    if (gap < 0) {
      let surplus = -gap;
      if (battery && !battery.auto) {
        const charge = clamp(surplus, 0, maxCharge(battery));
        batteryFlow -= charge;
        surplus -= charge;
      }
      if (s.boiler) {
        boiler = clamp(surplus, 0, s.boiler.spec.capacity);
        surplus -= boiler;
      }
      if (cable && cableOk && s.price - CABLE_FEE > -15) {
        const out = clamp(surplus, 0, cable.spec.capacity);
        cableFlow -= out;
        surplus -= out;
      }
      curtail = surplus;
      gap = -surplus;
    }

    for (const p of gas) {
      const target = gasTargets.get(p.spec.id);
      g.command({ type: 'plantPower', id: p.spec.id, on: target !== undefined });
      if (target !== undefined) g.command({ type: 'plantTarget', id: p.spec.id, value: target });
    }
    if (battery && !battery.auto) {
      g.command({ type: 'battery', value: batteryFlow / battery.spec.power });
    }
    if (cable) g.command({ type: 'cable', value: cableFlow / cable.spec.capacity });
    if (s.boiler) g.command({ type: 'boiler', value: boiler / s.boiler.spec.capacity });

    // Limit wind and solar when nothing else can take the surplus; solar first.
    let cut = curtail;
    for (const p of [...weather].sort((a) => (a.spec.kind === 'solar' ? -1 : 1))) {
      const reduce = clamp(cut, 0, p.available);
      cut -= reduce;
      const limit = reduce > 0 ? (p.available - reduce) / p.spec.capacity : 1;
      g.command({ type: 'plantTarget', id: p.spec.id, value: limit });
    }

    const dr = s.demandResponse;
    if (dr) {
      const short = gap > need * 0.03;
      if (short && !dr.active && dr.cooldownLeft <= 0)
        g.command({ type: 'demandResponse', on: true });
      else if (!short && dr.active && gap < -dr.cut * 0.5) {
        g.command({ type: 'demandResponse', on: false });
      }
    }
    if (s.ev && s.ev.mode !== 'slow') g.command({ type: 'ev', mode: 'slow' });
  }
}

/** Play a level to the end with the autopilot. For tests and tuning. */
export function autoplay(game: Game, maxMinutes = 60 * 24 * 30, interval = 1): void {
  const pilot = new Autopilot(game, interval);
  for (let i = 0; i < maxMinutes && !game.finished; i++) {
    pilot.act();
    game.step();
  }
}
