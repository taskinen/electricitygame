/** Progress and settings in localStorage, under one versioned key. */

export const SAVE_KEY = 'hz50.save';
export const SAVE_VERSION = 1;

export type ThemeSetting = 'auto' | 'light' | 'dark';
export type LanguageSetting = 'auto' | 'en' | 'fi';

export interface Settings {
  language: LanguageSetting;
  theme: ThemeSetting;
  sound: boolean;
}

export interface LevelRecord {
  stars: number;
  score: number;
}

export interface EndlessRecord {
  score: number;
  days: number;
}

export interface SaveData {
  version: number;
  settings: Settings;
  /** Best result per level id. */
  levels: Record<string, LevelRecord>;
  endless: EndlessRecord | null;
  /** Level ids whose briefing tips have been read. */
  briefed: string[];
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    settings: { language: 'auto', theme: 'auto', sound: true },
    levels: {},
    endless: null,
    briefed: [],
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

/**
 * Turn whatever was stored into a valid save. Unknown or broken data falls
 * back to defaults field by field, so an old or damaged save never crashes the game.
 */
export function migrate(raw: unknown): SaveData {
  const out = defaultSave();
  if (!isObject(raw)) return out;

  if (isObject(raw.settings)) {
    out.settings.language = oneOf(raw.settings.language, ['auto', 'en', 'fi'], 'auto');
    out.settings.theme = oneOf(raw.settings.theme, ['auto', 'light', 'dark'], 'auto');
    if (typeof raw.settings.sound === 'boolean') out.settings.sound = raw.settings.sound;
  }
  if (isObject(raw.levels)) {
    for (const [id, rec] of Object.entries(raw.levels)) {
      if (!isObject(rec)) continue;
      const stars = Number(rec.stars);
      const score = Number(rec.score);
      if (Number.isFinite(stars) && Number.isFinite(score)) {
        out.levels[id] = { stars: Math.min(3, Math.max(0, Math.round(stars))), score };
      }
    }
  }
  if (isObject(raw.endless)) {
    const score = Number(raw.endless.score);
    const days = Number(raw.endless.days);
    if (Number.isFinite(score) && Number.isFinite(days)) out.endless = { score, days };
  }
  if (Array.isArray(raw.briefed)) {
    out.briefed = raw.briefed.filter((v): v is string => typeof v === 'string');
  }
  return out;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSave(store: KeyValueStore | undefined): SaveData {
  if (!store) return defaultSave();
  try {
    const text = store.getItem(SAVE_KEY);
    return text ? migrate(JSON.parse(text)) : defaultSave();
  } catch {
    return defaultSave();
  }
}

export function storeSave(store: KeyValueStore | undefined, data: SaveData): void {
  if (!store) return;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked (private mode): the game still works, progress is not kept.
  }
}

/** Record a level result; keeps the best stars and the best score separately. */
export function recordLevel(data: SaveData, id: string, stars: number, score: number): boolean {
  const old = data.levels[id];
  const improved = !old || stars > old.stars || score > old.score;
  data.levels[id] = {
    stars: Math.max(old?.stars ?? 0, stars),
    score: Math.max(old?.score ?? 0, score),
  };
  return improved;
}

export function recordEndless(data: SaveData, score: number, days: number): boolean {
  if (data.endless && data.endless.score >= score) return false;
  data.endless = { score, days };
  return true;
}
