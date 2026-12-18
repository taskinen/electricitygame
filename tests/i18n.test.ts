import { afterEach, describe, expect, it } from 'vitest';
import {
  clock,
  detectLanguage,
  duration,
  money,
  num,
  resolveLanguage,
  setLanguage,
  t,
  tr,
} from '../src/i18n';
import { en } from '../src/i18n/en';
import { fi } from '../src/i18n/fi';
import { ENDLESS, LEVELS } from '../src/levels';
import { KIND } from '../src/sim/plants';
import type { EventType } from '../src/sim/types';
import { ALL_TIPS } from '../src/ui/names';

// {plant} and {Plant} are the same parameter: the capital is for the start of a sentence.
const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => (m[1] ?? '').toLowerCase()).sort();
const texts: Record<string, string> = en;

afterEach(() => setLanguage('en'));

describe('language choice', () => {
  it('picks Finnish for a Finnish browser and English for everything else', () => {
    expect(detectLanguage(['fi'])).toBe('fi');
    expect(detectLanguage(['fi-FI', 'en'])).toBe('fi');
    expect(detectLanguage(['FI-fi'])).toBe('fi');
    expect(detectLanguage(['en-GB', 'fi'])).toBe('en');
    expect(detectLanguage(['sv-FI', 'fi'])).toBe('en');
    expect(detectLanguage(['fil-PH'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
    expect(detectLanguage(undefined, 'fi-FI')).toBe('fi');
    expect(detectLanguage(undefined, undefined)).toBe('en');
  });

  it('lets the setting override the browser', () => {
    expect(resolveLanguage('auto', ['fi'])).toBe('fi');
    expect(resolveLanguage('en', ['fi'])).toBe('en');
    expect(resolveLanguage('fi', ['en-US'])).toBe('fi');
  });
});

describe('texts', () => {
  it('has the same keys in both languages, none of them empty', () => {
    expect(Object.keys(fi).sort()).toEqual(Object.keys(en).sort());
    for (const [key, text] of [...Object.entries(en), ...Object.entries(fi)]) {
      expect(text.trim(), key).not.toBe('');
    }
  });

  it('uses the same placeholders in both languages', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(fi[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it('has a name and a briefing for every level', () => {
    for (const level of [...LEVELS, ENDLESS]) {
      expect(texts[`level.${level.id}.name`], level.id).toBeTruthy();
      expect(texts[`level.${level.id}.brief`], level.id).toBeTruthy();
    }
  });

  it('has a title and a text for every tip a level shows', () => {
    const used = new Set([...LEVELS, ENDLESS].flatMap((l) => l.tips));
    for (const id of new Set([...used, ...ALL_TIPS])) {
      expect(texts[`tip.${id}.title`], id).toBeTruthy();
      expect(texts[`tip.${id}.text`], id).toBeTruthy();
    }
    // Every tip is introduced by some level.
    for (const id of ALL_TIPS) expect(used.has(id), id).toBe(true);
  });

  it('has names for every plant kind and every kind of event', () => {
    for (const kind of Object.keys(KIND)) expect(texts[`plant.${kind}`], kind).toBeTruthy();
    const events: EventType[] = [
      'failure',
      'cableFault',
      'priceSpike',
      'storm',
      'coldSnap',
      'calm',
      'hockey',
      'ham',
      'midsummer',
      'holiday',
    ];
    for (const type of events) {
      expect(texts[`event.${type}`], type).toBeTruthy();
      expect(texts[`news.${type}.start`], type).toBeTruthy();
    }
  });

  it('avoids emoji', () => {
    for (const [key, text] of [...Object.entries(en), ...Object.entries(fi)]) {
      expect(/\p{Extended_Pictographic}/u.test(text), key).toBe(false);
    }
  });
});

describe('formatting', () => {
  it('fills in parameters and falls back to the key for unknown texts', () => {
    expect(t('hud.day', { n: 3 })).toContain('3');
    expect(tr('no.such.key')).toBe('no.such.key');
  });

  it('switches language', () => {
    const english = t('title.play');
    setLanguage('fi');
    expect(t('title.play')).not.toBe(english);
    expect(t('title.play')).toBe(fi['title.play']);
  });

  it('formats numbers the way each language does', () => {
    expect(num(1234.5, 1)).toBe('1,234.5');
    expect(money(-1500)).toContain('1,500');
    expect(clock(7 * 60 + 5)).toBe('07:05');
    setLanguage('fi');
    expect(num(1234.5, 1).replace(/\s/g, ' ')).toBe('1 234,5');
    expect(money(1500)).toContain('€');
    expect(clock(19 * 60)).toMatch(/^19[.:]00$/);
    expect(duration(90)).toBeTruthy();
  });
});
