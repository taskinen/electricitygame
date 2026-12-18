/** Language selection, text lookup and number formatting. */

import type { TimeInfo } from '../sim/clock';
import { en, type Key } from './en';
import { fi } from './fi';

export type { Key } from './en';
export type Lang = 'en' | 'fi';

const TABLES: Record<Lang, Record<string, string>> = { en, fi };
const LOCALES: Record<Lang, string> = { en: 'en-GB', fi: 'fi-FI' };

let current: Lang = 'en';

/** Finnish when the browser's preferred language is Finnish, otherwise English. */
export function detectLanguage(languages: readonly string[] | undefined, language?: string): Lang {
  const preferred = languages?.[0] ?? language ?? 'en';
  // "fi" or "fi-FI", but not "fil" (Filipino).
  return /^fi(-|$)/i.test(preferred) ? 'fi' : 'en';
}

export function resolveLanguage(
  setting: Lang | 'auto',
  languages: readonly string[] | undefined,
  language?: string,
): Lang {
  return setting === 'auto' ? detectLanguage(languages, language) : setting;
}

export function setLanguage(lang: Lang): void {
  current = lang;
  formatters.clear();
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function getLanguage(): Lang {
  return current;
}

export function hasText(key: string): boolean {
  return key in en;
}

function fill(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

/** Text for a known key. */
export function t(key: Key, params?: Record<string, string | number>): string {
  return fill(TABLES[current][key] ?? en[key], params);
}

/** Text for a key built at run time (news, tips, level names). Falls back to the key itself. */
export function tr(key: string, params?: Record<string, string | number>): string {
  const text = TABLES[current][key] ?? (en as Record<string, string>)[key];
  return text === undefined ? key : fill(text, params);
}

const formatters = new Map<string, Intl.NumberFormat>();

function numberFormat(digits: number, extra?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const id = `${digits}|${extra ? JSON.stringify(extra) : ''}`;
  let f = formatters.get(id);
  if (!f) {
    f = new Intl.NumberFormat(LOCALES[current], {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      ...extra,
    });
    formatters.set(id, f);
  }
  return f;
}

/** A number with the language's decimal and thousands separators. */
export function num(value: number, digits = 0): string {
  // Avoid "-0".
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return numberFormat(digits).format(rounded);
}

/** Whole euros: "12 300 €" or "€12,300". */
export function money(value: number): string {
  const rounded = Math.abs(value) < 0.5 ? 0 : value;
  return numberFormat(0, { style: 'currency', currency: 'EUR' }).format(rounded);
}

/** Euros shortened for tight places: "12,3 t€" is avoided; thousands use a k. */
export function moneyShort(value: number): string {
  const abs = Math.abs(value);
  if (abs < 10_000) return money(value);
  return `${num(value / 1000, abs < 100_000 ? 1 : 0)} k€`;
}

export function clock(minuteOfDay: number): string {
  const h = Math.floor(minuteOfDay / 60) % 24;
  const m = Math.floor(minuteOfDay % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** A length of game time: "2 h 15 min", "40 min". */
export function duration(minutes: number): string {
  const total = Math.max(0, Math.ceil(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return t('time.m', { m });
  if (m === 0) return `${h} h`;
  return t('time.hm', { h, m });
}

/** "Tue 15 Jun" or "ti 15.6." */
export function dateLabel(time: TimeInfo): string {
  // 4 January 2027 is a Monday; pick the date with the wanted weekday for its name.
  const weekdayDate = new Date(Date.UTC(2027, 0, 4 + time.weekday));
  const weekday = new Intl.DateTimeFormat(LOCALES[current], {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(weekdayDate);
  const date = new Date(Date.UTC(2027, time.month - 1, time.day));
  const day =
    current === 'fi'
      ? `${time.day}.${time.month}.`
      : new Intl.DateTimeFormat(LOCALES[current], {
          day: 'numeric',
          month: 'short',
          timeZone: 'UTC',
        }).format(date);
  return `${weekday} ${day}`;
}

/** First letter in upper case, for names placed at the start of a sentence. */
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase(LOCALES[current]) + text.slice(1);
}

export function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase(LOCALES[current]) + text.slice(1);
}
