import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ENDLESS, LEVELS } from '../src/levels';
import { Autopilot } from '../src/sim/bot';
import { Game } from '../src/sim/engine';
import type { LevelDef, LevelResult } from '../src/sim/types';

const texts: Record<string, string> = en;

/** Play a level with the autopilot acting every `interval` game minutes; 0 means nobody plays. */
function play(level: LevelDef, interval: number, maxMinutes = 60 * 24 * 40): LevelResult {
  const game = new Game(level);
  const pilot = interval > 0 ? new Autopilot(game, interval) : null;
  let lastNews = 0;
  for (let i = 0; i < maxMinutes && !game.finished; i++) {
    pilot?.act();
    game.step();
    // Every news item that comes up must have a text.
    for (; lastNews < game.state.news.length; lastNews++) {
      const key = game.state.news[lastNews]?.key ?? '';
      if (!texts[key]) throw new Error(`${level.id}: no text for news "${key}"`);
    }
  }
  return game.result();
}

describe('balance', () => {
  for (const level of LEVELS) {
    describe(level.id, () => {
      it('can be passed with all three stars by careful play', () => {
        const result = play(level, 1);
        expect(result.outcome).toBe('done');
        expect(result.stars).toBe(3);
      });

      it('can be passed by a slower player', () => {
        expect(play(level, 20).stars).toBeGreaterThanOrEqual(1);
      });

      it('can be passed in other weather too', () => {
        for (const offset of [1000, 2000, 3000]) {
          const result = play({ ...level, seed: level.seed + offset }, 1);
          expect(result.stars, `seed +${offset}`).toBeGreaterThanOrEqual(1);
        }
      });

      it('is failed by a player who does nothing, whatever the weather', () => {
        for (const offset of [0, 1000, 2000, 3000]) {
          const result = play({ ...level, seed: level.seed + offset }, 0);
          expect(result.stars, `seed +${offset}`).toBe(0);
        }
      });
    });
  }

  it('lets careful play last a week of endless mode, but not for ever', () => {
    const game = new Game(ENDLESS);
    const pilot = new Autopilot(game, 1);
    for (let i = 0; i < 60 * 24 * 60 && !game.finished; i++) {
      pilot.act();
      game.step();
    }
    const days = game.state.t / 1440;
    expect(game.finished).toBe(true);
    expect(days).toBeGreaterThan(7);
    expect(days).toBeLessThan(40);
  });

  it('ends endless mode within days for a player who does nothing', () => {
    const game = new Game(ENDLESS);
    for (let i = 0; i < 60 * 24 * 10 && !game.finished; i++) game.step();
    expect(game.finished).toBe(true);
  });
});
