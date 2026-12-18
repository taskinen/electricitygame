import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/engine';
import { BLACKOUT_LOW, RESERVE_SHARE, SHED_BELOW, TRIP_ABOVE } from '../src/sim/grid';
import { KIND } from '../src/sim/plants';
import { CHARGE_EFFICIENCY } from '../src/sim/storage';
import { run, testLevel } from './helpers';

describe('engine', () => {
  it('starts a level in balance', () => {
    const game = new Game(testLevel());
    const s = game.state;
    expect(s.demand).toBeGreaterThan(20);
    expect(Math.abs(s.imbalance)).toBeLessThan(s.demand * 0.03);
    run(game, 5);
    expect(s.band).toBe('green');
  });

  it('plays out the same way every time', () => {
    const play = () => {
      const game = new Game(testLevel());
      run(game, 200);
      game.command({ type: 'plantTarget', id: 'gas1', value: 0.9 });
      run(game, 200);
      return JSON.stringify(game.state);
    };
    expect(play()).toBe(play());
  });

  it('ends when the time is up and gives a result', () => {
    const game = new Game(testLevel({ hours: 2 }));
    run(game, 119);
    expect(game.finished).toBe(false);
    run(game, 1);
    expect(game.state.outcome).toBe('done');
    const before = game.state.t;
    game.step();
    expect(game.state.t).toBe(before);
    expect(game.result().days).toBeCloseTo(2 / 24);
  });

  it('keeps commands within what the plant can do', () => {
    const game = new Game(testLevel());
    game.command({ type: 'plantTarget', id: 'gas1', value: 5 });
    expect(game.state.plants[0]?.target).toBe(1);
    game.command({ type: 'plantTarget', id: 'gas1', value: -1 });
    expect(game.state.plants[0]?.target).toBe(KIND.gas.minLoad);
    game.command({ type: 'plantPower', id: 'nope', on: false });
    game.command({ type: 'battery', value: 1 });
    expect(game.state.battery).toBeNull();
  });

  it('cannot switch off a nuclear plant', () => {
    const game = new Game(testLevel({ plants: [{ id: 'n1', kind: 'nuclear', capacity: 60 }] }));
    game.command({ type: 'plantPower', id: 'n1', on: false });
    run(game, 30);
    expect(game.state.plants[0]?.status).toBe('on');
  });

  it('disconnects customers when production runs short, the hospital last', () => {
    const game = new Game(testLevel());
    game.command({ type: 'plantPower', id: 'gas1', on: false });
    let sawShedding = false;
    let hospitalShedFirst = false;
    for (let i = 0; i < 400 && !game.finished; i++) {
      game.step();
      const [homes, offices, hospital] = game.state.groups;
      if (!homes || !offices || !hospital) throw new Error('groups missing');
      if (homes.shed + offices.shed > 0) sawShedding = true;
      const othersLeft = homes.shed < homes.feeders || offices.shed < offices.feeders;
      if (hospital.shed > 0 && othersLeft) hospitalShedFirst = true;
    }
    expect(sawShedding).toBe(true);
    expect(hospitalShedFirst).toBe(false);
    expect(game.state.stats.shedEvents).toBeGreaterThan(0);
    expect(game.state.stats.unservedMWh).toBeGreaterThan(0);
    expect(game.result().stars).toBe(0);
  });

  it('covers a small shortage from the reserve, but not a large one', () => {
    const shortBy = (mw: number) => {
      const game = new Game(testLevel());
      for (let i = 0; i < 30; i++) {
        game.command({ type: 'plantTarget', id: 'gas1', value: (game.state.demand - mw) / 80 });
        game.step();
      }
      return game.state;
    };
    const small = shortBy(1);
    expect(small.shortfall).toBe(0);
    expect(small.stats.unservedMWh).toBe(0);
    expect(small.freq).toBeLessThan(50);
    const large = shortBy(5);
    expect(large.shortfall).toBeGreaterThan(2);
    expect(large.stats.unservedMWh).toBeGreaterThan(0);
    // Nobody gets more than what is produced plus what the reserve gives.
    const reserve = RESERVE_SHARE * large.served;
    expect(large.served - large.shortfall).toBeCloseTo(large.supply + reserve);
  });

  it('reconnects customers when there is power for them again', () => {
    const game = new Game(testLevel());
    game.command({ type: 'plantTarget', id: 'gas1', value: 0.2 });
    run(game, 60);
    const shed = () => game.state.groups.reduce((n, g) => n + g.shed, 0);
    expect(game.state.freq).toBeGreaterThanOrEqual(BLACKOUT_LOW);
    expect(shed()).toBeGreaterThan(0);
    // Bring production back up to what the town wants.
    for (let i = 0; i < 240; i++) {
      game.command({ type: 'plantTarget', id: 'gas1', value: (game.state.demand + 1) / 80 });
      game.step();
    }
    expect(shed()).toBe(0);
    expect(game.state.news.some((n) => n.key === 'news.restored')).toBe(true);
  });

  it('trips a plant when the frequency stays too high', () => {
    const game = new Game(
      testLevel({
        plants: [
          { id: 'gas1', kind: 'gas', capacity: 80, on: true },
          { id: 'gas2', kind: 'gas', capacity: 80, on: true },
        ],
      }),
    );
    game.command({ type: 'plantTarget', id: 'gas1', value: 1 });
    game.command({ type: 'plantTarget', id: 'gas2', value: 1 });
    let peak = 0;
    for (let i = 0; i < 120 && game.state.stats.trips === 0; i++) {
      game.step();
      peak = Math.max(peak, game.state.freq);
    }
    expect(peak).toBeGreaterThan(TRIP_ABOVE);
    expect(game.state.stats.trips).toBe(1);
    expect(game.state.plants.filter((p) => p.status === 'tripped')).toHaveLength(1);
    expect(game.state.news.some((n) => n.key === 'news.trip')).toBe(true);
  });

  it('goes dark when nothing is left to disconnect', () => {
    const game = new Game(
      testLevel({
        consumers: [{ kind: 'hospital', size: 40 }],
        plants: [{ id: 'gas1', kind: 'gas', capacity: 60, on: true }],
      }),
    );
    run(game, 3);
    game.command({ type: 'plantPower', id: 'gas1', on: false });
    let lowest = 50;
    for (let i = 0; i < 600 && !game.finished; i++) {
      game.step();
      lowest = Math.min(lowest, game.state.freq);
    }
    expect(lowest).toBeLessThan(SHED_BELOW);
    // Either the grid collapsed, or everybody was disconnected before it could.
    const allShed = game.state.groups.every((g) => g.shed === g.feeders);
    expect(game.state.outcome === 'blackout' || allShed).toBe(true);
    expect(game.result().stars).toBe(0);
  });

  it('breaks a plant when the level says so, with a warning first', () => {
    const game = new Game(
      testLevel({
        plants: [
          { id: 'gas1', kind: 'gas', capacity: 20, on: true },
          { id: 'gas2', kind: 'gas', capacity: 80, on: true },
        ],
        events: [{ type: 'failure', at: 2, hours: 1, plant: 'gas1', warnMinutes: 20 }],
      }),
    );
    const broken = () => game.state.plants[0]?.status;
    // The second turbine follows the town so that the game goes on.
    const play = (minutes: number) => {
      for (let i = 0; i < minutes; i++) {
        const other = game.state.plants[0]?.output ?? 0;
        game.command({ type: 'plantTarget', id: 'gas2', value: (game.state.demand - other) / 80 });
        game.step();
      }
    };
    // A failure is a surprise: the forecast does not show it before the warning.
    expect(game.forecastEvents(24)).toEqual([]);
    play(110);
    expect(broken()).toBe('on');
    expect(game.state.news.some((n) => n.key === 'news.failure.soon')).toBe(true);
    expect(game.forecastEvents(24).map((e) => e.type)).toEqual(['failure']);
    play(15);
    expect(broken()).toBe('failed');
    play(120);
    expect(game.state.outcome).toBe('running');
    expect(broken()).not.toBe('failed');
  });

  it('loses a tenth of the energy when charging the battery', () => {
    const game = new Game(
      testLevel({
        plants: [{ id: 'gas1', kind: 'gas', capacity: 120, on: true }],
        battery: { power: 20, energy: 100, start: 0.2, auto: false },
      }),
    );
    const battery = game.state.battery;
    if (!battery) throw new Error('battery missing');
    const before = battery.energy;
    game.command({ type: 'battery', value: -1 });
    run(game, 60);
    expect(battery.energy - before).toBeCloseTo(20 * CHARGE_EFFICIENCY, 0);
    expect(battery.flow).toBeCloseTo(-20);
  });

  it('holds the frequency with the battery in automatic mode', () => {
    const level = testLevel({ battery: { power: 30, energy: 200, start: 0.5, auto: true } });
    const plain = new Game(testLevel());
    const helped = new Game(level);
    helped.command({ type: 'batteryAuto', on: true });
    for (const game of [plain, helped]) {
      game.command({ type: 'plantTarget', id: 'gas1', value: (game.state.demand - 8) / 80 });
      run(game, 30);
    }
    expect(Math.abs(helped.state.freq - 50)).toBeLessThan(Math.abs(plain.state.freq - 50));
    expect(helped.state.battery?.flow).toBeGreaterThan(0);
  });

  it('forecasts the demand it will then have', () => {
    const game = new Game(testLevel());
    const point = game.forecast(6, 60)[3];
    if (!point) throw new Error('forecast missing');
    for (let i = 0; i < point.t; i++) {
      game.command({ type: 'plantTarget', id: 'gas1', value: game.state.demand / 80 });
      game.step();
    }
    expect(game.state.demand).toBeCloseTo(point.demand, 0);
  });

  it('keeps a history for the report', () => {
    const game = new Game(testLevel({ hours: 3 }));
    run(game, 180);
    expect(game.history.length).toBe(19);
    expect(game.history[0]?.mix.gas).toBeGreaterThan(0);
  });

  it('grows the town and ends on the outage allowance in endless mode', () => {
    const game = new Game(
      testLevel({ hours: Number.POSITIVE_INFINITY, growthPerDay: 0.1, outageAllowance: 5 }),
    );
    const follow = () => {
      game.command({ type: 'plantTarget', id: 'gas1', value: game.state.demand / 80 });
      game.step();
    };
    for (let i = 0; i < 1440; i++) follow();
    expect(game.state.outcome).toBe('running');
    expect(game.state.growth).toBeCloseTo(1.1);
    // The same hour a day later: only the growth differs.
    const dayOne = game.state.demand;
    for (let i = 0; i < 1440; i++) follow();
    expect(game.state.demand).toBeGreaterThan(dayOne);
    game.command({ type: 'plantPower', id: 'gas1', on: false });
    run(game, 600);
    expect(['allowance', 'blackout']).toContain(game.state.outcome);
  });
});
