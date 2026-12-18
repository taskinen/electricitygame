/** Game calendar. Time `t` is minutes since the start of the level. */

export const YEAR = 2027;
export const MIN_PER_DAY = 1440;

export interface StartDate {
  /** 1-12 */
  month: number;
  /** 1-31 */
  day: number;
  /** 0-23 */
  hour: number;
}

export interface TimeInfo {
  /** Minutes since level start. */
  t: number;
  minuteOfDay: number;
  /** Hour of day as a fraction, 0 <= hour < 24. */
  hour: number;
  /** Whole days passed since the first midnight-to-midnight day of the level. */
  dayIndex: number;
  /** Day of year 1-365, used for sun and season. May run faster than the clock in endless mode. */
  doy: number;
  month: number;
  day: number;
  /** 0 = Monday ... 6 = Sunday */
  weekday: number;
  weekend: boolean;
  /** Daylight saving time (Finnish summer time). */
  dst: boolean;
}

const DAY_MS = 86_400_000;

function doyOf(date: Date): number {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const day = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((day - startOfYear) / DAY_MS) + 1;
}

/**
 * Calendar fields at minute `t`.
 * `seasonSpeed` is how many calendar days pass per game day (1 in normal levels).
 * With a higher value the weekday still advances once per game day, but the
 * date used for sun height and season runs ahead.
 */
export function timeAt(start: StartDate, t: number, seasonSpeed = 1): TimeInfo {
  const base = Date.UTC(YEAR, start.month - 1, start.day, start.hour);
  const real = new Date(base + t * 60_000);
  const minuteOfDay = real.getUTCHours() * 60 + real.getUTCMinutes();
  const dayIndex = Math.floor((start.hour * 60 + t) / MIN_PER_DAY);
  const jsDay = real.getUTCDay();
  const weekday = (jsDay + 6) % 7;

  let month = real.getUTCMonth() + 1;
  let day = real.getUTCDate();
  let doy = doyOf(real);
  if (seasonSpeed !== 1) {
    const extraDays = ((start.hour * 60 + t) / MIN_PER_DAY) * (seasonSpeed - 1);
    const season = new Date(base + t * 60_000 + extraDays * DAY_MS);
    month = season.getUTCMonth() + 1;
    day = season.getUTCDate();
    doy = doyOf(season);
  }

  return {
    t,
    minuteOfDay,
    hour: minuteOfDay / 60,
    dayIndex,
    doy,
    month,
    day,
    weekday,
    weekend: weekday >= 5,
    // Summer time in 2027 runs from 28 March to 31 October.
    dst: doy >= 87 && doy < 304,
  };
}

/** "07:05" */
export function formatClock(minuteOfDay: number): string {
  const h = Math.floor(minuteOfDay / 60);
  const m = Math.floor(minuteOfDay % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
