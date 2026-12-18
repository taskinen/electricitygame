import { describe, expect, it } from 'vitest';
import {
  defaultSave,
  type KeyValueStore,
  loadSave,
  migrate,
  recordEndless,
  recordLevel,
  SAVE_KEY,
  SAVE_VERSION,
  storeSave,
} from '../src/state/save';

function memoryStore(initial?: string): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SAVE_KEY, initial);
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('save data', () => {
  it('starts with automatic language and theme, and sound on', () => {
    expect(defaultSave()).toEqual({
      version: SAVE_VERSION,
      settings: { language: 'auto', theme: 'auto', sound: true },
      levels: {},
      endless: null,
      briefed: [],
    });
  });

  it('turns anything that is not a save into a fresh one', () => {
    for (const junk of [null, undefined, 7, 'text', [], [1, 2]]) {
      expect(migrate(junk)).toEqual(defaultSave());
    }
  });

  it('keeps what is valid and repairs the rest field by field', () => {
    const out = migrate({
      version: 0,
      settings: { language: 'fi', theme: 'purple', sound: 'yes' },
      levels: { l01: { stars: 7, score: 1200.4 }, l02: { stars: 'x', score: 3 }, l03: 'nope' },
      endless: { score: 5000, days: 3.5 },
      briefed: ['l01', 4, null],
      extra: true,
    });
    expect(out.version).toBe(SAVE_VERSION);
    expect(out.settings).toEqual({ language: 'fi', theme: 'auto', sound: true });
    expect(out.levels).toEqual({ l01: { stars: 3, score: 1200.4 } });
    expect(out.endless).toEqual({ score: 5000, days: 3.5 });
    expect(out.briefed).toEqual(['l01']);
    expect('extra' in out).toBe(false);
  });

  it('survives broken or missing storage', () => {
    expect(loadSave(undefined)).toEqual(defaultSave());
    expect(loadSave(memoryStore('{not json'))).toEqual(defaultSave());
    const failing: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadSave(failing)).toEqual(defaultSave());
    expect(() => storeSave(failing, defaultSave())).not.toThrow();
    expect(() => storeSave(undefined, defaultSave())).not.toThrow();
  });

  it('reads back what it stored', () => {
    const store = memoryStore();
    const data = defaultSave();
    data.settings.theme = 'dark';
    recordLevel(data, 'l01', 2, 900);
    storeSave(store, data);
    expect(loadSave(store)).toEqual(data);
  });

  it('keeps the best stars and the best score of a level separately', () => {
    const data = defaultSave();
    expect(recordLevel(data, 'l01', 2, 900)).toBe(true);
    expect(recordLevel(data, 'l01', 1, 1500)).toBe(true);
    expect(data.levels.l01).toEqual({ stars: 2, score: 1500 });
    expect(recordLevel(data, 'l01', 1, 100)).toBe(false);
    expect(data.levels.l01).toEqual({ stars: 2, score: 1500 });
    expect(recordLevel(data, 'l01', 3, 100)).toBe(true);
    expect(data.levels.l01).toEqual({ stars: 3, score: 1500 });
  });

  it('keeps only the best endless run', () => {
    const data = defaultSave();
    expect(recordEndless(data, 1000, 2)).toBe(true);
    expect(recordEndless(data, 900, 5)).toBe(false);
    expect(data.endless).toEqual({ score: 1000, days: 2 });
    expect(recordEndless(data, 1100, 1)).toBe(true);
  });
});
