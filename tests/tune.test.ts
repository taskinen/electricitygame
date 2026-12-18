/**
 * Not a real test: prints how the autopilot and a hands-off player do on
 * every level. Run with `npm run tune`.
 */
import { describe, it } from 'vitest';
import { ENDLESS, LEVELS } from '../src/levels';
import { Autopilot, autoplay } from '../src/sim/bot';
import { Game } from '../src/sim/engine';
import type { LevelDef } from '../src/sim/types';

const fmt = (n: number, d = 0) => n.toFixed(d).padStart(8);

function demandRange(level: LevelDef): string {
  const g = new Game(level);
  let lo = Infinity;
  let hi = -Infinity;
  const end = Number.isFinite(level.hours) ? level.hours : 72;
  for (const p of g.forecast(end, 30)) {
    lo = Math.min(lo, p.demand);
    hi = Math.max(hi, p.demand);
  }
  return `${lo.toFixed(0)}-${hi.toFixed(0)} MW`;
}

describe.runIf(import.meta.env.VITE_TUNE)('tuning report', () => {
  it('prints results', () => {
    const lines: string[] = [];
    for (const level of LEVELS) {
      const bot = new Game(level);
      autoplay(bot);
      const r = bot.result();
      const slow = new Game(level);
      autoplay(slow, undefined, 20);
      const rs = slow.result();
      const idle = new Game(level);
      while (!idle.finished) idle.step();
      const ri = idle.result();
      lines.push(
        `${level.id} ${demandRange(level).padEnd(12)} bot: ${r.outcome.padEnd(8)} stars ${r.stars} deliv ${fmt(r.deliveredPct, 2)} green ${fmt(r.greenPct, 1)} profit ${fmt(r.profit)} co2 ${fmt(r.co2)} trips ${r.trips} shed ${bot.state.stats.shedEvents} score ${fmt(r.score)} | slow: ${rs.outcome.padEnd(8)} stars ${rs.stars} deliv ${fmt(rs.deliveredPct, 2)} green ${fmt(rs.greenPct, 1)} profit ${fmt(rs.profit)} co2 ${fmt(rs.co2)} trips ${rs.trips} shed ${slow.state.stats.shedEvents} | idle: ${ri.outcome.padEnd(8)} deliv ${fmt(ri.deliveredPct, 2)} green ${fmt(ri.greenPct, 1)} stars ${ri.stars}`,
      );
    }
    const traceId = import.meta.env.VITE_TRACE;
    const traced = LEVELS.find((l) => l.id === traceId);
    if (traced) {
      const g = new Game(traced);
      const pilot = new Autopilot(g, Number(import.meta.env.VITE_INTERVAL ?? 1));
      lines.push(`trace ${traced.id}`);
      while (!g.finished) {
        pilot.act();
        g.step();
        const s = g.state;
        if (s.t % 60 === 0) {
          const plants = s.plants
            .map(
              (p) =>
                `${p.spec.id}=${p.output.toFixed(0)}${p.status === 'on' ? '' : `(${p.status[0]})`}`,
            )
            .join(' ');
          const hydro = s.plants.find((p) => p.spec.kind === 'hydro');
          lines.push(
            `  h${String(s.t / 60).padStart(2)} ${String(Math.floor(s.time.hour)).padStart(2)}:00 T${s.weather.temp.toFixed(0)} w${s.weather.wind.toFixed(0)} dem ${s.demand.toFixed(0)} srv ${s.served.toFixed(0)} sup ${s.supply.toFixed(0)} f ${s.freq.toFixed(2)} ${plants}${hydro ? ` res ${hydro.reservoir.toFixed(0)}` : ''}${s.battery ? ` bat ${s.battery.flow.toFixed(0)}/${s.battery.energy.toFixed(0)}` : ''}${s.cable ? ` cab ${s.cable.flow.toFixed(0)} @${s.price.toFixed(0)}` : ''}`,
          );
        }
      }
    }
    const e = new Game(ENDLESS);
    autoplay(e, 60 * 24 * 40);
    lines.push(
      `endless: ${e.state.outcome} after ${(e.state.t / 1440).toFixed(1)} days, score ${e.state.score.toFixed(0)}, growth ${e.state.growth.toFixed(2)}`,
    );
    console.log(`\n${lines.join('\n')}\n`);
  });
});
