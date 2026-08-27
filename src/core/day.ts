import type { Day } from "./types.js";

/** Calendar arithmetic in UTC. Time zones are a UI concern. */

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/**
 * `Date.parse` accepts `2026-02-30` and rolls it to 1 March, so a NaN check
 * proves nothing. Round-tripping the string is the only real validation.
 */
function parseStrict(value: string): number | null {
  if (!DAY_PATTERN.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10) === value ? ms : null;
}

export function day(value: string): Day {
  if (parseStrict(value) === null) {
    throw new Error(`Not a real YYYY-MM-DD calendar day: ${JSON.stringify(value)}`);
  }
  return value as Day;
}

export function isDay(value: unknown): value is Day {
  return typeof value === "string" && parseStrict(value) !== null;
}

function toMs(d: Day): number {
  return Date.parse(`${d}T00:00:00Z`);
}

function fromMs(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10) as Day;
}

export function addDays(d: Day, n: number): Day {
  if (!Number.isInteger(n)) throw new Error(`addDays needs a whole number of days, got ${n}`);
  return fromMs(toMs(d) + n * MS_PER_DAY);
}

/** Signed day count from `a` to `b`. Positive when `b` is later. */
export function daysBetween(a: Day, b: Day): number {
  return Math.round((toMs(b) - toMs(a)) / MS_PER_DAY);
}

export function compareDays(a: Day, b: Day): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isOnOrBefore(a: Day, b: Day): boolean {
  return a <= b;
}

/** Inclusive range, for driving simulations. */
export function rangeOfDays(start: Day, count: number): Day[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}
